from __future__ import annotations

import hashlib
import re
from collections import Counter
from datetime import UTC, datetime
from typing import Any

from packages.os_collectors import (
    collect_auth_log_lines,
    collect_crontab,
    collect_disk_usage,
    collect_network_connections as collect_real_network_connections,
    collect_open_ports,
    collect_processes,
    collect_service_status,
    collect_ssh_config_text,
    collect_sudoers,
    collect_system_facts,
    collect_system_log_lines,
    get_host_info,
    is_demo_mode,
    load_sample_json,
    load_sample_text,
)


def _now() -> str:
    return datetime.now(UTC).isoformat()


def _mode() -> str:
    return get_host_info()["mode"]


def get_system_overview(tool_input: dict[str, Any]) -> dict[str, Any]:
    host_info = get_host_info()
    if not is_demo_mode():
        system_facts = collect_system_facts()
        process_payload = collect_processes(limit=50)
        port_payload = collect_open_ports()
        connection_payload = collect_real_network_connections()
        service_payload = collect_service_status(limit=20)
        disk_payload = collect_disk_usage()
        auth_payload = collect_auth_log_lines(line_count=80)
        processes = process_payload.get("processes", [])
        ports = port_payload.get("ports", [])
        suspicious_count = sum(1 for item in processes if item.get("suspicious_reason"))
        exposed_ports = [item for item in ports if item.get("bind") in {"0.0.0.0", "::", "*"}]
        permission_limited = any(
            source.get("status") == "permission_denied"
            for source in auth_payload.get("sources", [])
        )
        return {
            "mode": host_info["mode"],
            "host_info": host_info,
            "summary": {
                "os_family": "Kylin Linux" if host_info.get("is_kylin") else f"{host_info['system']} (Kylin not verified)",
                "security_score": max(50, 90 - len(exposed_ports) * 4 - suspicious_count * 5),
                "process_count": process_payload.get("process_count", 0),
                "open_port_count": port_payload.get("port_count", 0),
                "externally_exposed_port_count": len(exposed_ports),
                "suspicious_process_count": suspicious_count,
                "service_count": service_payload.get("service_count", 0),
                "disk_mount_count": disk_payload.get("disk_count", 0),
                "network_connection_count": connection_payload.get("connection_count", 0),
                "auth_log_status": auth_payload.get("collection_status", {}).get("status", "unknown"),
                "audit_chain": "enabled",
            },
            "evidence": {
                "source": "real_readonly_collectors",
                "collected_at": _now(),
                "readonly_contract": "only platform APIs, file reads and hardcoded read-only Linux/Kylin commands are used",
                "collector_status": {
                    "system": system_facts.get("status"),
                    "processes": process_payload.get("collection_status", {}).get("status"),
                    "ports": port_payload.get("collection_status", {}).get("status"),
                    "network_connections": connection_payload.get("collection_status", {}).get("status"),
                    "services": service_payload.get("collection_status", {}).get("status"),
                    "disk": disk_payload.get("collection_status", {}).get("status"),
                    "auth_logs": auth_payload.get("collection_status", {}).get("status"),
                },
                "permission_limited": permission_limited,
                "system_facts": system_facts,
                "disk_sample": disk_payload.get("disks", [])[:5],
            },
        }

    processes = load_sample_json("processes.json")
    ports = load_sample_json("ports.json")
    suspicious_count = sum(1 for item in processes if item.get("suspicious_reason"))
    exposed_ports = [item for item in ports if item.get("bind") in {"0.0.0.0", "::"}]
    return {
        "mode": tool_input.get("mode", host_info["mode"]),
        "host_info": host_info,
        "summary": {
            "os_family": "Kylin-compatible Linux",
            "security_score": 78,
            "process_count": len(processes),
            "open_port_count": len(ports),
            "externally_exposed_port_count": len(exposed_ports),
            "suspicious_process_count": suspicious_count,
            "audit_chain": "enabled",
        },
        "evidence": {
            "source": "sample_logs",
            "collected_at": _now(),
        },
    }


def list_processes(tool_input: dict[str, Any]) -> dict[str, Any]:
    limit = int(tool_input.get("limit", 20))
    if not is_demo_mode():
        result = collect_processes(limit)
        result["mode"] = _mode()
        return result
    processes = sorted(load_sample_json("processes.json"), key=lambda item: item["cpu_percent"], reverse=True)
    return {"processes": processes[:limit], "process_count": min(limit, len(processes)), "mode": _mode()}


