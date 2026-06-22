from __future__ import annotations

import collections
import json
import os
import platform
import shutil
import subprocess
from pathlib import Path
from typing import Any


ROOT_DIR = Path(__file__).resolve().parents[2]
SAMPLE_DIR = ROOT_DIR / "data" / "sample_logs"

MODE_ALIASES = {
    "demo": "demo_mode",
    "demo_mode": "demo_mode",
    "real": "real_readonly_mode",
    "real_mode": "real_readonly_mode",
    "real_readonly": "real_readonly_mode",
    "real_readonly_mode": "real_readonly_mode",
    "readonly": "real_readonly_mode",
    "real_write": "real_write_mode",
    "real_write_mode": "real_write_mode",
}


def normalize_mode(value: str | None = None) -> str:
    requested = (value or os.getenv("KYLIN_SENTINEL_MODE", "demo_mode")).strip().lower()
    mode = MODE_ALIASES.get(requested, "demo_mode")
    if mode == "real_write_mode" and not _truthy(os.getenv("KYLIN_SENTINEL_ENABLE_REAL_WRITE")):
        return "real_readonly_mode"
    return mode


def requested_mode() -> str:
    requested = os.getenv("KYLIN_SENTINEL_MODE", "demo_mode").strip().lower()
    return MODE_ALIASES.get(requested, "demo_mode")


def is_demo_mode() -> bool:
    return normalize_mode() == "demo_mode"


def is_real_readonly_mode() -> bool:
    return normalize_mode() == "real_readonly_mode"


def get_host_info() -> dict[str, Any]:
    mode = normalize_mode()
    requested = requested_mode()
    os_release = read_os_release()
    is_linux = platform.system() == "Linux"
    is_kylin = is_linux and any(
        "kylin" in str(os_release.get(key, "")).lower()
        for key in ("ID", "ID_LIKE", "NAME", "PRETTY_NAME")
    )
    real_write_enabled = _truthy(os.getenv("KYLIN_SENTINEL_ENABLE_REAL_WRITE"))
    return {
        "hostname": platform.node() or "unknown-host",
        "platform": platform.platform(),
        "system": platform.system(),
        "release": platform.release(),
        "python": platform.python_version(),
        "mode": mode,
        "requested_mode": requested,
        "real_write_enabled": real_write_enabled,
        "is_linux": is_linux,
        "is_kylin": is_kylin,
        "os_release": os_release,
        "target_os": _target_os_label(mode, is_linux, is_kylin, requested, real_write_enabled),
        "execution_contract": {
            "demo_mode": "uses bundled Kylin-compatible sample logs for deterministic demos",
            "real_readonly_mode": "runs only hardcoded read-only Linux/Kylin collectors; unavailable or permission-denied sources are recorded",
            "real_write_mode": "disabled by default; this build exposes no real write executor",
        },
    }


def load_sample_json(name: str) -> Any:
    path = SAMPLE_DIR / name
    return json.loads(path.read_text(encoding="utf-8"))


def load_sample_text(name: str) -> str:
    return (SAMPLE_DIR / name).read_text(encoding="utf-8")


def read_os_release() -> dict[str, str]:
    path = Path("/etc/os-release")
    if platform.system() != "Linux" or not path.exists():
        return {}
    values: dict[str, str] = {}
    try:
        for raw_line in path.read_text(encoding="utf-8", errors="replace").splitlines():
            if "=" not in raw_line or raw_line.startswith("#"):
                continue
            key, value = raw_line.split("=", 1)
            values[key] = value.strip().strip('"')
    except PermissionError:
        values["read_error"] = "permission_denied"
    except OSError as exc:
        values["read_error"] = str(exc)
    return values


def collect_system_facts() -> dict[str, Any]:
    facts: dict[str, Any] = {
        "hostname": platform.node() or "unknown-host",
        "system": platform.system(),
        "platform": platform.platform(),
        "release": platform.release(),
        "machine": platform.machine(),
        "processor": platform.processor(),
        "python": platform.python_version(),
        "cpu_count": os.cpu_count(),
        "os_release": read_os_release(),
        "status": "ok",
    }
    if hasattr(os, "getloadavg"):
        try:
            facts["load_average"] = os.getloadavg()
        except OSError as exc:
            facts["load_average_error"] = str(exc)

    meminfo = Path("/proc/meminfo")
    if platform.system() == "Linux" and meminfo.exists():
        try:
            facts["memory"] = _parse_meminfo(meminfo.read_text(encoding="utf-8", errors="replace"))
        except PermissionError:
            facts["memory"] = {"status": "permission_denied", "path": str(meminfo)}
        except OSError as exc:
            facts["memory"] = {"status": "error", "path": str(meminfo), "error": str(exc)}
    else:
        facts["memory"] = {"status": "unsupported", "reason": "Linux /proc/meminfo is not available on this host"}
    return facts


