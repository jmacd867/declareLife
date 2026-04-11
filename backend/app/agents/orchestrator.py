"""
OrchestratorAgent — coordinates the full plan/apply cycle and writes to Firestore
"""
import asyncio
from typing import AsyncGenerator
import json
from app.schemas.models import Manifest, Plan, AuditEntry
from app.agents import monitoring, drift, remediation
from app.services.firebase import get_db
import yaml


async def run_cycle(user_id: str, manifest_yaml: str | None = None) -> AsyncGenerator[str, None]:
    """
    Full plan cycle: monitor → detect → plan → store in Firestore.
    Yields SSE-formatted events for the frontend stream.
    Apply is triggered separately when user approves.
    """
    db = get_db()

    # Load manifest (from Firestore or use defaults)
    if manifest_yaml:
        manifest_dict = yaml.safe_load(manifest_yaml)
        manifest = Manifest(**manifest_dict)
    else:
        doc = db.collection("manifests").document(user_id).get()
        if doc.exists:
            manifest = Manifest(**doc.to_dict())
        else:
            manifest = Manifest()

    # 1. MONITOR
    yield _sse("tool_call", {"agent": "monitoring", "action": "collect_state", "status": "running"})
    state = await monitoring.collect(user_id, manifest=manifest)

    entry = AuditEntry(
        user_id=user_id,
        agent="monitoring",
        action="collect_state",
        description=f"Collected state: {state.avg_sleep_hours}h sleep, {state.gym_sessions_this_week} gym sessions, {len(state.early_meetings)} early meetings",
        reasoning="Gathered all data from calendar, health, and productivity APIs",
        confidence=1.0,
        status="executed",
        tool_called="get_current_state",
        tool_result={"events": len(state.calendar_events), "sleep_avg": state.avg_sleep_hours},
    )
    db.collection("audit_trail").document(entry.id).set(_audit_to_dict(entry, user_id))
    yield _sse("tool_call", {"agent": "monitoring", "action": "collect_state", "status": "done"})

    # 2. DETECT
    yield _sse("tool_call", {"agent": "drift", "action": "detect_violations", "status": "running"})
    violations = drift.detect(manifest, state)

    for v in violations:
        ventry = AuditEntry(
            user_id=user_id,
            agent="drift",
            action="detected_violation",
            description=v.description,
            reasoning=f"Desired: {v.desired} | Actual: {v.actual}",
            confidence=0.99,
            status="executed",
            tool_called="classify_violation",
            tool_result={"severity": v.severity, "constraint": v.constraint},
        )
        db.collection("audit_trail").document(ventry.id).set(_audit_to_dict(ventry, user_id))
        yield _sse("violation_detected", {"severity": v.severity, "description": v.description})

    yield _sse("tool_call", {"agent": "drift", "action": "detect_violations", "status": "done", "count": len(violations)})

    # 3. PLAN
    yield _sse("tool_call", {"agent": "remediation", "action": "generate_plan", "status": "running"})
    plan = await remediation.plan(violations, user_id)

    # Store plan in Firestore for frontend to pick up via onSnapshot
    db.collection("plans").document(plan.id).set({
        "userId": user_id,
        "status": "pending_approval",
        "violations": [v.model_dump() for v in plan.violations],
        "proposed_actions": [a.model_dump() for a in plan.proposed_actions],
        "created_at": plan.created_at,
    })

    yield _sse("plan_ready", {"plan_id": plan.id, "action_count": len(plan.proposed_actions)})


async def apply_plan(plan_id: str, user_id: str) -> list[AuditEntry]:
    """Execute an approved plan."""
    db = get_db()
    doc = db.collection("plans").document(plan_id).get()
    if not doc.exists:
        return []

    data = doc.to_dict()
    from app.schemas.models import Plan as PlanModel, ProposedAction, Violation
    plan_obj = PlanModel(
        id=plan_id,
        user_id=user_id,
        status="approved",
        violations=[Violation(**v) for v in data.get("violations", [])],
        proposed_actions=[ProposedAction(**a) for a in data.get("proposed_actions", [])],
    )

    entries = await remediation.apply(plan_obj, user_id)

    # Mark plan as applied
    db.collection("plans").document(plan_id).update({"status": "applied"})

    return entries


def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


def _audit_to_dict(entry: AuditEntry, user_id: str) -> dict:
    return {
        "userId": user_id,
        "timestamp": entry.timestamp,
        "agent": entry.agent,
        "action": entry.action,
        "description": entry.description,
        "reasoning": entry.reasoning,
        "confidence": entry.confidence,
        "status": entry.status,
        "tool_called": entry.tool_called,
        "tool_params": entry.tool_params,
        "tool_result": entry.tool_result,
    }
