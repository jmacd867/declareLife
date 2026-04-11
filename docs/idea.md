# declare { life } — Complete Hackathon War Plan
## Google Build with AI Hackathon | WashU DevFest | April 11–12, 2026
### Team: Jimmy (Frontend + ML) · Jack (Backend + Agents) · Aleks (Firebase + Mock APIs)
### Target: Best in Agentic AI Track Award (WWT) — $2,000

---

## The Concept in One Paragraph

Users write a declarative "life manifest" — a config file specifying desired state (`sleep >= 7`, `no_meetings_before: "10:00"`, `gym: 3x/week`, `deep_work: 2h/day`). A Gemini-powered agentic system continuously monitors for drift between desired and actual state, then auto-remediates: rescheduling violating meetings, blocking deep work windows, declining conflicting invites, and generating recovery plans. Every agent action triggers a plan/apply cycle — the agent shows what it's about to do, the user approves, and the agent executes. An audit trail logs every action with reasoning. The IaC metaphor is exact: `terraform plan` → `terraform apply`, but for your life.

**WWT resonance:** WWT's entire $20B business is infrastructure automation. Their internal AI projects include a Network Assistant that executes CLI commands and an Incident Knowledge Assistant for ticket triage. A student team that thinks in infrastructure patterns — desired state, drift detection, remediation, audit trails, governance — will immediately stand out to their judge.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 15 App Router + TypeScript + Tailwind CSS + shadcn/ui |
| Backend | FastAPI + Python 3.12 |
| AI Orchestrator | Gemini 2.5 Flash (monitoring + remediation) |
| AI Reasoning | Gemini 2.5 Pro (complex constraint resolution) |
| Database | Firebase Firestore (real-time) |
| Voice | ElevenLabs API (morning briefing) |
| Specialist Model | Featherless API (scheduling optimizer) |
| Deploy Frontend | Vercel |
| Deploy Backend | Railway |
| Dev Assist | 3× Claude Premium (one per person) |

---

## Feature Priority Tiers

### Tier 1 — Must Ship (demo dies without these)
1. **Manifest editor** — code editor UI, user writes/saves desired state config
2. **Monitoring agent loop** — polls mock APIs, computes current state, detects violations
3. **Drift dashboard** — desired vs. actual, green/yellow/red status per constraint
4. **Plan/Apply workflow** — agent shows planned changes, user approves, agent executes
5. **Audit trail feed** — every agent action logged with timestamp + reasoning

### Tier 2 — Ship If Time Allows (makes demo more impressive)
6. **ElevenLabs morning briefing** — voice summary of current compliance status
7. **Featherless scheduling optimizer** — specialist model for conflict resolution
8. **Real-time Firestore dashboard updates** — onSnapshot listeners push live changes
9. **Multi-constraint conflict resolution** — when remediating one violation would create another

### Tier 3 — Stretch Goals
10. Manifest templates (student, athlete, researcher presets)
11. Historical compliance charts (7-day trend)
12. Email/notification simulation panel

---

## Agent Architecture

### Agent Structure

```
OrchestratorAgent (Gemini 2.5 Flash)
├── MonitoringAgent (Gemini 2.5 Flash)
│   ├── tool: get_calendar_events(date_range)
│   ├── tool: get_sleep_data(days)
│   ├── tool: get_activity_data(days)
│   └── tool: get_task_completion(days)
├── DriftDetectionAgent (Gemini 2.5 Flash)
│   ├── tool: compute_slo_status(manifest, current_state)
│   └── tool: classify_violation(violation) → {severity: P1-P4, type, description}
└── RemediationAgent (Gemini 2.5 Flash + Featherless)
    ├── tool: reschedule_event(event_id, new_time)
    ├── tool: decline_event(event_id, reason)
    ├── tool: create_calendar_block(title, start, end, type)
    ├── tool: create_task(title, due_date, priority)
    ├── tool: featherless_optimize_schedule(constraints) → optimal_slots
    └── tool: log_audit_entry(action, reasoning, confidence)
```