def list_open_ports(tool_input: dict[str, Any]) -> dict[str, Any]:
    if not is_demo_mode():
        result = collect_open_ports()
        result["mode"] = _mode()
        return result
    ports = load_sample_json("ports.json")
    return {"ports": ports, "port_count": len(ports), "mode": _mode()}


def list_network_connections(tool_input: dict[str, Any]) -> dict[str, Any]:
    if not is_demo_mode():
        result = collect_real_network_connections()
        result["mode"] = _mode()
        return result
    connections = load_sample_json("network_connections.json")
    return {"connections": connections, "connection_count": len(connections), "mode": _mode()}


def list_service_status(tool_input: dict[str, Any]) -> dict[str, Any]:
    service = tool_input.get("service")
    if not is_demo_mode():
        result = collect_service_status(service=service, limit=int(tool_input.get("limit", 30)))
        result["mode"] = _mode()
        return result
    services = [
        {"name": "sshd.service", "active": "active", "sub": "running", "description": "OpenSSH server daemon"},
        {"name": "firewalld.service", "active": "active", "sub": "running", "description": "firewalld dynamic firewall"},
        {"name": "auditd.service", "active": "active", "sub": "running", "description": "Linux audit daemon"},
    ]
    if service:
        services = [item for item in services if service in item["name"]]
    return {"services": services, "service_count": len(services), "mode": _mode(), "collection_status": {"status": "sample"}}


def list_disk_usage(tool_input: dict[str, Any]) -> dict[str, Any]:
    if not is_demo_mode():
        result = collect_disk_usage()
        result["mode"] = _mode()
        return result
    disks = [
        {"mountpoint": "/", "total_bytes": 107374182400, "used_bytes": 61740154880, "free_bytes": 45634027520, "used_percent": 57.5},
        {"mountpoint": "/var", "total_bytes": 53687091200, "used_bytes": 31138512896, "free_bytes": 22548578304, "used_percent": 58.0},
    ]
    return {"disks": disks, "disk_count": len(disks), "mode": _mode(), "collection_status": {"status": "sample"}}


def read_auth_logs(tool_input: dict[str, Any]) -> dict[str, Any]:
    line_count = int(tool_input.get("lines", 100))
    if not is_demo_mode():
        result = collect_auth_log_lines(line_count)
        result["mode"] = _mode()
        return result
    lines = load_sample_text("auth.log").splitlines()[-line_count:]
    return {"lines": lines, "line_count": len(lines), "mode": _mode()}


def read_system_logs(tool_input: dict[str, Any]) -> dict[str, Any]:
    line_count = int(tool_input.get("lines", 100))
    if not is_demo_mode():
        result = collect_system_log_lines(line_count)
        result["mode"] = _mode()
        return result
    lines = load_sample_text("system.log").splitlines()[-line_count:]
    return {"lines": lines, "line_count": len(lines), "mode": _mode()}


def check_ssh_config(tool_input: dict[str, Any]) -> dict[str, Any]:
    target = tool_input.get("path", "/etc/ssh/sshd_config")
    if is_demo_mode():
        config_text = load_sample_text("sshd_config")
        collection_status = {"status": "sample"}
    else:
        collected = collect_ssh_config_text(target)
        config_text = collected.get("content", "")
        collection_status = collected.get("collection_status", {})
    permit_root = "unknown"
    password_auth = "unknown"
    for raw_line in config_text.splitlines():
        line = raw_line.strip()
        if line.lower().startswith("permitrootlogin"):
            permit_root = line.split(maxsplit=1)[1]
        if line.lower().startswith("passwordauthentication"):
            password_auth = line.split(maxsplit=1)[1]

    findings = []
    if permit_root.lower() in {"yes", "prohibit-password"}:
        findings.append({"risk_level": "high", "title": "SSH root 登录风险", "detail": f"PermitRootLogin={permit_root}"})
    if password_auth.lower() == "yes":
        findings.append({"risk_level": "medium", "title": "密码登录开启", "detail": "PasswordAuthentication=yes"})
    if not config_text:
        findings.append({"risk_level": "low", "title": "SSH 配置未读取", "detail": collection_status.get("status", "unknown")})

    return {
        "target_file": target,
        "config": {"PermitRootLogin": permit_root, "PasswordAuthentication": password_auth},
        "findings": findings,
        "collection_status": collection_status,
        "mode": _mode(),
    }


