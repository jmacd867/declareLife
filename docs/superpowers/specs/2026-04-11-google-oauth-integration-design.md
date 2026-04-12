# Google OAuth Integration for user_1

**Date:** 2026-04-11  
**Scope:** Backend only  
**Status:** Approved

---

## Summary

Add a second user (`user_1`) who authenticates via Google OAuth and has their real Google Calendar read and written by the agent. Health data (sleep, activity) stays as mock data for `user_1`. `demo_user` is entirely unchanged.

---

## Architecture

Two users coexist in the same app sharing all Firestore collections, agent logic, and API endpoints. The only divergence is in `MonitoringAgent.collect()` and `RemediationAgent.apply()`, which route to real Google APIs when `user_id != "demo_user"`.

```
user_id == "demo_user"  →  mock_apis (in-memory)
user_id == "user_1"     →  Google Calendar API (OAuth tokens from Firestore)
```

---

## OAuth Flow (pre-demo setup)

1. Developer visits `GET /api/auth/google/start?user_id=user_1`
2. Backend redirects to Google OAuth consent screen (scopes: Calendar read/write)
3. Google redirects to `GET /api/auth/google/callback?code=...&state=user_1`
4. Backend exchanges code → tokens, stores in Firestore `users/user_1/google_tokens`:
   ```json
   {
     "access_token": "...",
     "refresh_token": "...",
     "expiry": "2026-04-11T23:00:00Z",
     "token_uri": "https://oauth2.googleapis.com/token",
     "client_id": "...",
     "client_secret": "..."
   }
   ```
5. On every agent cycle, backend refreshes token if within 5 minutes of expiry

---

## New Files

### `backend/app/services/google_oauth.py`
- `get_credentials(user_id)` — loads tokens from Firestore, refreshes if needed, returns `google.oauth2.credentials.Credentials`
- `store_tokens(user_id, credentials)` — writes token dict to Firestore
- OAuth route handlers: `start_oauth()`, `oauth_callback()`

### `backend/app/services/google_calendar.py`
- `get_events(credentials)` — fetches events from primary calendar for the current week, maps to `list[CalendarEvent]`
- `patch_event(credentials, event_id, updates)` — updates an event (reschedule)
- `delete_event(credentials, event_id)` — deletes an event
- `create_event(credentials, event_data)` — creates a new event

---

## Modified Files

### `backend/main.py`
- Add `GET /api/auth/google/start` — initiates OAuth, redirects to Google
- Add `GET /api/auth/google/callback` — exchanges code, stores tokens, returns success page
- Add `GET /api/auth/status/{user_id}` — returns whether user has valid tokens

### `backend/app/agents/monitoring.py`
- `collect(user_id)` checks if `user_id == "demo_user"`
  - Yes → existing mock path (unchanged)
  - No → fetch credentials via `google_oauth.get_credentials(user_id)`, call `google_calendar.get_events(credentials)`, use mock data for health/activity

### `backend/app/agents/remediation.py`
- `apply()` routes tool calls by user:
  - `reschedule_event`, `delete_event` → real `google_calendar` calls for `user_1`
  - All other tools (focus blocks, reminders) → mock/no-op for now

---

## Environment Variables (additions to .env)

```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=http://localhost:8000/api/auth/google/callback
```

---

## New Dependencies

```
google-auth
google-auth-oauthlib
google-api-python-client
```

---

## Firestore Schema Addition

```
users/{user_id}/google_tokens  →  token dict (see above)
```

---

## What This Does NOT Include (Frontend — separate handoff)

- User toggle UI (demo_user ↔ user_1)
- Auth status indicator
- Any frontend routing changes

See `docs/handoff-frontend-google-oauth.md` for the frontend handoff.
