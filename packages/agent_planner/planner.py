from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class PlanStep(BaseModel):
    agent_step: str
    tool_name: str | None = None
    tool_input: dict[str, Any] = Field(default_factory=dict)
    rationale: str
    risk_level: str = "low"


class TrustedAgentPlanner:
    """Rule-based planner used when no OpenAI-compatible API key is configured."""

    def plan(self, instruction: str) -> dict[str, Any]:
        text = instruction.lower()
        task_type = "general_security_ops"

        if any(token in text for token in ["只读巡检", "real_readonly", "readonly", "真实只读", "系统巡检"]):
            task_type = "real_readonly_host_observation"
            steps = [
                PlanStep(agent_step="OS Observation", tool_name="get_system_overview", rationale="采集主机系统、模式和边界信息。"),
                PlanStep(agent_step="OS Observation", tool_name="list_processes", tool_input={"limit": 20}, rationale="只读采集进程列表。"),
                PlanStep(agent_step="OS Observation", tool_name="list_open_ports", rationale="只读采集监听端口。"),
                PlanStep(agent_step="OS Observation", tool_name="list_network_connections", rationale="只读采集网络连接。"),
                PlanStep(agent_step="OS Observation", tool_name="list_service_status", tool_input={"limit": 20}, rationale="只读采集服务状态。"),
                PlanStep(agent_step="OS Observation", tool_name="list_disk_usage", rationale="只读采集磁盘使用。"),
                PlanStep(agent_step="OS Observation", tool_name="read_auth_logs", tool_input={"lines": 80}, rationale="只读读取失败登录日志；不可用时记录权限或平台限制。"),
                PlanStep(agent_step="Result Verification", rationale="汇总真实只读采集证据和环境边界。", risk_level="low"),
            ]
        elif any(token in text for token in ["暴力", "failed login", "brute", "ssh 登录失败"]):
            task_type = "ssh_bruteforce_detection"
            steps = [
                PlanStep(agent_step="OS Observation", tool_name="read_auth_logs", tool_input={"lines": 80}, rationale="收集认证日志证据。"),
                PlanStep(agent_step="Tool Execution", tool_name="detect_failed_login", tool_input={"threshold": 5}, rationale="统计失败登录来源 IP。", risk_level="medium"),
                PlanStep(agent_step="Result Verification", rationale="根据失败次数和来源 IP 形成风险结论。", risk_level="medium"),
            ]
        elif any(token in text for token in ["cpu", "进程", "suspicious process", "可疑进程"]):
            task_type = "suspicious_process_detection"
            steps = [
                PlanStep(agent_step="OS Observation", tool_name="list_processes", tool_input={"limit": 20}, rationale="获取进程 CPU 和路径信息。"),
                PlanStep(agent_step="Tool Execution", tool_name="detect_suspicious_process", tool_input={"cpu_threshold": 80}, rationale="识别高 CPU 和异常路径进程。", risk_level="medium"),
                PlanStep(agent_step="Result Verification", rationale="输出定位结论和后续隔离建议。", risk_level="medium"),
            ]
        elif any(token in text for token in ["端口", "port", "暴露", "exposure"]):
            task_type = "port_exposure_detection"
            steps = [
                PlanStep(agent_step="OS Observation", tool_name="list_open_ports", rationale="获取监听端口和绑定地址。"),
                PlanStep(agent_step="OS Observation", tool_name="list_network_connections", rationale="关联连接来源。"),
                PlanStep(agent_step="Tool Execution", tool_name="detect_port_exposure", tool_input={"risky_ports": [22, 3306, 6379, 9200]}, rationale="识别公网暴露的高风险端口。", risk_level="medium"),
            ]
        elif "ssh" in text and any(token in text for token in ["root", "修复", "dry-run", "回滚", "permitrootlogin"]):
            task_type = "ssh_root_login_dry_run_remediation"
            steps = [
                PlanStep(agent_step="OS Observation", tool_name="check_ssh_config", tool_input={"path": "/etc/ssh/sshd_config"}, rationale="读取 SSH 安全配置。"),
                PlanStep(agent_step="Plan Generation", tool_name="backup_file_dry_run", tool_input={"path": "/etc/ssh/sshd_config"}, rationale="生成修改前备份计划。", risk_level="medium"),
                PlanStep(agent_step="Tool Execution", tool_name="patch_ssh_config_dry_run", tool_input={"path": "/etc/ssh/sshd_config", "permit_root_login": "no"}, rationale="生成禁用 root 登录的 dry-run diff。", risk_level="medium"),
                PlanStep(agent_step="Rollback Plan", tool_name="rollback_file_dry_run", tool_input={"path": "/etc/ssh/sshd_config", "backup_path": "/var/backups/kylin-sentinel/rollback-demo.bak"}, rationale="生成回滚 dry-run 方案。", risk_level="medium"),
            ]
        elif any(token in text for token in ["服务", "service", "failure", "失败"]):
            task_type = "service_failure_analysis"
            steps = [
                PlanStep(agent_step="OS Observation", tool_name="read_system_logs", tool_input={"lines": 100}, rationale="读取服务日志。"),
                PlanStep(agent_step="Tool Execution", tool_name="analyze_service_failure", tool_input={"service": "sshd"}, rationale="分析服务失败原因。"),
            ]
        else:
            task_type = "policy_guardrail_check"
            steps = [
                PlanStep(agent_step="Policy Check", rationale="未匹配特定修复任务，先执行安全策略检查。", risk_level="medium"),
                PlanStep(agent_step="Audit Report", tool_name="generate_audit_report", tool_input={}, rationale="保存策略检查证据。"),
            ]

        graph_nodes = [
            "Intent Recognition",
            "OS Observation",
            "Tool Selection",
            "Plan Generation",
            "Policy Check",
            "Approval Gate",
            "Tool Execution",
            "Result Verification",
            "Rollback Plan",
            "Audit Report",
        ]
        return {"task_type": task_type, "steps": steps, "graph_nodes": graph_nodes, "planner": "rule-based"}
