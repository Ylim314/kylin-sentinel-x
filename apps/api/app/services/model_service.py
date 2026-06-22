from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import httpx
from pydantic import BaseModel, Field

from packages.agent_planner import PlanStep, TrustedAgentPlanner
from packages.mcp_tools import ToolRegistry
from packages.policy_engine import SecurityPolicyEngine


DEFAULT_DEEPSEEK_BASE_URL = "https://api.deepseek.com"
DEFAULT_DEEPSEEK_MODEL = "deepseek-v4-flash"
ROOT_DIR = Path(__file__).resolve().parents[4]
SECRET_ENV_PATH = ROOT_DIR / ".secrets" / "deepseek.env"
SECRET_FILE_DISABLE_VALUES = {"1", "true", "yes", "on"}
GRAPH_NODES = [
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
ALLOWED_RISK_LEVELS = {"low", "medium", "high", "critical"}


class ModelTestRequest(BaseModel):
    instruction: str = Field(..., min_length=1, description="Security operations instruction to plan.")


class ModelStatusResponse(BaseModel):
    provider: str
    configured: bool
    model: str
    base_url_host: str
    fallback_enabled: bool
    last_error_summary: str | None = None
    key_loaded: bool


class ModelPlanResponse(BaseModel):
    provider: str
    configured: bool
    model: str
    planner: str
    fallback_used: bool
    fallback_reason: str | None = None
    task_type: str
    graph_nodes: list[str]
    steps: list[PlanStep]
    policy_result: dict[str, Any]
    safety_contract: dict[str, bool]


@dataclass(frozen=True)
class ModelConfig:
    provider: str
    model: str
    base_url: str
    api_key: str | None
    fallback_enabled: bool

    @property
    def configured(self) -> bool:
        return self.provider == "deepseek" and bool(self.api_key)

    @property
    def key_loaded(self) -> bool:
        return bool(self.api_key)

    @property
    def base_url_host(self) -> str:
        parsed = urlparse(self.base_url)
        return parsed.netloc or parsed.path


class ModelPlannerService:
    """Optional DeepSeek planner that only produces plans, never executes tools."""

    def __init__(
        self,
        fallback_planner: TrustedAgentPlanner,
        registry: ToolRegistry,
        policy_engine: SecurityPolicyEngine,
        timeout_seconds: float = 30.0,
    ) -> None:
        self.fallback_planner = fallback_planner
        self.registry = registry
        self.policy_engine = policy_engine
        self.timeout_seconds = timeout_seconds
        self.last_error_summary: str | None = None

    def status(self) -> ModelStatusResponse:
        config = self._read_config()
        return ModelStatusResponse(
            provider=config.provider,
            configured=config.configured,
            model=config.model,
            base_url_host=config.base_url_host,
            fallback_enabled=config.fallback_enabled,
            last_error_summary=self.last_error_summary,
            key_loaded=config.key_loaded,
        )

    def plan(self, instruction: str) -> ModelPlanResponse:
        config = self._read_config()
        policy_result = self.policy_engine.check({"instruction": instruction, "execution_mode": "read_only"})
        if not policy_result.allow:
            return ModelPlanResponse(
                provider=config.provider,
                configured=config.configured,
                model=config.model,
                planner="policy-guard",
                fallback_used=False,
                task_type="policy_guardrail_check",
                graph_nodes=GRAPH_NODES,
                steps=[
                    PlanStep(
                        agent_step="Policy Check",
                        rationale="指令命中高危策略，模型只返回拒绝计划，不执行任何工具。",
                        risk_level=policy_result.risk_level,
                    )
                ],
                policy_result=policy_result.model_dump(),
                safety_contract=self._safety_contract(),
            )

        if not config.configured:
            return self._fallback_response(
                instruction=instruction,
                config=config,
                policy_result=policy_result.model_dump(),
                reason="DeepSeek is not configured; using rule-based planner.",
            )

        try:
            raw_content = self._call_deepseek(config, instruction)
            plan = self._parse_model_plan(raw_content, instruction)
            self.last_error_summary = None
            return ModelPlanResponse(
                provider=config.provider,
                configured=config.configured,
                model=config.model,
                planner="deepseek",
                fallback_used=False,
                task_type=plan["task_type"],
                graph_nodes=plan["graph_nodes"],
                steps=plan["steps"],
                policy_result=policy_result.model_dump(),
                safety_contract=self._safety_contract(),
            )
        except Exception as exc:  # pragma: no cover - network/provider failures are environment dependent
            self.last_error_summary = self._summarize_error(exc, config)
            if not config.fallback_enabled:
                raise
            return self._fallback_response(
                instruction=instruction,
                config=config,
                policy_result=policy_result.model_dump(),
                reason=f"DeepSeek planner failed; using rule-based planner. {self.last_error_summary}",
            )

    def _fallback_response(
        self,
        instruction: str,
        config: ModelConfig,
        policy_result: dict[str, Any],
        reason: str,
    ) -> ModelPlanResponse:
        plan = self.fallback_planner.plan(instruction)
        return ModelPlanResponse(
            provider=config.provider,
            configured=config.configured,
            model=config.model,
            planner=plan["planner"],
            fallback_used=True,
            fallback_reason=reason,
            task_type=plan["task_type"],
            graph_nodes=plan["graph_nodes"],
            steps=plan["steps"],
            policy_result=policy_result,
            safety_contract=self._safety_contract(),
        )

    def _call_deepseek(self, config: ModelConfig, instruction: str) -> str:
        payload = {
            "model": config.model,
            "temperature": 0.1,
            "stream": False,
            "response_format": {"type": "json_object"},
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You are a planner for a trusted security operations agent. "
                        "Return JSON only. The JSON must contain task_type, graph_nodes, and steps. "
                        "Each step must contain agent_step, tool_name, tool_input, rationale, and risk_level. "
                        "Use only the registered MCP tool names supplied by the user. "
                        "Never output shell commands as actions and never claim that tools were executed. "
                        "All write-like work must be dry-run and must preserve policy guard, approval, rollback, and audit-chain gates."
                    ),
                },
                {
                    "role": "user",
                    "content": json.dumps(
                        {
                            "instruction": instruction,
                            "registered_mcp_tools": self._tool_contract(),
                            "allowed_graph_nodes": GRAPH_NODES,
                            "output_schema": {
                                "task_type": "string",
                                "graph_nodes": ["string"],
                                "steps": [
                                    {
                                        "agent_step": "string",
                                        "tool_name": "string or null",
                                        "tool_input": "object",
                                        "rationale": "string",
                                        "risk_level": "low|medium|high|critical",
                                    }
                                ],
                            },
                            "non_execution_contract": self._safety_contract(),
                        },
                        ensure_ascii=False,
                    ),
                },
            ],
        }
        headers = {"Authorization": f"Bearer {config.api_key}", "Content-Type": "application/json"}
        endpoint = f"{config.base_url.rstrip('/')}/chat/completions"
        with httpx.Client(timeout=self.timeout_seconds) as client:
            response = client.post(endpoint, headers=headers, json=payload)
            response.raise_for_status()
            data = response.json()
        return str(data["choices"][0]["message"]["content"])

    def _parse_model_plan(self, raw_content: str, instruction: str) -> dict[str, Any]:
        parsed = self._extract_json(raw_content)
        steps_raw = parsed.get("steps")
        if not isinstance(steps_raw, list) or not steps_raw:
            raise ValueError("DeepSeek response did not include plan steps.")

        task_type = parsed.get("task_type")
        if not isinstance(task_type, str) or not task_type.strip():
            task_type = "general_security_ops"

        graph_nodes = parsed.get("graph_nodes")
        if not isinstance(graph_nodes, list) or not all(isinstance(item, str) for item in graph_nodes):
            graph_nodes = GRAPH_NODES

        allowed_tools = {definition.name for definition in self.registry.list_definitions()}
        steps: list[PlanStep] = []
        for item in steps_raw[:10]:
            if not isinstance(item, dict):
                raise ValueError("DeepSeek response contained an invalid plan step.")
            agent_step = item.get("agent_step")
            if not isinstance(agent_step, str) or agent_step not in GRAPH_NODES:
                agent_step = "Plan Generation"

            tool_name = item.get("tool_name")
            if tool_name in {"", "none", "None"}:
                tool_name = None
            if tool_name is not None:
                if not isinstance(tool_name, str) or tool_name not in allowed_tools:
                    raise ValueError(f"DeepSeek selected an unregistered MCP tool: {tool_name!r}")
                definition = self.registry.get(tool_name).definition
                tool_input = item.get("tool_input") if isinstance(item.get("tool_input"), dict) else {}
                tool_policy = self.policy_engine.check(
                    {
                        "instruction": instruction,
                        "tool_name": tool_name,
                        "tool_input": tool_input,
                        "execution_mode": definition.execution_mode,
                    }
                )
                if not tool_policy.allow:
                    raise ValueError(f"DeepSeek plan failed policy guard for tool {tool_name}.")
            else:
                tool_input = {}

            rationale = item.get("rationale")
            if not isinstance(rationale, str) or not rationale.strip():
                rationale = "模型生成计划步骤；仅作为计划，尚未执行。"

            risk_level = item.get("risk_level")
            if not isinstance(risk_level, str) or risk_level not in ALLOWED_RISK_LEVELS:
                risk_level = self.registry.get(tool_name).definition.risk_level if tool_name else "low"

            steps.append(
                PlanStep(
                    agent_step=agent_step,
                    tool_name=tool_name,
                    tool_input=tool_input,
                    rationale=rationale,
                    risk_level=risk_level,
                )
            )

        return {"task_type": task_type.strip(), "graph_nodes": graph_nodes, "steps": steps}

    @staticmethod
    def _extract_json(raw_content: str) -> dict[str, Any]:
        text = raw_content.strip()
        if text.startswith("```"):
            text = re.sub(r"^```(?:json)?\s*", "", text)
            text = re.sub(r"\s*```$", "", text)
        try:
            parsed = json.loads(text)
        except json.JSONDecodeError:
            start = text.find("{")
            end = text.rfind("}")
            if start == -1 or end == -1 or end <= start:
                raise
            parsed = json.loads(text[start : end + 1])
        if not isinstance(parsed, dict):
            raise ValueError("DeepSeek response was not a JSON object.")
        return parsed

    @staticmethod
    def _read_config() -> ModelConfig:
        file_values = ModelPlannerService._read_secret_env()
        provider = ModelPlannerService._config_value("MODEL_PROVIDER", file_values, "deepseek").strip().lower()
        if provider in {"rule", "rule_based", "rulebased"}:
            provider = "rule-based"
        fallback_enabled = ModelPlannerService._config_value("MODEL_FALLBACK_ENABLED", file_values, "true").strip().lower() not in {"0", "false", "no"}
        return ModelConfig(
            provider=provider,
            model=ModelPlannerService._config_value("DEEPSEEK_MODEL", file_values, DEFAULT_DEEPSEEK_MODEL).strip(),
            base_url=ModelPlannerService._config_value("DEEPSEEK_BASE_URL", file_values, DEFAULT_DEEPSEEK_BASE_URL).strip(),
            api_key=ModelPlannerService._config_value("DEEPSEEK_API_KEY", file_values, "").strip() or None,
            fallback_enabled=fallback_enabled,
        )

    @staticmethod
    def _config_value(name: str, file_values: dict[str, str], default: str) -> str:
        env_value = os.getenv(name)
        if env_value is not None and env_value.strip():
            return env_value
        file_value = file_values.get(name)
        if file_value is not None and file_value.strip():
            return file_value
        return default

    @staticmethod
    def _read_secret_env() -> dict[str, str]:
        disabled = os.getenv("KYLIN_SENTINEL_DISABLE_SECRET_FILE", "").strip().lower() in SECRET_FILE_DISABLE_VALUES
        if disabled or not SECRET_ENV_PATH.exists():
            return {}

        values: dict[str, str] = {}
        for raw_line in SECRET_ENV_PATH.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            if line.startswith("export "):
                line = line[len("export ") :].strip()
            key, separator, value = line.partition("=")
            if not separator:
                continue
            key = key.strip()
            if not re.fullmatch(r"[A-Z0-9_]+", key):
                continue
            value = value.strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
                value = value[1:-1]
            values[key] = value
        return values

    def _tool_contract(self) -> list[dict[str, Any]]:
        return [
            {
                "name": definition.name,
                "risk_level": definition.risk_level,
                "execution_mode": definition.execution_mode,
                "read_only": definition.read_only,
                "requires_confirmation": definition.requires_confirmation,
                "supports_rollback": definition.supports_rollback,
                "input_schema": definition.input_schema,
            }
            for definition in self.registry.list_definitions()
        ]

    @staticmethod
    def _safety_contract() -> dict[str, bool]:
        return {
            "model_output_plan_only": True,
            "direct_shell_execution_allowed": False,
            "mcp_tool_registry_required": True,
            "policy_guard_required": True,
            "dry_run_required_for_write_like_steps": True,
            "audit_chain_required": True,
        }

    @staticmethod
    def _summarize_error(exc: Exception, config: ModelConfig) -> str:
        summary = str(exc).replace("\n", " ").strip() or exc.__class__.__name__
        if config.api_key:
            summary = summary.replace(config.api_key, "[redacted-api-key]")
        summary = re.sub(r"Bearer\s+[A-Za-z0-9._\-]+", "Bearer [redacted-api-key]", summary)
        return summary[:240]