def collect_processes(limit: int = 20) -> dict[str, Any]:
    boundary = collection_boundary("process")
    if platform.system() != "Linux":
        return _unsupported("processes", boundary)

    command = ["ps", "-eo", "pid,user,pcpu,pmem,comm,args", "--sort=-pcpu"]
    result = run_readonly_command(command)
    if result["status"] != "ok":
        return {"processes": [], "process_count": 0, "collection_status": result, "boundary": boundary}

    processes = []
    for raw_line in result.get("stdout", "").splitlines()[1 : limit + 1]:
        parts = raw_line.split(None, 5)
        if len(parts) < 6:
            continue
        pid, user, cpu, mem, command_name, args = parts
        suspicious_reason = ""
        if args.startswith(("/tmp", "/dev/shm")) or " /tmp/" in args or " /dev/shm/" in args:
            suspicious_reason = "Process command references temporary execution path"
        processes.append(
            {
                "pid": int(pid) if pid.isdigit() else pid,
                "user": user,
                "cpu_percent": _to_float(cpu),
                "memory_percent": _to_float(mem),
                "name": command_name,
                "command": args,
                "path": args.split()[0] if args else command_name,
                "suspicious_reason": suspicious_reason,
            }
        )
    return {"processes": processes, "process_count": len(processes), "collection_status": result, "boundary": boundary}


def collect_open_ports() -> dict[str, Any]:
    boundary = collection_boundary("open_ports")
    if platform.system() != "Linux":
        return _unsupported("open_ports", boundary)

    attempts = [
        ["ss", "-tulpen"],
        ["ss", "-tuln"],
        ["netstat", "-tuln"],
    ]
    result = _first_available_command(attempts)
    if result["status"] != "ok":
        return {"ports": [], "port_count": 0, "collection_status": result, "boundary": boundary}

    ports = _parse_socket_rows(result.get("stdout", ""), listening_only=True)
    return {"ports": ports, "port_count": len(ports), "collection_status": result, "boundary": boundary}


def collect_network_connections() -> dict[str, Any]:
    boundary = collection_boundary("network_connections")
    if platform.system() != "Linux":
        return _unsupported("network_connections", boundary)

    attempts = [
        ["ss", "-tunp"],
        ["ss", "-tun"],
        ["netstat", "-tun"],
    ]
    result = _first_available_command(attempts)
    if result["status"] != "ok":
        return {"connections": [], "connection_count": 0, "collection_status": result, "boundary": boundary}

    connections = _parse_socket_rows(result.get("stdout", ""), listening_only=False)
    return {"connections": connections, "connection_count": len(connections), "collection_status": result, "boundary": boundary}


def collect_service_status(service: str | None = None, limit: int = 30) -> dict[str, Any]:
    boundary = collection_boundary("service_status")
    if platform.system() != "Linux":
        return _unsupported("service_status", boundary)

    if service:
        result = _first_available_command(
            [
                ["systemctl", "is-active", service],
                ["systemctl", "status", service, "--no-pager"],
            ]
        )
        status_text = result.get("stdout", "").strip() or result.get("stderr", "").strip()
        return {
            "service": service,
            "services": [{"name": service, "status": status_text or result["status"]}],
            "service_count": 1 if status_text else 0,
            "collection_status": result,
            "boundary": boundary,
        }

    result = _first_available_command([["systemctl", "list-units", "--type=service", "--state=running", "--no-pager", "--no-legend"]])
    if result["status"] != "ok":
        return {"services": [], "service_count": 0, "collection_status": result, "boundary": boundary}

    services = []
    for raw_line in result.get("stdout", "").splitlines()[:limit]:
        parts = raw_line.split(None, 4)
        if not parts:
            continue
        services.append(
            {
                "name": parts[0],
                "load": parts[1] if len(parts) > 1 else "",
                "active": parts[2] if len(parts) > 2 else "",
                "sub": parts[3] if len(parts) > 3 else "",
                "description": parts[4] if len(parts) > 4 else "",
            }
        )
    return {"services": services, "service_count": len(services), "collection_status": result, "boundary": boundary}


