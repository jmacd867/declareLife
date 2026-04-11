# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

---

## Project Overview

**declare { life }** — infrastructure-as-code for personal operating systems. Users declare desired state in a YAML manifest; Gemini agents continuously monitor, detect drift, and propose/execute remediations.

All demo requests use `user_id = "demo_user"`.

---

## Commands

### Backend
```bash
cd backend
cp .env.example .env          # fill in GEMINI_API_KEY, ELEVENLABS_API_KEY, FIREBASE_SERVICE_ACCOUNT_PATH
pip install -r requirements.txt
python -m app.seed_demo_data  # seed demo violations into Firestore
uvicorn main:app --reload     # runs on http://localhost:8000
```

### Frontend
```bash
cd frontend
cp .env.local.example .env.local   # fill in NEXT_PUBLIC_API_URL and NEXT_PUBLIC_FIREBASE_* vars
npm install
npm run dev     # runs on http://localhost:3000
npm run build
npm run lint
```

### Demo Reset (between rehearsals)
```bash
curl -X POST http://localhost:8000/api/seed-reset
# or directly:
python -m app.seed_demo_data
```

---

## Architecture

### Data Flow

```
User edits manifest YAML
  → POST /api/manifest (saved to Firestore manifests/{user_id})
  → Frontend: "Run Agent" button
  → GET /api/run-cycle (SSE stream)
      → OrchestratorAgent.run_cycle()
          → MonitoringAgent.collect()     # fetches from mock APIs
          → DriftAgent.detect()           # compares state to manifest
          → RemediationAgent.plan()       # Gemini tool-calling generates ProposedActions
          → stores Plan in Firestore plans/{plan_id}  [status: pending_approval]
  → Frontend onSnapshot fires → PlanApplyModal appears
  → User approves → POST /api/apply-plan/{plan_id}
      → RemediationAgent.apply()          # executes tools against mock APIs
      → writes AuditEntry per action to audit_trail/{entry_id}
  → Firestore onSnapshot → AgentFeed + ConstraintCards update live
```

### Backend (`backend/`)

- **`main.py`** — FastAPI app with all HTTP/SSE endpoints; mounts mock API routers
- **`app/agents/`** — four agents, each a pure Python module:
  - `orchestrator.py` — coordinates the full cycle; writes Plans and AuditEntries to Firestore; yields SSE events
  - `monitoring.py` — collects CurrentState by calling mock API functions
  - `drift.py` — pure comparison of Manifest vs CurrentState → list of Violations
  - `remediation.py` — uses `generate_with_tools()` to get Gemini to propose tool calls; `apply()` executes them against mock APIs
- **`app/schemas/models.py`** — single source of truth for all Pydantic models: `Manifest`, `CurrentState`, `Violation`, `ProposedAction`, `Plan`, `AuditEntry`, and API request/response models
- **`app/services/gemini.py`** — thin wrapper: `generate()` for text, `generate_with_tools()` for function-calling; uses `gemini-2.5-flash-preview-04-17` by default
- **`app/services/firebase.py`** — `get_db()` singleton returning the Firestore client
- **`app/mock_apis/`** — in-memory mock endpoints for `calendar`, `health`, and `tasks`; mounted at `/mock/*`
- **`app/seed_demo_data.py`** — seeds Firestore with violations, manifest, and current_state for demo

### Frontend (`frontend/src/`)

- **`app/page.tsx`** — main Dashboard; subscribes to 4 Firestore collections via `onSnapshot`, drives the SSE stream via `EventSource`, holds top-level state
- **`components/ConstraintCard.tsx`** — displays a single SLO/constraint; red/yellow/green status
- **`components/AgentFeed.tsx`** — live audit trail feed from Firestore
- **`components/PlanApplyModal.tsx`** — shows pending plan; approve-all or per-action approve/reject
- **`components/IncomingInviteToast.tsx`** — toast for real-time invite auto-decline demo moment
- **`lib/firebase.ts`** — Firebase app init + Firestore export
- **`lib/types.ts`** — TypeScript interfaces mirroring the Pydantic schemas (single source of truth on the TS side)
- **`lib/utils.ts`** — shared utilities (cn, etc.)

### Firestore Collections

| Collection | Key | Purpose |
|---|---|---|
| `manifests/{user_id}` | — | User's YAML manifest + parsed object |
| `plans/{plan_id}` | `status: pending_approval→applied` | Agent-generated remediation plans |
| `audit_trail/{entry_id}` | `userId, agent, action, reasoning` | Every agent action, streamed to AgentFeed |
| `current_state/{user_id}` | `constraints[]` | Current SLO status → ConstraintCards |
| `incoming_invites/{invite_id}` | `status: pending→declined/accepted` | Real-time invite auto-decline demo |

### SSE Events (from `/api/run-cycle`)

```
event: tool_call        data: {agent, action, status: "running"|"done"}
event: violation_detected   data: {severity, description}
event: plan_ready       data: {plan_id, action_count}
event: error            data: {message}
```

---

## Key Constraints

- **HANDOFF.md is law** — no API contract changes without team agreement
- **Schemas** — if you change `backend/app/schemas/models.py`, update `frontend/src/lib/types.ts` to match (and vice versa); these are manually kept in sync
- **Gemini models** — Flash (`gemini-2.5-flash-preview-04-17`) for most agents; Pro (`gemini-2.5-pro-preview-03-25`) for complex conflicts
- **Mock APIs are in-memory** — data resets on server restart; `seed_demo_data` must be re-run after restarts to restore demo state
- **No auth** — everything uses `user_id = "demo_user"` hardcoded; do not add auth without team discussion