### Model Selection
- **Gemini 2.5 Flash** — all monitoring, drift detection, and standard remediation (speed + cost)
- **Gemini 2.5 Pro** — only for complex multi-constraint conflicts (e.g., rescheduling creates 3 new violations)
- **Featherless** — `mistralai/Mistral-7B-Instruct-v0.3` or similar for scheduling constraint satisfaction

### Plan/Apply Implementation
```python
# Jack builds this in services/orchestrator.py
async def run_plan_apply_cycle(user_id: str, manifest: dict):
    # 1. MONITOR: collect current state
    current_state = await monitoring_agent.collect(user_id)
    
    # 2. DETECT: find violations
    violations = await drift_agent.detect(manifest, current_state)
    
    # 3. PLAN: generate proposed remediations (DO NOT EXECUTE YET)
    plan = await remediation_agent.plan(violations)
    # plan = [{action, description, confidence, impact: "high/low"}]
    
    # 4. Store plan in Firestore, push to frontend via real-time listener
    await db.collection('plans').add({
        'userId': user_id,
        'status': 'pending_approval',
        'violations': violations,
        'proposed_actions': plan,
        'created_at': firestore.SERVER_TIMESTAMP
    })
    
    # 5. APPLY: called separately when user approves
    # → execute each action via tool calls
    # → log to audit trail
```

### Human-in-the-Loop
- **P1 violations** (high impact: canceling meetings with others) → require explicit approval
- **P2 violations** (medium: rescheduling your own blocks) → auto-approve with 5s undo window
- **P3/P4 violations** (low: suggestions, reminders) → auto-execute silently, logged to audit trail

### Audit Trail Firestore Schema
```
/audit_trail/{entry_id}
  userId: string
  timestamp: Timestamp
  agent: "monitoring" | "drift" | "remediation" | "orchestrator"
  action: string          // "declined_meeting", "created_block", "detected_violation"
  description: string     // human-readable
  reasoning: string       // Gemini's chain-of-thought
  confidence: float       // 0.0–1.0
  status: "pending" | "approved" | "executed" | "rejected"
  tool_called: string     // e.g. "decline_event"
  tool_params: object
  tool_result: object
```

### Streaming Agent Actions
FastAPI uses `StreamingResponse` with SSE. Frontend subscribes via EventSource. Each tool call streams a `{type: "tool_call", agent, action, status}` event that appears in the live feed panel.

---

## Mock API Design (Aleks's Domain)

### Endpoints to Build (all in `app/mock_apis/`)

```python
# Calendar API
GET  /mock/calendar/events?start=&end=          # returns list of events
POST /mock/calendar/events                       # create event
PUT  /mock/calendar/events/{id}                  # reschedule
DELETE /mock/calendar/events/{id}               # cancel/decline

# Health API  
GET  /mock/health/sleep?days=7                   # sleep duration per night
GET  /mock/health/activity?days=7               # steps, workouts

# Productivity API
GET  /mock/tasks?status=pending                  # task list
POST /mock/tasks                                 # create task
POST /mock/focus_block                           # block deep work time
```

### Demo Seed Data — The "Perfect Violation" Scenario

This is the most important thing Aleks builds. The pre-loaded demo account must show:

**Calendar violations:**
- Tomorrow 8:30am: "CS Study Group" (violates `no_meetings_before: 10:00`)
- Wednesday 8:00am: "Professor Office Hours" (violates `no_meetings_before: 10:00`)
- This week: zero gym sessions booked (violates `gym: 3x/week`)
- No deep work blocks anywhere this week (violates `deep_work: 2h/day`)
- Thursday completely overloaded: 5 meetings back-to-back

**Health data:**
- Last 3 nights: 5.8h, 6.1h, 5.5h sleep (violates `sleep >= 7`)
- Last 7 days: 1 gym visit (violates `gym: 3x/week`)