def collect_disk_usage() -> dict[str, Any]:
    boundary = collection_boundary("disk")
    mountpoints = _mountpoints()
    disks = []
    errors = []
    for mountpoint in mountpoints:
        try:
            usage = shutil.disk_usage(mountpoint)
            disks.append(
                {
                    "mountpoint": mountpoint,
                    "total_bytes": usage.total,
                    "used_bytes": usage.used,
                    "free_bytes": usage.free,
                    "used_percent": round((usage.used / usage.total) * 100, 2) if usage.total else 0,
                }
            )
        except PermissionError:
            errors.append({"mountpoint": mountpoint, "status": "permission_denied"})
        except OSError as exc:
            errors.append({"mountpoint": mountpoint, "status": "error", "error": str(exc)})
    return {
        "disks": disks,
        "disk_count": len(disks),
        "collection_status": {"status": "ok" if disks else "error", "errors": errors},
        "boundary": boundary,
    }


def collect_auth_log_lines(line_count: int = 100) -> dict[str, Any]:
    return _collect_log_lines(
        "auth_logs",
        [
            Path("/var/log/auth.log"),
            Path("/var/log/secure"),
            Path("/var/log/audit/audit.log"),
        ],
        line_count,
    )


def collect_system_log_lines(line_count: int = 100) -> dict[str, Any]:
    return _collect_log_lines(
        "system_logs",
        [
            Path("/var/log/messages"),
            Path("/var/log/syslog"),
            Path("/var/log/kern.log"),
        ],
        line_count,
    )


def collect_ssh_config_text(path: str = "/etc/ssh/sshd_config") -> dict[str, Any]:
    boundary = collection_boundary("ssh_config")
    target = Path(path)
    if platform.system() != "Linux":
        return {"target_file": path, "content": "", "collection_status": _unsupported_status("ssh_config", boundary), "boundary": boundary}
    if not target.exists():
        return {"target_file": path, "content": "", "collection_status": {"status": "unavailable", "reason": "file_not_found"}, "boundary": boundary}
    try:
        return {
            "target_file": path,
            "content": target.read_text(encoding="utf-8", errors="replace"),
            "collection_status": {"status": "ok", "path": path},
            "boundary": boundary,
        }
    except PermissionError:
        return {"target_file": path, "content": "", "collection_status": {"status": "permission_denied", "path": path}, "boundary": boundary}
    except OSError as exc:
        return {"target_file": path, "content": "", "collection_status": {"status": "error", "path": path, "error": str(exc)}, "boundary": boundary}


def collect_sudoers() -> dict[str, Any]:
    boundary = collection_boundary("sudoers")
    if platform.system() != "Linux":
        return _unsupported("sudoers", boundary)
    paths = [Path("/etc/sudoers")]
    sudoers_d = Path("/etc/sudoers.d")
    if sudoers_d.exists():
        try:
            paths.extend(path for path in sudoers_d.iterdir() if path.is_file())
        except PermissionError:
            pass
    contents, sources = _read_text_sources(paths)
    findings = []
    for source in sources:
        if source.get("status") == "permission_denied":
            findings.append({"risk_level": "low", "title": "sudoers 读取权限不足", "detail": source["path"]})
    if "NOPASSWD:ALL" in contents.replace(" ", ""):
        findings.append({"risk_level": "high", "title": "sudoers NOPASSWD:ALL", "detail": "Detected broad passwordless sudo marker."})
    return {"findings": findings, "sources": sources, "collection_status": {"status": "ok" if sources else "unavailable"}, "boundary": boundary}


def collect_crontab() -> dict[str, Any]:
    boundary = collection_boundary("crontab")
    if platform.system() != "Linux":
        return _unsupported("crontab", boundary)
    paths = [Path("/etc/crontab")]
    cron_d = Path("/etc/cron.d")
    if cron_d.exists():
        try:
            paths.extend(path for path in cron_d.iterdir() if path.is_file())
        except PermissionError:
            pass
    contents, sources = _read_text_sources(paths)
    entries = []
    for raw_line in contents.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" in line:
            continue
        entries.append({"line": line})
    return {"entries": entries, "findings": [], "sources": sources, "collection_status": {"status": "ok" if sources else "unavailable"}, "boundary": boundary}


