from __future__ import annotations

import json
import hashlib
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field
from sqlalchemy import Text, create_engine, inspect, select, text
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker


ROOT_DIR = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = ROOT_DIR / "artifacts" / "kylin_sentinel.db"


class Base(DeclarativeBase):
    pass


class AuditEventORM(Base):
    __tablename__ = "audit_events"

    event_id: Mapped[str] = mapped_column(primary_key=True)
    timestamp: Mapped[str] = mapped_column(index=True)
    trace_id: Mapped[str] = mapped_column(index=True)
    user_instruction: Mapped[str] = mapped_column(Text)
    task_type: Mapped[str] = mapped_column(index=True)
    agent_step: Mapped[str] = mapped_column(index=True)
    risk_level: Mapped[str] = mapped_column(index=True)
    tool_name: Mapped[str | None] = mapped_column(index=True, nullable=True)
    tool_input: Mapped[str] = mapped_column(Text)
    policy_result: Mapped[str] = mapped_column(Text)
    execution_mode: Mapped[str] = mapped_column(index=True)
    result_summary: Mapped[str] = mapped_column(Text)
    host_info: Mapped[str] = mapped_column(Text)
    parent_event_id: Mapped[str | None] = mapped_column(nullable=True)
    evidence: Mapped[str] = mapped_column(Text)
    prev_hash: Mapped[str | None] = mapped_column(Text, nullable=True)
    event_hash: Mapped[str | None] = mapped_column(Text, nullable=True)
    chain_verified: Mapped[bool] = mapped_column(default=False)


class AuditEvent(BaseModel):
    event_id: str
    timestamp: str
    trace_id: str
    user_instruction: str
    task_type: str
    agent_step: str
    risk_level: str
    tool_name: str | None = None
    tool_input: dict[str, Any] = Field(default_factory=dict)
    policy_result: dict[str, Any] = Field(default_factory=dict)
    execution_mode: str
    result_summary: str
    host_info: dict[str, Any] = Field(default_factory=dict)
    parent_event_id: str | None = None
    evidence: dict[str, Any] = Field(default_factory=dict)
    prev_hash: str = "GENESIS"
    event_hash: str = ""
    chain_verified: bool = False


