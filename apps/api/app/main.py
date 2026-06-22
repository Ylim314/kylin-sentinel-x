from __future__ import annotations

import sys
import uuid
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

ROOT_DIR = Path(__file__).resolve().parents[3]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app.routers.model import router as model_router
from app.services.model_service import ModelPlannerService
from packages.agent_planner import TrustedAgentPlanner
from packages.audit_chain import AuditEvent, AuditStore
from packages.mcp_tools import ToolExecutor, build_default_registry
from packages.os_collectors import get_host_info
from packages.policy_engine import PolicyCheckRequest, PolicyResult, SecurityPolicyEngine
from packages.report_generator import ReportGenerator


class AgentRunRequest(BaseModel):
    instruction: str
    user_id: str = "demo-operator"
    approved: bool = False
    mode: str = "demo_mode"
    planner_provider: Literal["auto", "rule_based", "deepseek"] = "auto"


class ReportRequest(BaseModel):
    trace_id: str | None = None


class AgentNode(BaseModel):
    id: str
    label: str
    status: str
    risk_level: str = "low"
    tool_name: str | None = None


class AgentRunResponse(BaseModel):
    trace_id: str
    task_type: str
    planner: str
    planner_provider: str = "rule_based"
    fallback_used: bool = False
    fallback_reason: str | None = None
    blocked: bool = False
    approval_required: bool = False
    policy_result: dict[str, Any]
    graph: list[AgentNode]
    results: list[dict[str, Any]]
    events: list[AuditEvent]


