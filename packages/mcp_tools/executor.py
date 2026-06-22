from __future__ import annotations

import time
from typing import Any

from pydantic import BaseModel, Field

from packages.os_collectors import get_host_info

from .registry import ToolDefinition, ToolRegistry


class ToolExecutionResult(BaseModel):
    tool_name: str
    execution_mode: str
    ok: bool
    elapsed_ms: int
    result: dict[str, Any] = Field(default_factory=dict)
    error: str | None = None
    definition: ToolDefinition


class ToolExecutor:
    def __init__(self, registry: ToolRegistry) -> None:
        self.registry = registry

    def execute(self, name: str, tool_input: dict[str, Any] | None = None) -> ToolExecutionResult:
        tool_input = tool_input or {}
        registered = self.registry.get(name)
        definition = registered.definition
        started = time.perf_counter()
        try:
            self._validate_required(definition, tool_input)
            self._validate_mode_contract(definition)
            result = registered.handler(tool_input)
            return ToolExecutionResult(
                tool_name=name,
                execution_mode=definition.execution_mode,
                ok=True,
                elapsed_ms=int((time.perf_counter() - started) * 1000),
                result=result,
                definition=definition,
            )
        except Exception as exc:  # pragma: no cover - defensive audit path
            return ToolExecutionResult(
                tool_name=name,
                execution_mode=definition.execution_mode,
                ok=False,
                elapsed_ms=int((time.perf_counter() - started) * 1000),
                error=str(exc),
                definition=definition,
            )

    @staticmethod
    def _validate_required(definition: ToolDefinition, tool_input: dict[str, Any]) -> None:
        required = definition.input_schema.get("required", [])
        missing = [field for field in required if field not in tool_input]
        if missing:
            raise ValueError(f"Missing required tool input fields for {definition.name}: {', '.join(missing)}")

    @staticmethod
    def _validate_mode_contract(definition: ToolDefinition) -> None:
        host_info = get_host_info()
        if host_info["mode"] == "real_readonly_mode" and definition.execution_mode not in {"read_only", "dry_run", "report"}:
            raise PermissionError(f"{definition.name} is not allowed in real_readonly_mode")
        if definition.execution_mode in {"real_write", "write"} and not host_info.get("real_write_enabled"):
            raise PermissionError(f"{definition.name} requires real_write_mode, which is disabled")