**Manifest (pre-written for demo):**
```yaml
life:
  sleep:
    minimum_hours: 7
    bedtime: "23:00"
  schedule:
    no_meetings_before: "10:00"
    max_meetings_per_day: 4
    deep_work_hours: 2
    deep_work_preference: "morning"
  fitness:
    gym_sessions_per_week: 3
    preferred_days: ["tuesday", "thursday", "saturday"]
  focus:
    notification_blackout: true
    pomodoro_blocks: true
```

**What the agent should do with this data (demo flow):**
1. Detect 5 violations
2. Plan: reschedule 8:30am meeting → 10:30am, reschedule Wednesday office hours → 10:00am, book gym Tuesday + Thursday + Saturday, carve 2h deep work blocks Mon/Tue/Wed mornings, flag sleep debt
3. Show incoming meeting invite for 9:00am Friday (trigger this manually during demo)
4. Agent auto-declines it: "Your life infrastructure policy requires no meetings before 10:00am. Next available: Friday 10:00am."

---

## Frontend Architecture (Jimmy's Domain)

### Route Structure
```
app/
├── page.tsx              # Landing / dashboard (main view)
├── manifest/
│   └── page.tsx          # Manifest editor
├── audit/
│   └── page.tsx          # Full audit trail
└── api/
    └── stream/
        └── route.ts      # SSE proxy to FastAPI
```

### Key UI Components

**1. DriftDashboard** (main page, left panel)
- 5 constraint cards in a grid
- Each card: constraint name, desired value, actual value, status badge (✅ green / ⚠️ yellow / 🔴 red)
- Animated status transitions when Firestore updates
- "Run Agent" button → triggers plan/apply cycle

**2. ManifestEditor** (right panel / separate page)
- Code editor using `@uiw/react-codemirror` with YAML syntax highlighting
- Dark theme, monospace font (JetBrains Mono)
- Save button → POST to `/api/manifest`
- Side-by-side: editor left, parsed visualization right

**3. PlanApplyModal** (triggered after agent runs)
- Shows violations found (red list)
- Shows proposed remediations (action cards with confidence %)
- Two buttons: "Apply All" and "Review Each"
- For P1 actions: individual approve/reject per action
- Progress bar as actions execute

**4. AgentFeed** (bottom panel)
- Live SSE stream of agent activity
- Each entry: agent name badge, action, timestamp, status icon
- Color coded: blue = monitoring, yellow = detecting, green = applied, red = rejected
- Scrolls automatically, max 50 entries visible

**5. AuditTrail** (separate page)
- Full table: timestamp, agent, action, reasoning (expandable), confidence, status
- Filter by agent, status, date range
- Shows Gemini's reasoning chain on expand

### Design Direction
Terminal/infrastructure aesthetic. Dark background (`#0A0A0A`), monospace fonts, green accents for healthy state (`#00FF88`), amber for warnings (`#FFB800`), red for violations (`#FF3B3B`). The manifest editor looks like a real config file. The dashboard looks like a Kubernetes health panel. Status indicators animate with subtle pulse when active. This aesthetic tells judges immediately: "these people think in systems."

### Demo Flow (exact sequence during pitch)
1. Open dashboard → show 5 violation cards all red/yellow
2. Click "Run Agent" → AgentFeed starts streaming, plan modal appears
3. Walk through proposed changes (point out the 8:30am meeting reschedule)
4. Click "Apply All" → watch cards turn green one by one
5. Trigger the incoming meeting invite (Aleks has a button in mock API panel)
6. Point at agent feed — agent detects it, auto-declines, audit entry appears
7. Show manifest editor — explain "this is your infrastructure config"
8. Show audit trail — show Gemini's reasoning chains
9. If ElevenLabs integrated: play the morning briefing voice summary

---

## 24-Hour Schedule

