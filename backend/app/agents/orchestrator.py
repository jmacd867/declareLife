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
from app.services.fcm import send_push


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
            manifest = Manifest(**doc.to_dict().get("parsed", {}))
        else:
            manifest = Manifest()

    # 1. MONITOR
    yield _sse("tool_call", {"agent": "monitoring", "action": "collect_state", "status": "running"})
    try:
        state = await monitoring.collect(user_id, manifest=manifest)
    except Exception as e:
        yield _sse("error", {"message": f"Failed to collect state: {e}"})
        return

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
        # Push notification for critical violations only
        if v.severity == "P1":
            send_push(
                user_id,
                title="Critical SLO Violation",
                body=v.description,
                data={"severity": v.severity, "constraint": v.constraint},
            )

    yield _sse("tool_call", {"agent": "drift", "action": "detect_violations", "status": "done", "count": len(violations)})

    # Write current_state to Firestore so frontend ConstraintCards update
    constraint_cards = _build_constraint_cards(manifest, state, violations)
    db.collection("current_state").document(user_id).set({
        "userId": user_id,
        "constraints": constraint_cards,
        "updated_at": __import__("datetime").datetime.utcnow().isoformat(),
    })

    # 3. PLAN
    yield _sse("tool_call", {"agent": "remediation", "action": "generate_plan", "status": "running"})
    plan = await remediation.plan(violations, user_id)

    # Use a fixed document ID per user so each cycle REPLACES the previous plan
    # rather than accumulating unlimited plan documents in Firestore.
    plan_doc_id = f"{user_id}_current"
    db.collection("plans").document(plan_doc_id).set({
        "userId": user_id,
        "status": "pending_approval",
        "violations": [v.model_dump() for v in plan.violations],
        "proposed_actions": [a.model_dump() for a in plan.proposed_actions],
        "created_at": plan.created_at,
    })

    # Push notification: plan is ready for approval
    action_count = len(plan.proposed_actions)
    send_push(
        user_id,
        title="Plan Ready for Approval",
        body=f"{action_count} action{'s' if action_count != 1 else ''} proposed. Tap to review.",
        data={"plan_id": plan_doc_id, "action_count": str(action_count)},
    )

    yield _sse("plan_ready", {"plan_id": plan_doc_id, "action_count": len(plan.proposed_actions)})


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

    # Re-collect state and re-run drift so current_state in Firestore reflects the fix
    try:
        manifest_doc = db.collection("manifests").document(user_id).get()
        manifest_data = manifest_doc.to_dict() if manifest_doc.exists else {}
        manifest_yaml = manifest_data.get("yaml", "")
        manifest_obj = Manifest(**manifest_data.get("parsed", {})) if manifest_data.get("parsed") else None
        if manifest_obj:
            state = await monitoring.collect(user_id, manifest=manifest_obj)
            violations = drift.detect(manifest_obj, state)
            constraint_cards = _build_constraint_cards(manifest_obj, state, violations)
            db.collection("current_state").document(user_id).set({
                "userId": user_id,
                "constraints": constraint_cards,
                "updated_at": __import__("datetime").datetime.utcnow().isoformat(),
            })
    except Exception:
        pass  # non-critical — frontend optimistic update already shows green

    return entries


def _build_constraint_cards(manifest, state, violations) -> list[dict]:
    """Build ConstraintCard dicts from live state + violations for the frontend."""
    violated = {v.constraint for v in violations}

    def status(constraint_key: str) -> str:
        matching = [v for v in violations if v.constraint == constraint_key]
        if not matching:
            return "healthy"
        return "violation" if any(v.severity in ("P1", "P2") for v in matching) else "warning"

    cards = [
        {
            "key": "sleep",
            "label": "Sleep Duration",
            "desired": f"≥ {manifest.life.sleep.minimum_hours}h",
            "actual": f"{state.avg_sleep_hours}h",
            "status": status("sleep.minimum_hours"),
        },
        {
            "key": "meetings",
            "label": "No Early Meetings",
            "desired": f"after {manifest.life.schedule.no_meetings_before}",
            "actual": f"{len(state.early_meetings)} before {manifest.life.schedule.no_meetings_before}" if state.early_meetings else "none",
            "status": status("schedule.no_meetings_before"),
        },
        {
            "key": "gym",
            "label": "Gym Sessions",
            "desired": f"{manifest.life.fitness.gym_sessions_per_week}× / week",
            "actual": f"{state.gym_sessions_this_week}× this week",
            "status": status("fitness.gym_sessions_per_week"),
        },
        {
            "key": "deep_work",
            "label": "Deep Work Blocks",
            "desired": f"{manifest.life.schedule.deep_work_hours}h / day",
            "actual": f"{state.deep_work_blocks_today}h blocked",
            "status": status("schedule.deep_work_hours"),
        },
        {
            "key": "meetings_per_day",
            "label": "Max Meetings / Day",
            "desired": f"≤ {manifest.life.schedule.max_meetings_per_day}",
            "actual": f"{state.max_meetings_today} max day",
            "status": status("schedule.max_meetings_per_day"),
        },
    ]
    return cards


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