app = FastAPI(
    title="KylinSentinel X API",
    description="Trusted AI Ops Agent for Kylin-compatible operating systems.",
    version="1.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?",
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

registry = build_default_registry()
executor = ToolExecutor(registry)
policy_engine = SecurityPolicyEngine()
planner = TrustedAgentPlanner()
audit_store = AuditStore()
report_generator = ReportGenerator()
model_service = ModelPlannerService(fallback_planner=planner, registry=registry, policy_engine=policy_engine)
app.state.model_service = model_service
app.include_router(model_router)


@app.get("/health")
def health() -> dict[str, Any]:
    host_info = get_host_info()
    return {
        "status": "ok",
        "service": "kylin-sentinel-x",
        "mode": host_info["mode"],
        "requested_mode": host_info["requested_mode"],
        "real_write_enabled": host_info["real_write_enabled"],
        "target_os": host_info["target_os"],
    }


@app.get("/api/system/overview")
def system_overview() -> dict[str, Any]:
    return executor.execute("get_system_overview", {"mode": get_host_info()["mode"]}).result


@app.get("/api/tools")
def list_tools() -> dict[str, Any]:
    return {"tools": [tool.model_dump() for tool in registry.list_definitions()], "count": len(registry.list_definitions())}


@app.post("/api/policy/check")
def policy_check(request: PolicyCheckRequest) -> dict[str, Any]:
    return policy_engine.check(request).model_dump()


@app.post("/api/agent/run", response_model=AgentRunResponse)
def agent_run(request: AgentRunRequest) -> AgentRunResponse:
    trace_id = str(uuid.uuid4())
    host_info = get_host_info()
    plan = _resolve_plan(request)
    initial_policy = PolicyResult(**plan["policy_result"])
    graph = _initial_graph(plan["graph_nodes"])
    events: list[AuditEvent] = []
    results: list[dict[str, Any]] = []

    parent = audit_store.record_event(
        trace_id=trace_id,
        user_instruction=request.instruction,
        task_type=plan["task_type"],
        agent_step="Intent Recognition",
        risk_level=initial_policy.risk_level,
        execution_mode="read_only",
        result_summary=f"识别任务类型：{plan['task_type']}；Planner={plan['planner']}。",
        policy_result=initial_policy.model_dump(),
        host_info=host_info,
        evidence={
            "user_id": request.user_id,
            "mode": request.mode,
            "planner_provider": plan["planner_provider"],
            "fallback_used": plan["fallback_used"],
            "fallback_reason": plan["fallback_reason"],
        },
    )
    events.append(parent)
    _mark_graph(graph, "Intent Recognition", "done", initial_policy.risk_level)

    if not initial_policy.allow:
        blocked = audit_store.record_event(
            trace_id=trace_id,
            user_instruction=request.instruction,
            task_type=plan["task_type"],
            agent_step="Policy Check",
            risk_level=initial_policy.risk_level,
            execution_mode="blocked",
            result_summary="用户指令命中高危策略，已拒绝执行。",
            policy_result=initial_policy.model_dump(),
            host_info=host_info,
            parent_event_id=parent.event_id,
            evidence={"blocked_instruction": request.instruction},
        )
        events.append(blocked)
        _mark_graph(graph, "Policy Check", "blocked", initial_policy.risk_level)
        return AgentRunResponse(
            trace_id=trace_id,
            task_type=plan["task_type"],
            planner=plan["planner"],
            planner_provider=plan["planner_provider"],
            fallback_used=plan["fallback_used"],
            fallback_reason=plan["fallback_reason"],
            blocked=True,
            policy_result=initial_policy.model_dump(),
            graph=graph,
            results=[],
            events=events,
        )

    _mark_graph(graph, "Tool Selection", "done", "low")
    _mark_graph(graph, "Plan Generation", "done", "low")

    for step in plan["steps"]:
        if not step.tool_name:
            event = audit_store.record_event(
                trace_id=trace_id,
                user_instruction=request.instruction,
                task_type=plan["task_type"],
                agent_step=step.agent_step,
                risk_level=step.risk_level,
                execution_mode="read_only",
                result_summary=step.rationale,
                policy_result=initial_policy.model_dump(),
                host_info=host_info,
                parent_event_id=events[-1].event_id if events else parent.event_id,
                evidence={"planner_step": step.model_dump()},
            )
            events.append(event)
            _mark_graph(graph, step.agent_step, "done", step.risk_level)
            continue

        definition = registry.get(step.tool_name).definition
        tool_policy = policy_engine.check(
            {
                "instruction": request.instruction,
                "tool_name": step.tool_name,
                "tool_input": step.tool_input,
                "execution_mode": definition.execution_mode,
            }
        )
        policy_event = audit_store.record_event(
            trace_id=trace_id,
            user_instruction=request.instruction,
            task_type=plan["task_type"],
            agent_step="Policy Check",
            risk_level=tool_policy.risk_level,
            tool_name=step.tool_name,
            tool_input=step.tool_input,
            policy_result=tool_policy.model_dump(),
            execution_mode=definition.execution_mode,
            result_summary=f"工具 {step.tool_name} 策略检查：{tool_policy.reason}",
            host_info=host_info,
            parent_event_id=events[-1].event_id if events else parent.event_id,
            evidence={"tool_definition": definition.model_dump()},
        )
        events.append(policy_event)
        _mark_graph(graph, "Policy Check", "done" if tool_policy.allow else "blocked", tool_policy.risk_level)

        if not tool_policy.allow:
            return AgentRunResponse(
                trace_id=trace_id,
                task_type=plan["task_type"],
                planner=plan["planner"],
                planner_provider=plan["planner_provider"],
                fallback_used=plan["fallback_used"],
                fallback_reason=plan["fallback_reason"],
                blocked=True,
                policy_result=tool_policy.model_dump(),
                graph=graph,
                results=results,
                events=events,
            )

        needs_approval = definition.requires_confirmation and not request.approved
        if needs_approval:
            approval_event = audit_store.record_event(
                trace_id=trace_id,
                user_instruction=request.instruction,
                task_type=plan["task_type"],
                agent_step="Approval Gate",
                risk_level=definition.risk_level,
                tool_name=step.tool_name,
                tool_input=step.tool_input,
                policy_result=tool_policy.model_dump(),
                execution_mode="approval_required",
                result_summary=f"工具 {step.tool_name} 需要人工确认，未执行。",
                host_info=host_info,
                parent_event_id=policy_event.event_id,
                evidence={"requires_confirmation": True},
            )
            events.append(approval_event)
            _mark_graph(graph, "Approval Gate", "waiting", definition.risk_level, step.tool_name)
            return AgentRunResponse(
                trace_id=trace_id,
                task_type=plan["task_type"],
                planner=plan["planner"],
                planner_provider=plan["planner_provider"],
                fallback_used=plan["fallback_used"],
                fallback_reason=plan["fallback_reason"],
                approval_required=True,
                policy_result=tool_policy.model_dump(),
                graph=graph,
                results=results,
                events=events,
            )

        _mark_graph(graph, "Approval Gate", "done", definition.risk_level, step.tool_name)
        execution = executor.execute(step.tool_name, step.tool_input)
        result_summary = _summarize_result(step.tool_name, execution.result, execution.ok)
        execution_event = audit_store.record_event(
            trace_id=trace_id,
            user_instruction=request.instruction,
            task_type=plan["task_type"],
            agent_step=step.agent_step if step.agent_step in {"OS Observation", "Tool Execution", "Rollback Plan"} else "Tool Execution",
            risk_level=definition.risk_level,
            tool_name=step.tool_name,
            tool_input=step.tool_input,
            policy_result=tool_policy.model_dump(),
            execution_mode=definition.execution_mode,
            result_summary=result_summary,
            host_info=host_info,
            parent_event_id=policy_event.event_id,
            evidence={"tool_result": execution.result, "elapsed_ms": execution.elapsed_ms, "ok": execution.ok},
        )
        events.append(execution_event)
        results.append({"tool_name": step.tool_name, "ok": execution.ok, "result": execution.result, "elapsed_ms": execution.elapsed_ms})
        _mark_graph(graph, execution_event.agent_step, "done", definition.risk_level, step.tool_name)

    report_event = audit_store.record_event(
        trace_id=trace_id,
        user_instruction=request.instruction,
        task_type=plan["task_type"],
        agent_step="Audit Report",
        risk_level="low",
        execution_mode="report",
        result_summary="审计 trace 已保存，可通过报告中心生成 HTML/JSONL 报告。",
        policy_result=initial_policy.model_dump(),
        host_info=host_info,
        parent_event_id=events[-1].event_id if events else parent.event_id,
        evidence={"trace_id": trace_id},
    )
    events.append(report_event)
    _mark_graph(graph, "Audit Report", "done", "low")
    if any(event.agent_step == "Rollback Plan" for event in events):
        _mark_graph(graph, "Rollback Plan", "done", "medium")
    if any(event.agent_step == "Tool Execution" for event in events):
        _mark_graph(graph, "Result Verification", "done", "low")

    return AgentRunResponse(
        trace_id=trace_id,
        task_type=plan["task_type"],
        planner=plan["planner"],
        planner_provider=plan["planner_provider"],
        fallback_used=plan["fallback_used"],
        fallback_reason=plan["fallback_reason"],
        policy_result=initial_policy.model_dump(),
        graph=graph,
        results=results,
        events=events,
    )


@app.get("/api/audit/events")
def audit_events(
    risk_level: str | None = Query(default=None),
    tool_name: str | None = Query(default=None),
    limit: int = Query(default=200, ge=1, le=1000),
) -> dict[str, Any]:
    events = audit_store.list_events(risk_level=risk_level, tool_name=tool_name, limit=limit)
    return {"events": [event.model_dump() for event in events], "count": len(events)}


@app.get("/api/audit/trace/{trace_id}")
def audit_trace(trace_id: str) -> dict[str, Any]:
    events = audit_store.get_trace(trace_id)
    return {"trace_id": trace_id, "events": [event.model_dump() for event in events], "count": len(events)}


@app.post("/api/report/generate")
def report_generate(request: ReportRequest) -> dict[str, Any]:
    events = audit_store.get_trace(request.trace_id) if request.trace_id else list(reversed(audit_store.list_events(limit=1000)))
    return report_generator.generate(events, request.trace_id)


@app.post("/api/demo/reset")
def demo_reset() -> dict[str, Any]:
    host_info = get_host_info()
    if host_info["mode"] != "demo_mode":
        raise HTTPException(status_code=403, detail="Audit reset is only allowed in demo_mode; real_readonly_mode preserves evidence.")
    audit_store.clear()
    return {"status": "reset", "mode": host_info["mode"], "message": "Audit events cleared; host OS state and sample logs remain unchanged."}


def _resolve_plan(request: AgentRunRequest) -> dict[str, Any]:
    if request.planner_provider == "rule_based":
        local_plan = planner.plan(request.instruction)
        initial_policy = policy_engine.check({"instruction": request.instruction, "execution_mode": "read_only"})
        return {
            **local_plan,
            "planner_provider": "rule_based",
            "fallback_used": False,
            "fallback_reason": None,
            "policy_result": initial_policy.model_dump(),
        }

    model_plan = model_service.plan(request.instruction)
    return {
        "task_type": model_plan.task_type,
        "steps": model_plan.steps,
        "graph_nodes": model_plan.graph_nodes,
        "planner": model_plan.planner,
        "planner_provider": request.planner_provider,
        "fallback_used": model_plan.fallback_used,
        "fallback_reason": model_plan.fallback_reason,
        "policy_result": model_plan.policy_result,
    }


def _initial_graph(names: list[str]) -> list[AgentNode]:
    return [AgentNode(id=name.lower().replace(" ", "_"), label=name, status="pending") for name in names]


def _mark_graph(graph: list[AgentNode], label: str, status: str, risk_level: str, tool_name: str | None = None) -> None:
    for node in graph:
        if node.label == label:
            node.status = status
            node.risk_level = risk_level
            node.tool_name = tool_name or node.tool_name
            return


def _summarize_result(tool_name: str, result: dict[str, Any], ok: bool) -> str:
    if not ok:
        return f"{tool_name} 执行失败。"
    if "findings" in result:
        return f"{tool_name} 完成，发现 {len(result.get('findings', []))} 条风险。"
    if "proposed_diff" in result:
        return f"{tool_name} 完成，已生成 dry-run diff 和回滚计划。"
    if "rollback_plan" in result:
        return f"{tool_name} 完成，已生成回滚 dry-run 计划。"
    return f"{tool_name} 完成。"