### Pre-Hackathon Tonight (before clock starts)
- All 3: Verify dev environments work, clone pre-built scaffold, confirm Firebase project live, confirm Railway account connected, get Gemini API key from AI Studio, get ElevenLabs API key, get Featherless API key
- Jimmy: Pre-build the Next.js scaffold with shadcn/ui installed, Tailwind configured, dark theme set
- Jack: Pre-build FastAPI scaffold with CORS, health endpoint, Gemini client stub
- Aleks: Pre-build Firebase project with Firestore enabled

### Hour 0:00–1:00 | Architecture Sprint
**Jimmy:** Write HANDOFF.md. Define all Pydantic schemas (manifest structure, violation schema, plan schema, audit entry schema). Write the mock API endpoint signatures. Draw the agent architecture on paper. Walk Jack and Aleks through it in 20 minutes.

**Jack:** Read HANDOFF.md as Jimmy writes. Set up FastAPI project structure: `app/agents/`, `app/mock_apis/`, `app/services/`. Initialize Gemini client.

**Aleks:** Set up Firestore collections: `manifests`, `current_state`, `plans`, `audit_trail`. Set up the demo user account. Begin seed data structure.

**Integration checkpoint:** Does everyone understand exactly what they're building for the next 6 hours? Can Jack recite what his first endpoint returns? Can Aleks describe the Firestore schema? If not, clarify now.

---

### Hour 1:00–4:00 | Core Build Sprint

**Jimmy — Frontend foundations:**
- Build DriftDashboard component with hardcoded mock data (5 constraint cards, status badges)
- Build ManifestEditor with CodeMirror, YAML syntax highlighting
- Wire Firebase `onSnapshot` on `plans` collection → triggers PlanApplyModal
- Wire Firebase `onSnapshot` on `audit_trail` → feeds AgentFeed component
- Target: dashboard renders, looks good, data updates when Firestore changes

**Jack — Monitoring agent + drift detection:**
- Build `MonitoringAgent`: calls mock calendar/health/task APIs, returns structured `CurrentState`
- Build `DriftDetectionAgent`: diffs manifest vs CurrentState, returns `Violation[]` with severity
- Build `/api/run-cycle` endpoint: triggers monitoring → drift detection → returns violations
- Target: POST `/api/run-cycle` returns real violations from seed data

**Aleks — Mock APIs + seed data:**
- Build all mock API endpoints (calendar CRUD, sleep/health GET, tasks GET/POST)
- Seed the demo account: 5 violations scenario (bad meetings, no gym, sleep debt)
- Write `seed_demo_data.py` script for instant reset between demos
- Target: all mock endpoints return realistic data, seed data loads

---

### Hour 4:00–4:15 | Integration Checkpoint 1
**Pass criteria:** Jimmy's dashboard can call Jack's `/api/run-cycle` and display real violations from Aleks's seed data. Cards show correct red/yellow status. If this doesn't work, debug together for 30 min max, then mock what's broken.

---

### Hour 4:15–8:00 | Plan/Apply + Remediation

**Jimmy — Plan/Apply modal:**
- Build PlanApplyModal: shows violations list, proposed actions, approve/reject buttons
- Wire "Apply All" button → POST `/api/apply-plan/{plan_id}`
- Show progress as each action executes (SSE stream → AgentFeed)
- Animate constraint cards from red → green as actions complete
- Target: full plan/apply cycle visible in UI

**Jack — Remediation agent:**
- Build `RemediationAgent`: given violations, calls tools to generate plan (DO NOT EXECUTE)
- Implement each tool function: `reschedule_event`, `decline_event`, `create_calendar_block`, `create_task`
- Implement apply endpoint: executes approved plan actions, writes to Firestore, logs audit entries
- Wire SSE streaming: each tool call fires an event to frontend
- Target: apply cycle executes, audit entries appear in Firestore

