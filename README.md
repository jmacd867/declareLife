# declare { life }

> Infrastructure-as-code for your personal operating system.

You declare desired state. Gemini agents enforce it.

---

## Architecture

```
Frontend (Next.js 15)          Backend (FastAPI)
├── Dashboard                  ├── OrchestratorAgent
│   ├── ConstraintCards        ├── MonitoringAgent
│   ├── AgentFeed (SSE)        ├── DriftDetectionAgent
│   └── PlanApplyModal         ├── RemediationAgent (Gemini tool-calling)
├── ManifestEditor             ├── Mock APIs (calendar, health, tasks)
└── AuditTrail                 └── Firebase Firestore (real-time)
```

---

## Quick Start

### Backend
```bash
cd backend
cp .env.example .env          # fill in API keys
pip install -r requirements.txt
python -m app.seed_demo_data  # seed demo violations
uvicorn main:app --reload
```

### Frontend
```bash
cd frontend
cp .env.local.example .env.local   # fill in Firebase config
npm install
npm run dev
```

---

## Environment Variables

### Backend (`backend/.env`)
| Variable | Description |
|----------|-------------|
| `GEMINI_API_KEY` | From Google AI Studio |
| `ELEVENLABS_API_KEY` | ElevenLabs API |
| `FEATHERLESS_API_KEY` | Featherless API |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Path to Firebase service account JSON |

### Frontend (`frontend/.env.local`)
| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_API_URL` | Backend URL (default: `http://localhost:8000`) |
| `NEXT_PUBLIC_FIREBASE_*` | Firebase web config values |

---

## Demo Reset

Before every demo run:
```bash
curl -X POST http://localhost:8000/api/seed-reset
```

Or directly: `python -m app.seed_demo_data`

---

## Tech Stack

- **Frontend:** Next.js 15, TypeScript, Tailwind CSS, shadcn/ui, Firebase SDK
- **Backend:** FastAPI, Python 3.12, google-genai SDK
- **AI:** Gemini 2.5 Flash (agents), Gemini 2.5 Pro (complex conflicts)
- **Voice:** ElevenLabs TTS
- **Scheduling:** Featherless API
- **Database:** Firebase Firestore (real-time)
- **Deploy:** Vercel (frontend) + Railway (backend)
