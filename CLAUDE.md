# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

---

## Project Overview

**declare { life }** — infrastructure-as-code for personal operating systems. Users declare desired state in a YAML manifest; Gemini agents continuously monitor, detect drift, and propose/execute remediations.

- **Demo mode** uses `user_id = "demo_user"` with seeded mock data.
- **Live mode** uses the authenticated Firebase user's UID for all backend calls and real Google Calendar data.

---

## Commands

### Backend
```bash
cd backend
cp .env.example .env.local     # fill in keys (see env vars below)
pip install -r requirements.txt
python -m app.seed_demo_data   # seed demo violations into Firestore
uvicorn main:app --reload      # runs on http://localhost:8000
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

## Environment Variables

### Backend (`backend/.env.local`)
| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Gemini API key for all agent LLM calls |
| `ELEVENLABS_API_KEY` | ElevenLabs TTS for morning briefing audio |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Path to Firebase admin service account JSON |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to Vertex/GCP service account JSON |
| `GOOGLE_CLOUD_PROJECT` | GCP project ID |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID (for Calendar) |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `GOOGLE_REDIRECT_URI` | OAuth callback URL (default: `http://localhost:8000/api/auth/google/callback`) |
| `FEATHERLESS_API_KEY` | Featherless AI key (used for scheduling model) |

### Frontend (`frontend/.env.local`)
| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend base URL (e.g. `http://localhost:8000`) |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase web API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase auth domain |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase project ID |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Firebase storage bucket |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Firebase messaging sender ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase app ID |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | VAPID key for web push notifications |

---

## Architecture

### Data Flow

```
User logs in (Google OAuth via Firebase Auth)
  → AuthContext seeds manifests/{uid} + current_state/{uid} on first sign-in

User edits manifest YAML
  → POST /api/manifest (saved to Firestore manifests/{user_id})
  → Frontend: "Run Agent" button
  → GET /api/run-cycle (SSE stream)
      → OrchestratorAgent.run_cycle()
          → MonitoringAgent.collect()     # fetches from mock APIs (demo) or real APIs (live)
          → DriftAgent.detect()           # compares state to manifest
          → RemediationAgent.plan()       # Gemini tool-calling generates ProposedActions
          → stores Plan in Firestore plans/{plan_id}  [status: pending_approval]
  → Frontend onSnapshot fires → PlanApplyModal appears
  → User approves → POST /api/apply-plan/{plan_id}
      → RemediationAgent.apply()          # executes tools against mock/real APIs
      → writes AuditEntry per action to audit_trail/{entry_id}
  → Firestore onSnapshot → AgentFeed + ConstraintCards update live
```

### Backend (`backend/`)

- **`main.py`** — FastAPI app with all HTTP/SSE endpoints; mounts mock API routers; auto-seeds demo data on startup
- **`app/agents/`** — four agents, each a pure Python module:
  - `orchestrator.py` — coordinates the full cycle; writes Plans and AuditEntries to Firestore; yields SSE events
  - `monitoring.py` — collects CurrentState by calling mock API functions
  - `drift.py` — pure comparison of Manifest vs CurrentState → list of Violations
  - `remediation.py` — uses `generate_with_tools()` to get Gemini to propose tool calls; `apply()` executes them
- **`app/schemas/models.py`** — single source of truth for all Pydantic models: `Manifest`, `CurrentState`, `Violation`, `ProposedAction`, `Plan`, `AuditEntry`, `CalendarEvent`, and API request/response models
- **`app/services/gemini.py`** — thin wrapper: `generate()` for text, `generate_with_tools()` for function-calling; uses `gemini-2.5-flash-preview-04-17` by default
- **`app/services/firebase.py`** — `get_db()` singleton returning the Firestore client
- **`app/services/elevenlabs.py`** — TTS synthesis via ElevenLabs API; returns raw MP3 bytes
- **`app/services/fcm.py`** — Firebase Cloud Messaging push notifications; reads FCM token from `fcm_tokens/{user_id}`
- **`app/services/featherless.py`** — OpenAI-compatible client pointed at Featherless AI; used for scheduling optimization (Mistral-7B)
- **`app/services/google_oauth.py`** — Google OAuth2 flow; stores/refreshes tokens in `users/{user_id}/google_tokens`
- **`app/services/google_calendar.py`** — reads/writes real Google Calendar events across all user calendars
- **`app/mock_apis/`** — in-memory mock endpoints for `calendar`, `health`, and `tasks`; mounted at `/mock/*`
- **`app/seed_demo_data.py`** — seeds Firestore with violations, manifest, and current_state for demo