**Aleks — Firestore real-time + audit trail:**
- Ensure all Firestore writes from Jack's agents trigger onSnapshot on frontend
- Build audit trail write helper: every agent action → audit entry with full metadata
- Test: does approving a plan update both mock calendar AND Firestore AND audit trail?
- Target: full data flow verified end-to-end

---

### Hour 8:00–8:30 | Integration Checkpoint 2
**Pass criteria:** Complete happy path works. User saves manifest → clicks Run Agent → sees violations → approves plan → watches cards turn green → audit trail shows 5+ entries with Gemini reasoning. **This is the core demo. It must work by Hour 8.**

---

### Hour 8:30–10:00 | The Wow Moment
**All three:** Build the "incoming meeting invite auto-decline" feature. This is the single most impressive moment in the demo.

- **Aleks:** Add `POST /mock/calendar/incoming_invite` endpoint → writes to Firestore `incoming_invites` collection
- **Jack:** Add `onSnapshot` trigger on `incoming_invites` → automatically runs agent to evaluate vs manifest → calls `decline_event` if violates `no_meetings_before` constraint → writes decline reason to Firestore
- **Jimmy:** Add `IncomingInviteToast` component — invite appears top-right, agent evaluates it in real-time, toast shows "Agent declined: violates no_meetings_before:10:00" with the auto-generated message
- **Also:** Add a hidden "Send Invite for 9am" button that Aleks can click during the demo

---

### Hour 10:00–12:00 | Polish + Secondary Prizes

**Jimmy — UI polish:**
- Add loading skeletons while agent runs
- Animate constraint card status transitions (smooth color change)
- Add confidence percentage display on each planned action
- Ensure the AgentFeed looks impressive (icons, color coding, smooth scroll)

**Jack — ElevenLabs integration (Tier 2):**
- POST to ElevenLabs TTS API with morning briefing text generated by Gemini
- Text format: "Good morning. Life infrastructure status: 3 of 5 SLOs met. Sleep is at 5.8 hours against your 7-hour target..."
- Add "Play Morning Briefing" button to dashboard header
- Use ElevenLabs v3 with a calm, professional voice

**Aleks — Featherless integration (Tier 2):**
- Wire Featherless API call in remediation agent for scheduling optimization
- When rescheduling a meeting, call Featherless model to find optimal slot given all constraints
- Log which model was used in audit trail entry (shows judges you used it meaningfully)

---

### Hour 12:00–12:15 | Integration Checkpoint 3
**Pass criteria:** Full demo flow runs without bugs. ElevenLabs voice plays. Auto-decline works. All constraint cards can go green. Audit trail populated. Record a quick screen capture as insurance.

---

### Hour 12:15–14:00 | Rest Rotation (90 min blocks)

**12:15–13:45:** Jimmy + Jack sleep. Aleks stays awake — fixes any bugs from Checkpoint 3, improves seed data quality, ensures demo reset script works perfectly.

**13:45–15:15:** Aleks sleeps. Jimmy + Jack awake — Jimmy does final UI polish, Jack hardens API error handling.

---

### Hour 15:15–17:00 | Feature Freeze Prep

**Jimmy:** Final UI pass. Check every pixel. Dark theme consistency. Test on a second browser/device. Write the demo script (exact words to say for each screen).

**Jack:** Add fallback responses if Gemini fails (hardcoded reasonable responses). Test Railway deployment. Verify all endpoints return correct data on production URL.

**Aleks:** Final seed data verification. Run the demo 3 times solo using the script. Does it feel smooth? Time it — must be under 3 minutes.

---

### Hour 17:00 | HARD FEATURE FREEZE
**No new code after this point. Bug fixes only.**

---

### Hour 17:00–18:00 | Demo Prep

**Jimmy writes the Devpost submission:** project description, Gemini integration explanation, GitHub README. Anthony isn't here so Jimmy owns this.