def run_readonly_command(args: list[str], timeout: int = 5) -> dict[str, Any]:
    if platform.system() != "Linux":
        return _unsupported_status("readonly_command", collection_boundary("readonly_command"))
    if not args:
        return {"status": "error", "reason": "empty_command"}
    executable = shutil.which(args[0])
    if not executable:
        return {"status": "unavailable", "command": " ".join(args), "reason": f"{args[0]} not found"}
    try:
        completed = subprocess.run(
            [executable, *args[1:]],
            cwd="/",
            env={"PATH": os.getenv("PATH", ""), "LANG": "C", "LC_ALL": "C"},
            text=True,
            capture_output=True,
            timeout=timeout,
            check=False,
        )
    except subprocess.TimeoutExpired:
        return {"status": "timeout", "command": " ".join(args), "timeout": timeout}
    except OSError as exc:
        return {"status": "error", "command": " ".join(args), "error": str(exc)}
    return {
        "status": "ok" if completed.returncode == 0 else "error",
        "command": " ".join(args),
        "returncode": completed.returncode,
        "stdout": completed.stdout[-12000:],
        "stderr": completed.stderr[-4000:],
        "readonly_contract": "shell=False; hardcoded Linux/Kylin observation command; no write flags",
    }


def collection_boundary(collector: str) -> dict[str, Any]:
    return {
        "collector": collector,
        "host_system": platform.system(),
        "kylin_verified": get_host_info().get("is_kylin", False) if collector != "host_info" else False,
        "real_readonly_contract": "No shell strings, no mutation commands, no package/service/file writes; unavailable data is recorded.",
    }


def _target_os_label(mode: str, is_linux: bool, is_kylin: bool, requested: str, real_write_enabled: bool) -> str:
    if mode == "demo_mode":
        return "demo_mode: Kylin-compatible sample data; no live host collection"
    if requested == "real_write_mode" and not real_write_enabled:
        return "real_write_mode requested but disabled; effective mode downgraded to real_readonly_mode"
    if mode == "real_write_mode":
        return "real_write_mode: explicitly enabled, but this release still exposes only dry-run/write-gated tools"
    if is_kylin:
        return "real_readonly_mode: live Kylin/Linux host, read-only collectors only"
    if is_linux:
        return "real_readonly_mode: live Linux host, not verified as Kylin; Kylin-specific behavior must be validated on target OS"
    return f"real_readonly_mode: {platform.system()} host; Linux/Kylin collectors are unavailable and limitations are recorded"


def _truthy(value: str | None) -> bool:
    return (value or "").strip().lower() in {"1", "true", "yes", "on", "enabled"}


def _parse_meminfo(text: str) -> dict[str, int]:
    result: dict[str, int] = {}
    for raw_line in text.splitlines():
        if ":" not in raw_line:
            continue
        key, value = raw_line.split(":", 1)
        tokens = value.strip().split()
        if not tokens:
            continue
        try:
            result[key] = int(tokens[0]) * 1024
        except ValueError:
            continue
    return result


def _first_available_command(attempts: list[list[str]]) -> dict[str, Any]:
    results = []
    for command in attempts:
        result = run_readonly_command(command)
        results.append(result)
        if result["status"] == "ok":
            return result
    return {"status": "unavailable", "attempts": results, "reason": "no read-only command succeeded"}


def _parse_socket_rows(output: str, *, listening_only: bool) -> list[dict[str, Any]]:
    rows = []
    for raw_line in output.splitlines():
        line = raw_line.strip()
        if not line or line.lower().startswith(("netid", "proto", "active internet")):
            continue
        parts = line.split()
        if listening_only and not any(token.lower().startswith(("listen", "tcp", "udp")) for token in parts[:2]):
            continue
        local = _pick_socket_address(parts, preferred_index=4)
        remote = _pick_socket_address(parts, preferred_index=5)
        bind, port = _split_host_port(local)
        process = " ".join(part for part in parts if part.startswith("users:") or part.startswith("pid="))
        if not local:
            continue
        rows.append(
            {
                "protocol": parts[0] if parts else "",
                "state": parts[1] if len(parts) > 1 else "",
                "local_address": local,
                "remote_address": remote,
                "bind": bind,
                "port": port,
                "service": process,
                "raw": line,
            }
        )
    return rows