### Frontend (`frontend/src/`)

- **`app/page.tsx`** — main Dashboard; subscribes to Firestore collections via `onSnapshot`, drives SSE stream, holds top-level state; supports demo/live mode toggle
- **`app/manifest/page.tsx`** — CodeMirror YAML editor; loads/saves manifest for the authenticated user
- **`app/schedule/page.tsx`** — 7-day calendar view starting from today; fetches events from `/api/calendar-events`; supports Google Calendar (live) and mock (demo)
- **`app/audit/page.tsx`** — audit trail log from Firestore
- **`app/settings/page.tsx`** — user preferences (theme toggle)
- **`app/login/page.tsx`** — Google Sign-In via Firebase Auth popup; redirects to `/` on success
- **`components/AppShell.tsx`** — layout wrapper; conditionally renders sidebar (hidden on `/login`)
- **`components/Sidebar.tsx`** — navigation sidebar
- **`components/AuthGuard.tsx`** — redirects unauthenticated users to `/login`
- **`components/ConstraintCard.tsx`** — displays a single SLO/constraint; red/yellow/green status
- **`components/AgentFeed.tsx`** — live audit trail feed from Firestore
- **`components/PlanApplyModal.tsx`** — shows pending plan; approve-all or per-action approve/reject
- **`components/IncomingInviteToast.tsx`** — toast for real-time invite auto-decline demo moment
- **`components/NotificationPermissionBanner.tsx`** — prompts for web push notification permission; stores FCM token
- **`lib/firebase.ts`** — Firebase app init + Firestore + Auth exports
- **`lib/AuthContext.tsx`** — Firebase Auth state provider; seeds manifest + current_state in Firestore on first sign-in
- **`lib/ThemeContext.tsx`** — dark/light theme provider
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
| `users/{user_id}` | `uid, email, displayName` | User profile; sub-collection `google_tokens/primary` stores OAuth creds |
| `fcm_tokens/{user_id}` | `token` | FCM push token for morning briefing notifications |

### SSE Events (from `/api/run-cycle`)

```
event: tool_call            data: {agent, action, status: "running"|"done"}
event: violation_detected   data: {severity, description}
event: plan_ready           data: {plan_id, action_count}
event: error                data: {message}
```

### Key API Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Health check |
| `GET/POST` | `/api/manifest` | Get/save user manifest |
| `GET` | `/api/run-cycle` | SSE: trigger agent cycle |
| `POST` | `/api/apply-plan/{plan_id}` | Apply all actions in a plan |
| `POST` | `/api/apply-plan/{plan_id}/action/{action_id}` | Approve/reject single action |
| `GET` | `/api/calendar-events` | Get calendar events for a user + week |
| `GET` | `/api/morning-briefing` | Generate + return spoken MP3 briefing |
| `POST` | `/api/notify/morning-briefing` | Send FCM push for morning briefing |
| `POST` | `/api/incoming-invite` | Trigger incoming invite demo moment |
| `GET` | `/api/auth/google/start` | Start Google OAuth flow |
| `GET` | `/api/auth/google/callback` | Google OAuth callback |
| `GET` | `/api/auth/status/{user_id}` | Check if user has Google tokens |
| `POST` | `/api/seed-reset` | Reset demo data |

---

## Key Constraints

- **Schemas** — if you change `backend/app/schemas/models.py`, update `frontend/src/lib/types.ts` to match (and vice versa); these are manually kept in sync
- **Gemini models** — Flash (`gemini-2.5-flash-preview-04-17`) for most agents; Pro (`gemini-2.5-pro-preview-03-25`) for complex conflicts
- **Mock APIs are in-memory** — data resets on server restart; `seed_demo_data` must be re-run after restarts to restore demo state
- **Auth** — Firebase Auth is live; `user_id` is the Firebase UID for real users, `"demo_user"` for demo mode. The schedule and manifest pages use `useAuth()` to get the real UID.
- **Calendar** — demo users get mock calendar data; live users require Google OAuth (`/api/auth/google/start`); tokens stored in Firestore under `users/{uid}/google_tokens/primary`
- **Schedule view** — shows next 7 days from today, not a fixed Mon–Sun week. `week_start` param is today's date, not necessarily a Monday.
- **`NEXT_PUBLIC_API_URL` is baked at build time** — restart `npm run dev` after changing `.env.local`; changes are not hot-reloaded