**Jack:** Record backup demo video (screen record + voiceover). Upload to YouTube as unlisted. Test the link on phone + laptop + incognito window. The Vigilane video didn't play — this cannot happen again.

**Aleks:** Build the pitch deck in Google Slides. 6 slides max: Problem → Solution → Demo → Architecture → Impact → Team.

---

### Hour 18:00–19:00 | Rehearsal #1
Full team runs through the demo + pitch together. Time it. Target: under 3 minutes. Identify weak spots. Fix phrasing. Practice the "auto-decline wow moment" timing.

### Hour 19:00–20:00 | Rehearsal #2
Incorporate feedback. Run again. Practice Q&A — anticipate judge questions (see Pitch Script section).

### Hour 20:00–21:00 | Rehearsal #3
Final run-through. This is the real thing. Don't change anything after this.

### Hour 21:00–22:00 | Submission
Submit on Devpost. Double-check every field. Verify video link works. Push final code to GitHub. Confirm README has setup instructions.

### Hour 22:00–23:00 | Buffer
Sleep. Eat. Don't touch code.

---

## Claude Usage Strategy

**Jimmy's Claude prompt (save this at start):**
> "You are a Next.js 15 + TypeScript expert specializing in dark terminal-aesthetic dashboards. You use shadcn/ui, Tailwind CSS, and CodeMirror. You help build real-time Firebase onSnapshot components, SSE event stream consumers, and animated status dashboards. You know the Gemini Python SDK and help with agent prompt engineering. Never suggest web-only APIs when I'm building for Next.js App Router."

**Jack's Claude prompt:**
> "You are a FastAPI + Python expert specializing in agentic AI systems using the google-genai SDK (NOT google-generativeai, which is deprecated). You help implement Gemini tool-calling with Pydantic schemas, SSE streaming with StreamingResponse, and multi-agent orchestration. You write clean, typed Python. You know Railway deployment."

**Aleks's Claude prompt:**
> "You are a Firebase Firestore expert for Python backends. You help design Firestore schemas, write Python firebase-admin queries, implement real-time listeners, and generate realistic seed data for demos. You write FastAPI mock API endpoints quickly."

---

## Devpost Submission Checklist

**Video (most important — Vigilane's video didn't play):**
- [ ] Record full demo walkthrough, max 3 minutes
- [ ] Upload to YouTube as Unlisted
- [ ] Test link in incognito + phone + different browser
- [ ] Screenshot the working video page as backup proof
- [ ] Have local copy as absolute last resort

**Project description must include:**
- One-paragraph problem statement (friction between intentions and calendar reality)
- How Gemini is integrated: "Gemini 2.5 Flash powers four specialized agents — Monitoring, Drift Detection, Remediation, and Orchestration — each using tool-calling to take real-world actions on calendar, health, and productivity systems"
- Specific Gemini features used: tool-calling, structured output, function calling, reasoning
- Mention ElevenLabs: voice morning briefing feature
- Mention Featherless: scheduling optimization specialist model

**For WWT Agentic AI track specifically, emphasize:**
- "Agents go beyond chat — they autonomously detect drift, generate remediation plans, and execute real-world actions"
- "Human-in-the-loop governance: high-impact actions require approval, all actions logged to immutable audit trail"
- "Multi-agent orchestration: four specialized agents with distinct roles and tool sets"
- "Desired state reconciliation — the same pattern WWT uses in infrastructure automation, applied to personal productivity"

**GitHub README must have:**
- One-sentence description
- Architecture diagram (even ASCII is fine)
- How to run locally (copy `.env.example`, `npm install`, `uvicorn main:app`)
- Environment variables list (GEMINI_API_KEY, FIREBASE_CONFIG, ELEVENLABS_API_KEY, FEATHERLESS_API_KEY)

---

## Pitch Script (3 minutes)

### Opening — 20 seconds
*"Every developer knows Infrastructure-as-Code. You declare the desired state of your system, and tools like Terraform automatically reconcile reality to match. We asked: what if you could do that for your life?"*