class AuditStore:
    def __init__(self, db_path: Path | str = DEFAULT_DB_PATH) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.engine = create_engine(f"sqlite:///{self.db_path}", future=True)
        Base.metadata.create_all(self.engine)
        self._ensure_schema()
        self.SessionLocal = sessionmaker(bind=self.engine, expire_on_commit=False, future=True)

    def record_event(
        self,
        *,
        trace_id: str,
        user_instruction: str,
        task_type: str,
        agent_step: str,
        risk_level: str,
        execution_mode: str,
        result_summary: str,
        host_info: dict[str, Any] | None = None,
        tool_name: str | None = None,
        tool_input: dict[str, Any] | None = None,
        policy_result: dict[str, Any] | None = None,
        parent_event_id: str | None = None,
        evidence: dict[str, Any] | None = None,
    ) -> AuditEvent:
        prev_hash = self._latest_trace_hash(trace_id)
        event = AuditEvent(
            event_id=str(uuid.uuid4()),
            timestamp=datetime.now(UTC).isoformat(),
            trace_id=trace_id,
            user_instruction=user_instruction,
            task_type=task_type,
            agent_step=agent_step,
            risk_level=risk_level,
            tool_name=tool_name,
            tool_input=tool_input or {},
            policy_result=policy_result or {},
            execution_mode=execution_mode,
            result_summary=result_summary,
            host_info=host_info or {},
            parent_event_id=parent_event_id,
            evidence=evidence or {},
            prev_hash=prev_hash,
            chain_verified=True,
        )
        event.event_hash = self.compute_event_hash(event)
        with self.SessionLocal() as session:
            session.add(self._to_orm(event))
            session.commit()
        return event

    def list_events(
        self,
        *,
        risk_level: str | None = None,
        tool_name: str | None = None,
        limit: int = 200,
    ) -> list[AuditEvent]:
        with self.SessionLocal() as session:
            statement = select(AuditEventORM).order_by(AuditEventORM.timestamp.desc()).limit(limit)
            if risk_level:
                statement = statement.where(AuditEventORM.risk_level == risk_level)
            if tool_name:
                statement = statement.where(AuditEventORM.tool_name == tool_name)
            return [self._from_orm(row) for row in session.scalars(statement).all()]

    def get_trace(self, trace_id: str) -> list[AuditEvent]:
        with self.SessionLocal() as session:
            statement = select(AuditEventORM).where(AuditEventORM.trace_id == trace_id).order_by(AuditEventORM.timestamp.asc())
            events = [self._from_orm(row) for row in session.scalars(statement).all()]
            self.attach_chain_verification(events)
            return events

    def export_jsonl(self, output_path: Path | str, trace_id: str | None = None) -> Path:
        output_path = Path(output_path)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        events = self.get_trace(trace_id) if trace_id else list(reversed(self.list_events(limit=10000)))
        with output_path.open("w", encoding="utf-8") as handle:
            for event in events:
                handle.write(json.dumps(event.model_dump(), ensure_ascii=False) + "\n")
        return output_path

    def clear(self) -> None:
        with self.SessionLocal() as session:
            session.query(AuditEventORM).delete()
            session.commit()

    def _ensure_schema(self) -> None:
        columns = {column["name"] for column in inspect(self.engine).get_columns("audit_events")}
        migrations = {
            "prev_hash": "ALTER TABLE audit_events ADD COLUMN prev_hash TEXT",
            "event_hash": "ALTER TABLE audit_events ADD COLUMN event_hash TEXT",
            "chain_verified": "ALTER TABLE audit_events ADD COLUMN chain_verified BOOLEAN DEFAULT 0",
        }
        with self.engine.begin() as connection:
            for column, statement in migrations.items():
                if column not in columns:
                    connection.execute(text(statement))

    def _latest_trace_hash(self, trace_id: str) -> str:
        with self.SessionLocal() as session:
            statement = (
                select(AuditEventORM)
                .where(AuditEventORM.trace_id == trace_id)
                .order_by(AuditEventORM.timestamp.desc())
                .limit(1)
            )
            row = session.scalars(statement).first()
            return row.event_hash if row and row.event_hash else "GENESIS"

    @staticmethod
    def compute_event_hash(event: AuditEvent) -> str:
        payload = event.model_dump(exclude={"event_hash", "chain_verified"})
        canonical = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        return hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    @classmethod
    def attach_chain_verification(cls, events: list[AuditEvent]) -> dict[str, Any]:
        chain_breaks: list[dict[str, Any]] = []
        previous_hash = "GENESIS"
        for index, event in enumerate(events):
            expected_hash = cls.compute_event_hash(event)
            reasons: list[str] = []
            if event.prev_hash != previous_hash:
                reasons.append("prev_hash_mismatch")
            if event.event_hash != expected_hash:
                reasons.append("event_hash_mismatch")
            if not event.event_hash:
                reasons.append("missing_event_hash")
            event.chain_verified = not reasons
            if reasons:
                chain_breaks.append(
                    {
                        "index": index,
                        "event_id": event.event_id,
                        "agent_step": event.agent_step,
                        "reasons": reasons,
                    }
                )
            previous_hash = event.event_hash or expected_hash
        return {"chain_verified": not chain_breaks, "chain_breaks": chain_breaks}

    @staticmethod
    def _to_orm(event: AuditEvent) -> AuditEventORM:
        return AuditEventORM(
            event_id=event.event_id,
            timestamp=event.timestamp,
            trace_id=event.trace_id,
            user_instruction=event.user_instruction,
            task_type=event.task_type,
            agent_step=event.agent_step,
            risk_level=event.risk_level,
            tool_name=event.tool_name,
            tool_input=json.dumps(event.tool_input, ensure_ascii=False),
            policy_result=json.dumps(event.policy_result, ensure_ascii=False),
            execution_mode=event.execution_mode,
            result_summary=event.result_summary,
            host_info=json.dumps(event.host_info, ensure_ascii=False),
            parent_event_id=event.parent_event_id,
            evidence=json.dumps(event.evidence, ensure_ascii=False),
            prev_hash=event.prev_hash,
            event_hash=event.event_hash,
            chain_verified=event.chain_verified,
        )

    @staticmethod
    def _from_orm(row: AuditEventORM) -> AuditEvent:
        return AuditEvent(
            event_id=row.event_id,
            timestamp=row.timestamp,
            trace_id=row.trace_id,
            user_instruction=row.user_instruction,
            task_type=row.task_type,
            agent_step=row.agent_step,
            risk_level=row.risk_level,
            tool_name=row.tool_name,
            tool_input=json.loads(row.tool_input or "{}"),
            policy_result=json.loads(row.policy_result or "{}"),
            execution_mode=row.execution_mode,
            result_summary=row.result_summary,
            host_info=json.loads(row.host_info or "{}"),
            parent_event_id=row.parent_event_id,
            evidence=json.loads(row.evidence or "{}"),
            prev_hash=row.prev_hash or "GENESIS",
            event_hash=row.event_hash or "",
            chain_verified=bool(row.chain_verified),
        )
