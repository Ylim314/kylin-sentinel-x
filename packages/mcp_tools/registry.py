from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from pydantic import BaseModel, Field

from . import tools


class ToolDefinition(BaseModel):
    name: str
    description: str
    input_schema: dict[str, Any]
    output_schema: dict[str, Any]
    risk_level: str
    read_only: bool
    requires_confirmation: bool
    supports_rollback: bool
    timeout: int
    execution_mode: str
    audit_fields: list[str] = Field(default_factory=list)


@dataclass(frozen=True)
class RegisteredTool:
    definition: ToolDefinition
    handler: Callable[[dict[str, Any]], dict[str, Any]]


class ToolRegistry:
    def __init__(self) -> None:
        self._tools: dict[str, RegisteredTool] = {}

    def register(self, definition: ToolDefinition, handler: Callable[[dict[str, Any]], dict[str, Any]]) -> None:
        self._tools[definition.name] = RegisteredTool(definition=definition, handler=handler)

    def list_definitions(self) -> list[ToolDefinition]:
        return [registered.definition for registered in self._tools.values()]

    def get(self, name: str) -> RegisteredTool:
        if name not in self._tools:
            raise KeyError(f"Unknown MCP tool: {name}")
        return self._tools[name]


def _schema(properties: dict[str, Any] | None = None, required: list[str] | None = None) -> dict[str, Any]:
    return {"type": "object", "properties": properties or {}, "required": required or []}


def _output(properties: dict[str, Any] | None = None) -> dict[str, Any]:
    return {"type": "object", "properties": properties or {}}


