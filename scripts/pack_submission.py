from __future__ import annotations

import json
import re
import sys
import zipfile
from datetime import datetime
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parents[1]
SUBMISSION_DIR = ROOT / "artifacts" / "submission"
ZIP_PATH = SUBMISSION_DIR / "kylin_sentinel_x_submission_champion.zip"

EXCLUDE_PARTS = {
    ".git",
    ".secrets",
    "__pycache__",
    ".pytest_cache",
    "node_modules",
    ".venv",
    ".venv311",
    ".tools",
    "test-results",
    "playwright-report",
}

SENSITIVE_NAME_RE = re.compile(r"(^|[._-])(token|secret)([._-]|$)", re.IGNORECASE)
SK_LIKE_RE = re.compile(r"sk-[A-Za-z0-9]{20,}")
DEEPSEEK_ASSIGNMENT_RE = re.compile(r"(?m)^[ \t]*(?:export[ \t]+)?DEEPSEEK_API_KEY[ \t]*=[ \t]*([^\r\n#]*)")
SAFE_PLACEHOLDERS = {"", '""', "''", "<your-key>", "<your_deepseek_key>", "placeholder", "changeme", "example"}

INCLUDE_TOP_LEVEL = [
    "README.md",
    "CHAMPION_SPEC.md",
    "FRONTEND_CHAMPION_SPEC.md",
    "FRONTEND_CHAMPION_REVIEW.md",
    "UI_REDESIGN_AUDIT.md",
    "UI_REDESIGN_SPEC.md",
    "PROJECT_BRIEF.md",
    "PROGRESS.md",
    "SUBMISSION_FINAL_CHECK.md",
    "docker-compose.yml",
    ".env.example",
    "conftest.py",
    "docs",
    "apps",
    "packages",
    "data",
    "scripts",
    "tests",
    "artifacts/evidence",
    "artifacts/reports",
]


def should_skip(path: Path) -> bool:
    relative = path.relative_to(ROOT)
    parts = set(relative.parts)
    if parts & EXCLUDE_PARTS:
        return True
    name = path.name.lower()
    if name == ".env" or (name.endswith(".env") and name != ".env.example") or path.suffix.lower() == ".key":
        return True
    if any(SENSITIVE_NAME_RE.search(part) for part in relative.parts):
        return True
    return path.parent == SUBMISSION_DIR and path.suffix == ".zip"


def leak_findings(path: Path) -> list[str]:
    try:
        text = path.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return [f"{path.relative_to(ROOT)}: unreadable"]

    findings: list[str] = []
    if SK_LIKE_RE.search(text):
        findings.append(f"{path.relative_to(ROOT)}: key-like sk- token")
    for match in DEEPSEEK_ASSIGNMENT_RE.finditer(text):
        value = match.group(1).strip().strip("'\"")
        if value.lower() not in SAFE_PLACEHOLDERS:
            findings.append(f"{path.relative_to(ROOT)}: non-empty DeepSeek key assignment")
    return findings


def main() -> int:
    SUBMISSION_DIR.mkdir(parents=True, exist_ok=True)
    manifest = {"generated_at": datetime.now().isoformat(), "files": []}
    candidates: list[Path] = []

    for item in INCLUDE_TOP_LEVEL:
        path = ROOT / item
        if not path.exists():
            continue
        if path.is_file():
            if not should_skip(path):
                candidates.append(path)
            continue
        for child in path.rglob("*"):
            if child.is_file() and not should_skip(child):
                candidates.append(child)

    findings = [finding for path in candidates for finding in leak_findings(path)]
    if findings:
        print(json.dumps({"status": "failed", "reason": "sensitive material scan failed", "findings": findings}, ensure_ascii=False, indent=2))
        return 1

    with zipfile.ZipFile(ZIP_PATH, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path in candidates:
            archive.write(path, path.relative_to(ROOT))
            manifest["files"].append(str(path.relative_to(ROOT)))
        archive.writestr("submission_manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2))

    print(json.dumps({"status": "packed", "zip_path": str(ZIP_PATH), "file_count": len(manifest["files"]), "sensitive_scan": "passed"}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
