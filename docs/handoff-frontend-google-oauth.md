# Frontend Handoff: Google OAuth / user_1 Toggle

**Date:** 2026-04-11  
**From:** Backend  
**To:** Frontend teammate  
**Branch:** `frontend`

---

## What was built (backend)

The backend now supports two users:

| user_id | Calendar source | Health source |
|---|---|---|
| `demo_user` | In-memory mock (seeded violations) | Mock |
| `user_1` | Real Google Calendar via OAuth | Mock (same seeded data) |

All existing Firestore collections (`manifests`, `current_state`, `audit_trail`, `plans`) work the same for both users — they're just keyed by `userId`.

---

## What you need to build (frontend)

### 1. User toggle on the dashboard

Add a toggle in the dashboard header that switches `USER_ID` between `"demo_user"` and `"user_1"`.

**Current state in `page.tsx`:**
```ts
const USER_ID = "demo_user"; // hardcoded constant
```

**Change to:**
```ts
const [userId, setUserId] = useState<"demo_user" | "user_1">("demo_user");
```

All uses of `USER_ID` in `page.tsx` should become `userId` (the state variable). There are ~8 places: Firestore queries, `EventSource` URL, `fetch` call bodies.

**Toggle UI** — place it in the header bar next to the "run agent" button:
```tsx
<div className="flex items-center gap-1 text-xs border border-border rounded-lg p-1">
  <button
    onClick={() => setUserId("demo_user")}
    className={userId === "demo_user" ? "bg-green-accent text-black px-2 py-1 rounded" : "text-gray-500 px-2 py-1"}
  >
    demo
  </button>
  <button
    onClick={() => setUserId("user_1")}
    className={userId === "user_1" ? "bg-blue-400 text-black px-2 py-1 rounded" : "text-gray-500 px-2 py-1"}
  >
    live
  </button>
</div>
```

When toggling, all four `onSnapshot` subscriptions need to re-subscribe with the new `userId`. This happens automatically if `userId` is in each `useEffect` dependency array.

**Make sure each `useEffect` has `userId` in its deps:**
```ts
useEffect(() => {
  const q = query(
    collection(db, "audit_trail"),
    where("userId", "==", userId),   // <-- use state var
    orderBy("timestamp", "desc"),
    limit(50)
  );
  const unsub = onSnapshot(q, ...);
  return unsub;
}, [userId]);  // <-- dep array
```

---

### 2. Auth status indicator for user_1

When `userId === "user_1"`, show whether Google Calendar is connected.

**New endpoint (already live):**
```
GET /api/auth/status/user_1
→ { "user_id": "user_1", "google_connected": true | false }
```

**Suggested UI:** A small status dot next to the "live" toggle button:
- Green dot + "calendar connected" when `google_connected: true`
- Yellow dot + "not connected" with a link to `/api/auth/google/start?user_id=user_1` when false

```tsx
{userId === "user_1" && (
  <span className={`text-[10px] ${connected ? "text-green-accent" : "text-amber-accent"}`}>
    {connected ? "● calendar connected" : "● not connected"}
  </span>
)}
```

Fetch this once when `userId` switches to `"user_1"`:
```ts
useEffect(() => {
  if (userId !== "user_1") return;
  fetch(`${API}/api/auth/status/user_1`)
    .then(r => r.json())
    .then(d => setGoogleConnected(d.google_connected));
}, [userId]);
```

---

### 3. Seed constraints for user_1

When switching to `user_1`, the `current_state/user_1` document may not exist in Firestore yet (it gets written after the first agent cycle runs). Until then, show a loading/empty state rather than the `demo_user` seed constraints.

**Suggested change:**
```ts
// current_state subscription
useEffect(() => {
  const unsub = onSnapshot(doc(db, "current_state", userId), (snap) => {
    if (snap.exists()) {
      const data = snap.data();
      if (data.constraints) setConstraints(data.constraints);
    } else {
      setConstraints([]); // empty until first run
    }
  });
  return unsub;
}, [userId]);
```

---

## API contract summary

All existing endpoints accept `user_id` as a query param or body field. No changes needed beyond passing `userId` state instead of the hardcoded `"demo_user"`:

| Endpoint | How user_id is passed |
|---|---|
| `GET /api/run-cycle` | `?user_id=${userId}` |
| `POST /api/apply-plan/{id}` | `body: { user_id: userId }` |
| `POST /api/manifest` | `body: { user_id: userId }` |
| `GET /api/manifest` | `?user_id=${userId}` |
| `GET /api/morning-briefing` | `?user_id=${userId}` |

---

## Types — no changes needed

`lib/types.ts` is unchanged. All Firestore documents have the same shape for both users.

---

## Pre-demo checklist (for you to verify)

- [ ] Toggle switches all Firestore subscriptions to the correct userId
- [ ] "live" tab shows auth status; link to `/api/auth/google/start?user_id=user_1` if not connected
- [ ] Running agent with `user_1` selected reads real calendar events
- [ ] Constraint cards update after agent run for `user_1`
- [ ] Switching back to `demo` shows mock data correctly

---

## Setup notes (backend already handles this)

Before the demo, someone needs to visit:
```
http://localhost:8000/api/auth/google/start?user_id=user_1
```
...log in with the junk Google account, and grant Calendar access. Tokens are stored in Firestore permanently and auto-refresh.