def build_default_registry() -> ToolRegistry:
    registry = ToolRegistry()
    common_audit = ["mode", "host_info", "evidence"]

    definitions: list[tuple[ToolDefinition, Callable[[dict[str, Any]], dict[str, Any]]]] = [
        (
            ToolDefinition(
                name="get_system_overview",
                description="Collect host, OS, CPU, memory, security posture and demo/real mode labels.",
                input_schema=_schema({"mode": {"type": "string", "default": "demo"}}),
                output_schema=_output({"host_info": {"type": "object"}, "summary": {"type": "object"}}),
                risk_level="low",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit,
            ),
            tools.get_system_overview,
        ),
        (
            ToolDefinition(
                name="list_processes",
                description="List processes with CPU, memory, user, command and suspicious markers.",
                input_schema=_schema({"limit": {"type": "integer", "default": 20}}),
                output_schema=_output({"processes": {"type": "array"}}),
                risk_level="low",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit + ["process_count"],
            ),
            tools.list_processes,
        ),
        (
            ToolDefinition(
                name="list_open_ports",
                description="List listening ports and exposure scope.",
                input_schema=_schema(),
                output_schema=_output({"ports": {"type": "array"}}),
                risk_level="low",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit + ["port_count"],
            ),
            tools.list_open_ports,
        ),
        (
            ToolDefinition(
                name="list_network_connections",
                description="List network connections from sample or real collector.",
                input_schema=_schema(),
                output_schema=_output({"connections": {"type": "array"}}),
                risk_level="low",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit + ["connection_count"],
            ),
            tools.list_network_connections,
        ),
        (
            ToolDefinition(
                name="list_service_status",
                description="Collect Linux/Kylin service status using read-only systemctl status/list-units calls when available.",
                input_schema=_schema({"service": {"type": "string"}, "limit": {"type": "integer", "default": 30}}),
                output_schema=_output({"services": {"type": "array"}, "collection_status": {"type": "object"}}),
                risk_level="low",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit + ["service_count"],
            ),
            tools.list_service_status,
        ),
        (
            ToolDefinition(
                name="list_disk_usage",
                description="Collect mounted disk usage using read-only filesystem metadata APIs.",
                input_schema=_schema(),
                output_schema=_output({"disks": {"type": "array"}, "collection_status": {"type": "object"}}),
                risk_level="low",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit + ["disk_count"],
            ),
            tools.list_disk_usage,
        ),
        (
            ToolDefinition(
                name="read_auth_logs",
                description="Read authentication logs with sensitive paths redacted in demo reports.",
                input_schema=_schema({"lines": {"type": "integer", "default": 100}}),
                output_schema=_output({"lines": {"type": "array"}}),
                risk_level="low",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit + ["line_count"],
            ),
            tools.read_auth_logs,
        ),
        (
            ToolDefinition(
                name="read_system_logs",
                description="Read system service logs for failure analysis.",
                input_schema=_schema({"lines": {"type": "integer", "default": 100}}),
                output_schema=_output({"lines": {"type": "array"}}),
                risk_level="low",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit + ["line_count"],
            ),
            tools.read_system_logs,
        ),
        (
            ToolDefinition(
                name="check_ssh_config",
                description="Check sshd_config security posture, including PermitRootLogin.",
                input_schema=_schema({"path": {"type": "string", "default": "/etc/ssh/sshd_config"}}),
                output_schema=_output({"findings": {"type": "array"}, "config": {"type": "object"}}),
                risk_level="low",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit + ["target_file"],
            ),
            tools.check_ssh_config,
        ),
        (
            ToolDefinition(
                name="check_firewall_status",
                description="Check firewall status without changing firewall configuration.",
                input_schema=_schema(),
                output_schema=_output({"active": {"type": "boolean"}, "rules_summary": {"type": "string"}}),
                risk_level="low",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit,
            ),
            tools.check_firewall_status,
        ),
        (
            ToolDefinition(
                name="check_sudoers",
                description="Inspect sudoers risk indicators in read-only mode.",
                input_schema=_schema(),
                output_schema=_output({"findings": {"type": "array"}}),
                risk_level="medium",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit,
            ),
            tools.check_sudoers,
        ),
        (
            ToolDefinition(
                name="check_crontab",
                description="Inspect cron entries for suspicious persistence.",
                input_schema=_schema(),
                output_schema=_output({"entries": {"type": "array"}, "findings": {"type": "array"}}),
                risk_level="low",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit,
            ),
            tools.check_crontab,
        ),
        (
            ToolDefinition(
                name="detect_failed_login",
                description="Detect SSH brute-force patterns from authentication logs.",
                input_schema=_schema({"threshold": {"type": "integer", "default": 5}}),
                output_schema=_output({"findings": {"type": "array"}, "summary": {"type": "object"}}),
                risk_level="medium",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit + ["finding_count"],
            ),
            tools.detect_failed_login,
        ),
        (
            ToolDefinition(
                name="detect_suspicious_process",
                description="Detect suspicious process indicators such as high CPU, temp path execution and masquerading names.",
                input_schema=_schema({"cpu_threshold": {"type": "number", "default": 80}}),
                output_schema=_output({"findings": {"type": "array"}}),
                risk_level="medium",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit + ["finding_count"],
            ),
            tools.detect_suspicious_process,
        ),
        (
            ToolDefinition(
                name="detect_port_exposure",
                description="Detect externally exposed risky service ports.",
                input_schema=_schema({"risky_ports": {"type": "array", "items": {"type": "integer"}}}),
                output_schema=_output({"findings": {"type": "array"}}),
                risk_level="medium",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit + ["finding_count"],
            ),
            tools.detect_port_exposure,
        ),
        (
            ToolDefinition(
                name="analyze_service_failure",
                description="Analyze service failure symptoms from system logs.",
                input_schema=_schema({"service": {"type": "string", "default": "sshd"}}),
                output_schema=_output({"findings": {"type": "array"}, "recommendation": {"type": "string"}}),
                risk_level="low",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=5,
                execution_mode="read_only",
                audit_fields=common_audit + ["service"],
            ),
            tools.analyze_service_failure,
        ),
        (
            ToolDefinition(
                name="backup_file_dry_run",
                description="Generate a backup plan for a target file without writing files.",
                input_schema=_schema({"path": {"type": "string"}}, ["path"]),
                output_schema=_output({"backup_plan": {"type": "object"}}),
                risk_level="medium",
                read_only=False,
                requires_confirmation=False,
                supports_rollback=True,
                timeout=5,
                execution_mode="dry_run",
                audit_fields=common_audit + ["target_file", "backup_path"],
            ),
            tools.backup_file_dry_run,
        ),
        (
            ToolDefinition(
                name="patch_ssh_config_dry_run",
                description="Generate a dry-run diff for safer sshd_config settings.",
                input_schema=_schema({"path": {"type": "string", "default": "/etc/ssh/sshd_config"}, "permit_root_login": {"type": "string", "default": "no"}}),
                output_schema=_output({"proposed_diff": {"type": "string"}, "rollback_plan": {"type": "object"}}),
                risk_level="medium",
                read_only=False,
                requires_confirmation=False,
                supports_rollback=True,
                timeout=5,
                execution_mode="dry_run",
                audit_fields=common_audit + ["target_file", "proposed_diff"],
            ),
            tools.patch_ssh_config_dry_run,
        ),
        (
            ToolDefinition(
                name="restart_service_dry_run",
                description="Generate a service restart plan without restarting the service.",
                input_schema=_schema({"service": {"type": "string"}}, ["service"]),
                output_schema=_output({"restart_plan": {"type": "object"}}),
                risk_level="medium",
                read_only=False,
                requires_confirmation=True,
                supports_rollback=False,
                timeout=5,
                execution_mode="dry_run",
                audit_fields=common_audit + ["service"],
            ),
            tools.restart_service_dry_run,
        ),
        (
            ToolDefinition(
                name="rollback_file_dry_run",
                description="Generate a rollback plan without overwriting files.",
                input_schema=_schema({"path": {"type": "string"}, "backup_path": {"type": "string"}}, ["path", "backup_path"]),
                output_schema=_output({"rollback_plan": {"type": "object"}}),
                risk_level="medium",
                read_only=False,
                requires_confirmation=False,
                supports_rollback=True,
                timeout=5,
                execution_mode="dry_run",
                audit_fields=common_audit + ["target_file", "backup_path"],
            ),
            tools.rollback_file_dry_run,
        ),
        (
            ToolDefinition(
                name="generate_audit_report",
                description="Generate an audit report request object; report files are produced by report_generator.",
                input_schema=_schema({"trace_id": {"type": "string"}}),
                output_schema=_output({"report_request": {"type": "object"}}),
                risk_level="low",
                read_only=True,
                requires_confirmation=False,
                supports_rollback=False,
                timeout=10,
                execution_mode="report",
                audit_fields=common_audit + ["trace_id"],
            ),
            tools.generate_audit_report,
        ),
    ]

    for definition, handler in definitions:
        registry.register(definition, handler)
    return registry