def _pick_socket_address(parts: list[str], preferred_index: int) -> str:
    if len(parts) > preferred_index and ":" in parts[preferred_index]:
        return parts[preferred_index]
    for part in parts:
        if ":" in part and not part.startswith(("users:", "uid:", "ino:", "sk:")):
            return part
    return ""


def _split_host_port(value: str) -> tuple[str, int | str]:
    if not value:
        return "", ""
    cleaned = value.strip("[]")
    if ":" not in cleaned:
        return cleaned, ""
    host, port_text = cleaned.rsplit(":", 1)
    if host in {"*", ""}:
        host = "0.0.0.0"
    if port_text == "*":
        return host, port_text
    try:
        return host, int(port_text)
    except ValueError:
        return host, port_text


def _mountpoints() -> list[str]:
    if platform.system() != "Linux":
        anchor = Path.cwd().anchor or str(Path.cwd())
        return [anchor]
    proc_mounts = Path("/proc/mounts")
    mountpoints: list[str] = []
    skipped_types = {"proc", "sysfs", "devtmpfs", "devpts", "tmpfs", "securityfs", "cgroup", "cgroup2", "pstore", "debugfs", "tracefs", "overlay"}
    if proc_mounts.exists():
        try:
            for raw_line in proc_mounts.read_text(encoding="utf-8", errors="replace").splitlines():
                parts = raw_line.split()
                if len(parts) < 3 or parts[2] in skipped_types:
                    continue
                mountpoints.append(parts[1].replace("\\040", " "))
        except OSError:
            pass
    return list(dict.fromkeys(mountpoints or ["/"]))


def _collect_log_lines(kind: str, paths: list[Path], line_count: int) -> dict[str, Any]:
    boundary = collection_boundary(kind)
    if platform.system() != "Linux":
        return {"lines": [], "line_count": 0, "sources": [], "collection_status": _unsupported_status(kind, boundary), "boundary": boundary}
    lines: collections.deque[str] = collections.deque(maxlen=line_count)
    sources = []
    for path in paths:
        if not path.exists():
            sources.append({"path": str(path), "status": "unavailable"})
            continue
        try:
            with path.open("r", encoding="utf-8", errors="replace") as handle:
                for line in handle:
                    lines.append(line.rstrip("\n"))
            sources.append({"path": str(path), "status": "ok"})
        except PermissionError:
            sources.append({"path": str(path), "status": "permission_denied"})
        except OSError as exc:
            sources.append({"path": str(path), "status": "error", "error": str(exc)})
    status = "ok" if any(source["status"] == "ok" for source in sources) else "permission_denied_or_unavailable"
    return {"lines": list(lines), "line_count": len(lines), "sources": sources, "collection_status": {"status": status}, "boundary": boundary}


def _read_text_sources(paths: list[Path]) -> tuple[str, list[dict[str, str]]]:
    contents = []
    sources = []
    for path in paths:
        if not path.exists():
            sources.append({"path": str(path), "status": "unavailable"})
            continue
        try:
            contents.append(path.read_text(encoding="utf-8", errors="replace"))
            sources.append({"path": str(path), "status": "ok"})
        except PermissionError:
            sources.append({"path": str(path), "status": "permission_denied"})
        except OSError as exc:
            sources.append({"path": str(path), "status": "error", "error": str(exc)})
    return "\n".join(contents), sources


def _unsupported(kind: str, boundary: dict[str, Any]) -> dict[str, Any]:
    payload: dict[str, Any] = {"collection_status": _unsupported_status(kind, boundary), "boundary": boundary}
    if kind == "processes":
        payload.update({"processes": [], "process_count": 0})
    elif kind == "open_ports":
        payload.update({"ports": [], "port_count": 0})
    elif kind == "network_connections":
        payload.update({"connections": [], "connection_count": 0})
    elif kind == "service_status":
        payload.update({"services": [], "service_count": 0})
    elif kind == "sudoers":
        payload.update({"findings": [], "sources": []})
    elif kind == "crontab":
        payload.update({"entries": [], "findings": [], "sources": []})
    else:
        payload.update({kind: []})
    return payload


def _unsupported_status(kind: str, boundary: dict[str, Any]) -> dict[str, Any]:
    return {
        "status": "unsupported",
        "collector": kind,
        "reason": "This host is not Linux/Kylin; live collector did not run.",
        "host_system": boundary.get("host_system"),
    }


def _to_float(value: str) -> float:
    try:
        return float(value)
    except ValueError:
        return 0.0
