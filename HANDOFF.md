# HANDOFF.md — declare { life }
## This document is law. No API changes without team agreement.

---

## Shared User ID
All demo requests use `user_id = "demo_user"`.

---

## Firestore Collections

### `manifests/{user_id}`
```json
{
  "yaml": "string (raw YAML)",
  "parsed": { ...life config object... },
  "updated_at": "ISO timestamp"
}
```

### `plans/{plan_id}`
```json
{
  "userId": "demo_user",
  "status": "pending_approval | approved | applied | rejected",
  "violations": [ ...Violation[] ],
  "proposed_actions": [ ...ProposedAction[] ],
  "created_at": "ISO timestamp"
}
```

### `audit_trail/{entry_id}`
```json
{
  "userId": "demo_user",
  "timestamp": "ISO timestamp",
  "agent": "monitoring | drift | remediation | orchestrator",
  "action": "string",
  "description": "string (human readable)",
  "reasoning": "string (Gemini chain-of-thought)",
  "confidence": 0.0,
  "status": "pending | approved | executed | rejected",
  "tool_called": "string",
  "tool_params": {},
  "tool_result": {}
}
```

### `current_state/{user_id}`
```json
{
  "constraints": [
    { "key": "sleep", "label": "Sleep Duration", "desired": "≥ 7h", "actual": "5.8h", "status": "violation" },
    ...
  ]
}
```

### `incoming_invites/{invite_id}`
```json
{
  "userId": "demo_user",
  "title": "string",
  "start_time": "HH:MM",
  "organizer": "string",
  "received_at": "ISO timestamp",
  "status": "pending | declined | accepted",
  "decline_reason": "string (optional)"
}
```

---

## Backend API Endpoints (Jack builds these)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| POST | `/api/manifest` | Save manifest YAML |
| GET | `/api/manifest?user_id=` | Get saved manifest |
| GET | `/api/run-cycle?user_id=` | SSE stream: monitor → detect → plan |
| POST | `/api/apply-plan/{plan_id}` | Apply all actions in plan |
| POST | `/api/apply-plan/{plan_id}/action/{action_id}` | Approve/reject single action |
| POST | `/api/incoming-invite` | Trigger incoming invite (Aleks demo button) |
| GET | `/api/morning-briefing?user_id=` | Generate + return ElevenLabs voice briefing |
| POST | `/api/seed-reset` | Reset demo data (Aleks only) |

### SSE Event Types (from `/api/run-cycle`)
```
event: tool_call
data: {"agent": "monitoring", "action": "collect_state", "status": "running|done"}

event: violation_detected
data: {"severity": "P1", "description": "..."}

event: plan_ready
data: {"plan_id": "uuid", "action_count": 5}

event: error
data: {"message": "..."}
```

---

## Mock API Endpoints (Aleks builds these)

| Method | Path | Returns |
|--------|------|---------|
| GET | `/mock/calendar/events` | `{events: CalendarEvent[]}` |
| POST | `/mock/calendar/events` | `{event: CalendarEvent}` |
| PUT | `/mock/calendar/events/{id}` | `{event: CalendarEvent}` |
| DELETE | `/mock/calendar/events/{id}` | `{status: "deleted"}` |
| POST | `/mock/calendar/incoming_invite` | `{id, title, start_time, organizer, received_at}` |
| GET | `/mock/health/sleep?days=7` | `{records: SleepRecord[]}` |
| GET | `/mock/health/activity?days=7` | `{records: ActivityRecord[]}` |
| GET | `/mock/tasks?status=pending` | `{tasks: Task[]}` |
| POST | `/mock/tasks` | `{task: Task}` |
| POST | `/mock/tasks/focus_block` | `{block: FocusBlock}` |

---

## Pydantic Schemas (single source of truth)

All schemas live in `backend/app/schemas/models.py`.

### Violation
```python
class Violation(BaseModel):
    id: str
    constraint: str       # e.g. "sleep.minimum_hours"
    desired: str          # e.g. "≥ 7h"
    actual: str           # e.g. "5.8h"
    severity: "P1"|"P2"|"P3"|"P4"
    description: str
    status: "open"|"remediated"|"ignored"
```

### ProposedAction
```python
class ProposedAction(BaseModel):
    id: str
    violation_id: str
    tool_called: str      # e.g. "reschedule_event"
    description: str
    confidence: float     # 0.0–1.0
    impact: "high"|"low"
    tool_params: dict
```

---

## Integration Checkpoints

### Hour 4 — IC1
- Jimmy's dashboard calls Jack's `/api/run-cycle`
- Returns real violations from Aleks's seed data
- Cards show correct red/yellow status

### Hour 8 — IC2
- Full happy path works end-to-end
- User saves manifest → Run Agent → violations → approve → cards turn green → audit trail populated

### Hour 12 — IC3
- ElevenLabs plays
- Auto-decline works
- Seed reset runs clean