### Problem — 20 seconds
*"You set intentions — sleep 7 hours, no meetings before 10am, gym three times a week. But reality drifts. Meetings get scheduled at 8:30am. Deep work never gets blocked. Sleep debt accumulates. And no system has ever done anything about it."*

### Solution — 15 seconds
*"declare { life } is an infrastructure-as-code system for your personal operating system. You write a manifest. Our agents enforce it."*

### Live Demo — 90 seconds
1. Show dashboard: "Here's our life manifest — sleep ≥ 7 hours, no meetings before 10am, gym 3×/week, 2 hours deep work daily."
2. Show violation cards: "The agent has already detected 5 violations. Two early meetings, no gym sessions, sleep debt trending."
3. Click Run Agent: "The agent generates a remediation plan — think terraform plan."
4. Walk through plan: "It's going to reschedule this 8:30am meeting to 10:30, book three gym sessions, carve deep work blocks."
5. Click Apply: Watch cards turn green. "Terraform apply."
6. Trigger incoming invite: "Someone just tried to schedule a 9am meeting." Watch auto-decline. "The agent declined it automatically and sent a message explaining why."
7. Show audit trail: "Every action logged with Gemini's full reasoning chain."
8. Play ElevenLabs briefing: "Good morning. Life infrastructure status: 5 of 5 SLOs met."

### Architecture — 20 seconds
*"Four specialized Gemini agents: Monitoring collects state, Drift Detection classifies violations, Remediation plans and executes, Orchestrator coordinates. Every agent action uses Gemini's tool-calling to interact with real systems. We also use ElevenLabs for voice briefings and Featherless for scheduling optimization."*

### Closing — 15 seconds
*"WWT automates infrastructure. We automate the infrastructure of your life. declare { life } — desired state reconciliation for humans."*

### Anticipated Judge Questions

**Q: How does this differ from existing calendar tools?**
A: "Existing tools are reactive — they help you manage what's already scheduled. We're declarative — you define desired state once and the agent continuously enforces it, taking autonomous action when drift is detected. No existing consumer tool uses multi-agent tool-calling for life management."

**Q: What happens if the agent makes a wrong decision?**
A: "Every high-impact action requires human approval before execution. The plan/apply workflow shows you exactly what the agent intends to do. Low-impact actions have a 5-second undo window. And the full audit trail means you can always see exactly what happened and why."

**Q: How does it integrate with real calendar systems?**
A: "In this prototype we use mock APIs for the demo. The architecture is designed so replacing mock endpoints with Google Calendar OAuth, Apple Health, or Todoist APIs is a single-layer swap — the agents don't need to change."

**Q: How is this different from just using an LLM chatbot?**
A: "A chatbot waits for you to ask. declare { life } runs continuously, proactively detects violations, and takes action without being asked. It uses Gemini's tool-calling to execute real changes — that's the definition of agentic AI: agents that act, not just respond."

---

## Risk Register

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|-----------|
| Gemini tool-calling fails in complex scenarios | Medium | High | Pre-test all tool definitions tonight; have hardcoded fallback plans |
| SSE streaming doesn't work on Railway | Medium | Medium | Have polling fallback (setInterval every 3s) |
| Firebase onSnapshot doesn't fire in demo | Low | High | Also poll Firestore directly as backup |
| Video link doesn't work at submission | Medium | Critical | Test on 3 devices; have local backup; submit 2 hours early |
| Jack and Jimmy conflict on API contracts | Low | High | HANDOFF.md written at Hour 0 is law; no deviations without team agreement |
| Demo data gets corrupted during testing | Medium | High | Aleks's `seed_demo_data.py` resets in 10 seconds; run it before every rehearsal |
| ElevenLabs integration takes too long | Medium | Low | It's Tier 2 — cut it at Hour 12 if not done, not worth dying on |