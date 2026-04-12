"""
DriftDetectionAgent — compares manifest desired state vs actual state,
produces Violation[] with severity classifications
"""
from app.schemas.models import Manifest, CurrentState, Violation
from app.services.firebase import get_db


def _get_whitelisted_event_ids(user_id: str) -> set[str]:
    """Load event IDs the user has chosen to ignore (rejected proposed actions)."""
    try:
        db = get_db()
        doc = db.collection("whitelists").document(user_id).get()
        if doc.exists:
            return set(doc.to_dict().get("event_ids", []))
    except Exception:
        pass
    return set()


def detect(manifest: Manifest, state: CurrentState) -> list[Violation]:
    whitelist = _get_whitelisted_event_ids(state.user_id)
    violations: list[Violation] = []

    # 1. Sleep check
    desired_sleep = manifest.life.sleep.minimum_hours
    actual_sleep = state.avg_sleep_hours
    if actual_sleep < desired_sleep:
        deficit = round(desired_sleep - actual_sleep, 1)
        violations.append(Violation(
            constraint="sleep.minimum_hours",
            desired=f"≥ {desired_sleep}h",
            actual=f"{actual_sleep}h",
            severity="P2" if deficit < 1.5 else "P1",
            description=f"Average sleep {actual_sleep}h is {deficit}h below the {desired_sleep}h target",
        ))

    # 2. Early meetings check
    no_before = manifest.life.schedule.no_meetings_before
    for ev in state.early_meetings:
        if ev.id in whitelist:
            continue
        violations.append(Violation(
            constraint="schedule.no_meetings_before",
            desired=f"after {no_before}",
            actual=f"{ev.start_time} — {ev.title}",
            severity="P1",
            description=f'"{ev.title}" at {ev.start_time} violates no_meetings_before:{no_before}',
        ))

    # 3. Gym sessions check
    desired_gym = manifest.life.fitness.gym_sessions_per_week
    actual_gym = state.gym_sessions_this_week
    if actual_gym < desired_gym:
        violations.append(Violation(
            constraint="fitness.gym_sessions_per_week",
            desired=f"{desired_gym}× / week",
            actual=f"{actual_gym}× this week",
            severity="P2",
            description=f"Only {actual_gym} gym sessions this week, target is {desired_gym}",
        ))

    # 4. Deep work check
    desired_dw = manifest.life.schedule.deep_work_hours
    actual_dw = state.deep_work_blocks_today
    if actual_dw < desired_dw:
        violations.append(Violation(
            constraint="schedule.deep_work_hours",
            desired=f"{desired_dw}h / day",
            actual=f"{actual_dw}h blocked",
            severity="P3",
            description=f"No deep work blocks scheduled (target: {desired_dw}h/day)",
        ))

    # 5. Max meetings per day check
    desired_max = manifest.life.schedule.max_meetings_per_day
    actual_max = state.max_meetings_today
    if actual_max > desired_max:
        violations.append(Violation(
            constraint="schedule.max_meetings_per_day",
            desired=f"≤ {desired_max} / day",
            actual=f"{actual_max} on one day",
            severity="P2",
            description=f"{actual_max} meetings on a single day exceeds the {desired_max} limit",
        ))

    return violations