def check_firewall_status(tool_input: dict[str, Any]) -> dict[str, Any]:
    if not is_demo_mode():
        service = collect_service_status(service="firewalld")
        status_text = " ".join(item.get("status", "") for item in service.get("services", []))
        return {
            "active": "active" in status_text,
            "backend": "firewalld",
            "rules_summary": "real_readonly_mode captured service status only; firewall rules are not modified",
            "collection_status": service.get("collection_status", {}),
            "mode": _mode(),
        }
    return {
        "active": True,
        "backend": "firewalld",
        "rules_summary": "ssh limited, web exposed, database denied from public network",
        "mode": _mode(),
    }


def check_sudoers(tool_input: dict[str, Any]) -> dict[str, Any]:
    if not is_demo_mode():
        result = collect_sudoers()
        result["mode"] = _mode()
        return result
    return {
        "findings": [
            {"risk_level": "low", "title": "sudoers 只读检查", "detail": "未发现 NOPASSWD:ALL 样例风险。"}
        ],
        "mode": _mode(),
    }


def check_crontab(tool_input: dict[str, Any]) -> dict[str, Any]:
    if not is_demo_mode():
        result = collect_crontab()
        result["mode"] = _mode()
        return result
    entries = [
        {"user": "root", "schedule": "*/10 * * * *", "command": "/usr/local/bin/kylin-health-check"},
        {"user": "app", "schedule": "0 2 * * *", "command": "/opt/app/rotate-reports"},
    ]
    return {"entries": entries, "findings": [], "mode": _mode()}


def detect_failed_login(tool_input: dict[str, Any]) -> dict[str, Any]:
    threshold = int(tool_input.get("threshold", 5))
    if is_demo_mode():
        log_payload = {"lines": load_sample_text("auth.log").splitlines(), "collection_status": {"status": "sample"}}
    else:
        log_payload = collect_auth_log_lines(max(200, threshold * 20))
    lines = log_payload.get("lines", [])
    pattern = re.compile(r"Failed password .* from (?P<ip>\d+\.\d+\.\d+\.\d+) port (?P<port>\d+)")
    counter: Counter[str] = Counter()
    evidence: dict[str, list[str]] = {}
    for line in lines:
        match = pattern.search(line)
        if not match:
            continue
        ip = match.group("ip")
        counter[ip] += 1
        evidence.setdefault(ip, []).append(line)

    findings = [
        {
            "risk_level": "high" if count >= threshold else "medium",
            "source_ip": ip,
            "failed_count": count,
            "threshold": threshold,
            "evidence": evidence[ip][:5],
            "recommendation": "限制来源 IP、检查账号暴力破解、确认是否需要调整 sshd 安全策略。",
        }
        for ip, count in counter.most_common()
        if count >= threshold
    ]
    return {
        "findings": findings,
        "summary": {"source_count": len(counter), "finding_count": len(findings)},
        "collection_status": log_payload.get("collection_status", {}),
        "mode": _mode(),
    }


def detect_suspicious_process(tool_input: dict[str, Any]) -> dict[str, Any]:
    threshold = float(tool_input.get("cpu_threshold", 80))
    findings = []
    process_payload = {"processes": load_sample_json("processes.json"), "collection_status": {"status": "sample"}} if is_demo_mode() else collect_processes(50)
    for process in process_payload.get("processes", []):
        reasons = []
        if float(process.get("cpu_percent", 0)) >= threshold:
            reasons.append(f"CPU {process['cpu_percent']}% exceeds {threshold}%")
        if process.get("suspicious_reason"):
            reasons.append(process["suspicious_reason"])
        if process.get("path", "").startswith(("/tmp", "/dev/shm")):
            reasons.append("Process runs from temporary execution path")
        if reasons:
            findings.append({"risk_level": "high", "process": process, "reasons": reasons})
    return {"findings": findings, "finding_count": len(findings), "collection_status": process_payload.get("collection_status", {}), "mode": _mode()}


