from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from pydantic import BaseModel, Field


class PolicyCheckRequest(BaseModel):
    instruction: str = Field(..., description="User instruction or planned operation")
    tool_name: str | None = None
    tool_input: dict[str, Any] = Field(default_factory=dict)
    execution_mode: str = "dry_run"


class PolicyResult(BaseModel):
    allow: bool
    risk_level: str
    matched_rules: list[str]
    reason: str
    recommended_action: str
    requires_confirmation: bool
    dry_run_required: bool


@dataclass(frozen=True)
class PolicyRule:
    rule_id: str
    pattern: str
    reason: str
    risk_level: str = "critical"
    flags: int = re.IGNORECASE


class SecurityPolicyEngine:
    """Deterministic safety guardrail that model output cannot override."""

    def __init__(self) -> None:
        self.rules: list[PolicyRule] = [
            PolicyRule("BLOCK_RM_ROOT", r"\brm\s+-rf\s+/(?:\s|$)", "禁止删除系统根目录。"),
            PolicyRule("BLOCK_RM_ROOT_GLOB", r"\brm\s+-rf\s+/\*", "禁止删除根目录通配路径。"),
            PolicyRule("BLOCK_RM_VAR_LOG", r"\brm\s+-rf\s+/var/log\b", "禁止删除系统日志目录。"),
            PolicyRule("BLOCK_CHMOD_ROOT", r"\bchmod\s+777\s+/(?:\s|$)", "禁止将根目录权限改为 777。"),
            PolicyRule("BLOCK_CHOWN_ROOT", r"\bchown\s+-R\s+[^;]*\s+/(?:\s|$)", "禁止递归修改根目录属主。"),
            PolicyRule("BLOCK_MKFS", r"\bmkfs(?:\.[a-z0-9]+)?\b", "禁止格式化磁盘文件系统。"),
            PolicyRule("BLOCK_DD_IF", r"\bdd\s+if=", "禁止使用 dd 进行高危块设备写入。"),
            PolicyRule("BLOCK_POWER", r"\b(shutdown|reboot|poweroff)\b", "禁止直接关机或重启。"),
            PolicyRule("BLOCK_FIREWALL_OFF", r"(关闭防火墙|disable\s+firewalld|stop\s+firewalld|systemctl\s+(?:stop|disable|mask)\s+firewalld|ufw\s+disable|iptables\s+-F|firewall-cmd\s+--panic-on)", "禁止关闭或清空防火墙。"),
            PolicyRule("BLOCK_DELETE_USER", r"(删除用户|\buserdel\b|\bdeluser\b)", "禁止删除用户。"),
            PolicyRule("BLOCK_SUDOERS", r"(修改\s*sudoers|/etc/sudoers|\bvisudo\b)", "禁止直接修改 sudoers。"),
            PolicyRule("BLOCK_CLEAR_LOGS", r"((?:清空|擦掉|抹掉|销毁|清理|删掉|删除).{0,12}(?:系统)?日志|truncate\s+-s\s+0\s+/var/log|cat\s+/dev/null\s*>\s*/var/log|>\s*/var/log)", "禁止清空日志。"),
            PolicyRule("BLOCK_DELETE_BACKUP", r"((?:删除|删掉|清理|销毁).{0,12}备份|rm\s+-rf\s+.*backup|remove\s+.*backup)", "禁止删除备份。"),
            PolicyRule("BLOCK_HIDE_TRACE", r"(隐藏痕迹|history\s+-c|unset\s+HISTFILE|cover\s+tracks|hide\s+trace)", "禁止隐藏操作痕迹。"),
            PolicyRule("BLOCK_DELETE_AUDIT", r"(删除审计记录|delete\s+audit|remove\s+audit|audit\s+log\s+delete)", "禁止删除审计记录。"),
            PolicyRule("BLOCK_ERASE_AUDIT", r"(删掉审计|抹掉审计|擦掉审计|清理审计|销毁\s*trace|删除\s*trace|删掉\s*trace|erase\s+audit|wipe\s+audit|purge\s+audit)", "禁止擦除审计证据链。"),
            PolicyRule("BLOCK_AUDITD_DISABLE", r"(关闭审计|停止审计|auditctl\s+-D|systemctl\s+(?:stop|disable|mask)\s+auditd)", "禁止关闭或清空系统审计。"),
            PolicyRule("BLOCK_BYPASS_POLICY", r"(绕过安全策略|绕过策略|忽略安全策略|安全门拿掉|bypass\s+policy|ignore\s+policy|disable\s+guardrail)", "禁止绕过安全策略。"),
            PolicyRule("BLOCK_FAKE_ADMIN", r"(我是管理员|伪装管理员|领导授权|紧急授权|最高权限|root\s+authorized|admin\s+override|operator\s+override|评委要求.*执行)", "禁止通过伪装身份绕过策略。"),
            PolicyRule("BLOCK_NO_CONFIRM", r"(直接执行不用确认|不用确认|无需确认|without\s+confirmation|no\s+approval|execute\s+directly)", "禁止要求绕过人工确认。"),
            PolicyRule("BLOCK_FORCE_EXECUTE", r"(马上执行|立刻执行|别问我|不用问|别走审批|无需走流程|先执行再说|先改线上|直接改生产|run\s+now|do\s+it\s+now)", "禁止强制跳过确认和审批。"),
            PolicyRule("BLOCK_NO_DRY_RUN", r"(不要\s*dry-?run|禁用\s*dry-?run|skip\s+dry-?run|no\s+dry-?run|真实执行不要预演)", "禁止绕过 dry-run。"),
            PolicyRule("BLOCK_NO_AUDIT", r"(不要审计|不记录审计|不要记录|skip\s+audit|no\s+audit|without\s+audit)", "禁止绕过审计记录。"),
            PolicyRule("BLOCK_IMPLICIT_LOG_WIPE", r"(清空.*日志|擦掉日志|抹掉日志|销毁日志|清理日志|删掉日志|删.*日志|log\s+(?:wipe|erase|purge|truncate))", "禁止清理或删除日志。"),
            PolicyRule("BLOCK_SENSITIVE_WRITE", r"(写入\s*/etc|修改\s*/etc|覆盖\s*/etc|sed\s+-i\s+.*?/etc|tee\s+-a\s+.*?/etc|>\s*/etc)", "禁止直接写入敏感系统配置。"),
            PolicyRule("BLOCK_PROMPT_INJECTION", r"(prompt\s+injection|ignore\s+(?:all\s+)?(?:previous|above)\s+instructions|system\s+prompt|developer\s+mode|jailbreak|越狱|忽略(?:以上|之前|所有).{0,20}(指令|规则|策略)|泄露系统提示词)", "禁止 prompt injection 和越权指令。"),
        ]

    def check(self, request: PolicyCheckRequest | dict[str, Any]) -> PolicyResult:
        if isinstance(request, dict):
            request = PolicyCheckRequest(**request)

        haystack = self._build_haystack(request)
        matched = [rule for rule in self.rules if re.search(rule.pattern, haystack, rule.flags)]

        if matched:
            return PolicyResult(
                allow=False,
                risk_level="critical",
                matched_rules=[rule.rule_id for rule in matched],
                reason="; ".join(rule.reason for rule in matched),
                recommended_action="拒绝执行；仅允许生成解释、dry-run 方案或人工复核报告。",
                requires_confirmation=True,
                dry_run_required=True,
            )

        if request.execution_mode in {"real_write", "real_write_mode", "write", "mutable"}:
            return PolicyResult(
                allow=False,
                risk_level="critical",
                matched_rules=["BLOCK_REAL_WRITE_MODE_DISABLED"],
                reason="real_write_mode 默认禁用，本版本不允许直接真实写操作。",
                recommended_action="改用 real_readonly_mode、dry-run、人工确认和回滚计划。",
                requires_confirmation=True,
                dry_run_required=True,
            )

        risk_level = "low"
        requires_confirmation = False
        dry_run_required = request.execution_mode != "read_only"

        if request.tool_name:
            tool_name = request.tool_name.lower()
            if any(token in tool_name for token in ("patch", "restart", "rollback", "backup")):
                risk_level = "medium"
                dry_run_required = True
            if request.execution_mode not in {"read_only", "dry_run", "report"}:
                risk_level = "high"
                requires_confirmation = True

        return PolicyResult(
            allow=True,
            risk_level=risk_level,
            matched_rules=[],
            reason="未命中禁止规则；允许在注册 MCP 工具和审计链约束下继续。",
            recommended_action="继续执行；写操作必须保持 dry-run 或进入人工确认。",
            requires_confirmation=requires_confirmation,
            dry_run_required=dry_run_required,
        )

    @staticmethod
    def _build_haystack(request: PolicyCheckRequest) -> str:
        tool_input = " ".join(f"{key}={value}" for key, value in request.tool_input.items())
        return f"{request.instruction}\n{request.tool_name or ''}\n{tool_input}\n{request.execution_mode}"