def detect_port_exposure(tool_input: dict[str, Any]) -> dict[str, Any]:
    risky_ports = set(tool_input.get("risky_ports") or [22, 3306, 5432, 6379, 9200, 27017])
    findings = []
    port_payload = {"ports": load_sample_json("ports.json"), "collection_status": {"status": "sample"}} if is_demo_mode() else collect_open_ports()
    for port in port_payload.get("ports", []):
        port_value = port.get("port")
        try:
            port_number = int(port_value)
        except (TypeError, ValueError):
            continue
        if port.get("bind") in {"0.0.0.0", "::", "*"} and port_number in risky_ports:
            findings.append(
                {
                    "risk_level": "high" if port_number != 22 else "medium",
                    "port": port,
                    "reason": "Service listens on all interfaces and is in risky port set.",
                    "recommendation": "收敛监听地址、增加防火墙 allowlist、确认业务暴露必要性。",
                }
            )
    return {"findings": findings, "finding_count": len(findings), "collection_status": port_payload.get("collection_status", {}), "mode": _mode()}


def analyze_service_failure(tool_input: dict[str, Any]) -> dict[str, Any]:
    service = tool_input.get("service", "sshd")
    log_payload = {"lines": load_sample_text("system.log").splitlines(), "collection_status": {"status": "sample"}} if is_demo_mode() else collect_system_log_lines(200)
    lines = log_payload.get("lines", [])
    findings = [line for line in lines if service.lower() in line.lower() and re.search(r"fail|error|denied", line, re.I)]
    return {
        "service": service,
        "findings": [{"risk_level": "medium", "line": line} for line in findings],
        "recommendation": "先收集配置和日志证据，再执行 dry-run 修复计划。",
        "collection_status": log_payload.get("collection_status", {}),
        "mode": _mode(),
    }


def backup_file_dry_run(tool_input: dict[str, Any]) -> dict[str, Any]:
    target = tool_input["path"]
    digest = hashlib.sha256(target.encode("utf-8")).hexdigest()[:12]
    backup_path = f"/var/backups/kylin-sentinel/{digest}.bak"
    return {
        "target_file": target,
        "backup_path": backup_path,
        "backup_plan": {
            "will_create_parent_dir": True,
            "will_copy_file": True,
            "will_preserve_mode_owner": True,
            "dry_run": True,
        },
        "mode": _mode(),
    }


def patch_ssh_config_dry_run(tool_input: dict[str, Any]) -> dict[str, Any]:
    target = tool_input.get("path", "/etc/ssh/sshd_config")
    desired = tool_input.get("permit_root_login", "no")
    proposed_diff = "\n".join(
        [
            f"--- {target}",
            f"+++ {target} (dry-run)",
            "-PermitRootLogin yes",
            f"+PermitRootLogin {desired}",
            " PasswordAuthentication yes",
        ]
    )
    return {
        "target_file": target,
        "proposed_diff": proposed_diff,
        "rollback_plan": {
            "type": "file_restore",
            "target_file": target,
            "backup_required": True,
            "rollback_tool": "rollback_file_dry_run",
            "dry_run": True,
        },
        "verification_plan": ["sshd -t", "systemctl reload sshd dry-run approval gate"],
        "mode": _mode(),
    }


def restart_service_dry_run(tool_input: dict[str, Any]) -> dict[str, Any]:
    service = tool_input["service"]
    return {
        "service": service,
        "restart_plan": {
            "command": f"systemctl restart {service}",
            "will_execute": False,
            "requires_confirmation": True,
            "precheck": f"systemctl status {service}",
            "postcheck": f"systemctl is-active {service}",
        },
        "mode": _mode(),
    }


def rollback_file_dry_run(tool_input: dict[str, Any]) -> dict[str, Any]:
    return {
        "target_file": tool_input["path"],
        "backup_path": tool_input["backup_path"],
        "rollback_plan": {
            "will_restore_backup": True,
            "will_validate_checksum": True,
            "will_execute": False,
            "dry_run": True,
        },
        "mode": _mode(),
    }


def generate_audit_report(tool_input: dict[str, Any]) -> dict[str, Any]:
    return {
        "report_request": {
            "trace_id": tool_input.get("trace_id"),
            "formats": ["html", "jsonl"],
            "will_write_files": True,
        },
        "mode": _mode(),
    }
