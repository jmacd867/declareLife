# PWA + Push Notifications Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make declare { life } installable as a PWA on iOS/Android/desktop and deliver FCM push notifications for plan approvals, critical violations, and 8 AM morning briefings.

**Architecture:** Add `@ducanh2912/next-pwa` to the Next.js frontend for installability + service worker; integrate Firebase Cloud Messaging for push delivery on all platforms (FCM tokens stored in Firestore `fcm_tokens/{user_id}`); add `app/services/fcm.py` to the Railway backend which sends pushes at plan-ready and violation-detected events; add a `/api/notify/morning-briefing` endpoint triggered by a GCP Cloud Scheduler cron at 8 AM.

**Tech Stack:** `@ducanh2912/next-pwa`, Firebase Cloud Messaging (JS SDK + firebase-admin), GCP Cloud Scheduler (free tier), Next.js 15 App Router, Python/FastAPI on Railway

---

## File Map

### Frontend — new files
- `frontend/public/manifest.json` — PWA web app manifest (name, icons, theme)
- `frontend/public/icons/icon-192.png` — PWA icon (192×192)
- `frontend/public/icons/icon-512.png` — PWA icon (512×512)
- `frontend/public/firebase-messaging-sw.js` — FCM service worker (required filename by Firebase)
- `frontend/src/lib/notifications.ts` — FCM token registration + permission request logic
- `frontend/src/components/NotificationPermissionBanner.tsx` — one-time permission prompt UI

### Frontend — modified files
- `frontend/next.config.ts` — wrap with `withPWA()`
- `frontend/src/lib/firebase.ts` — add `getMessaging()` initialization
- `frontend/src/app/layout.tsx` — add `<link rel="manifest">`, `<meta name="theme-color">`, mount `NotificationPermissionBanner`
- `frontend/package.json` — add `@ducanh2912/next-pwa`

### Backend — new files
- `backend/app/services/fcm.py` — `send_push(user_id, title, body, data)` helper

### Backend — modified files
- `backend/app/agents/orchestrator.py` — call `send_push()` after plan stored + after critical violations detected
- `backend/main.py` — add `POST /api/notify/morning-briefing` endpoint
- `backend/requirements.txt` — no new deps needed (firebase-admin already present)

---

## Task 1: Install next-pwa and add web app manifest

**Files:**
- Modify: `frontend/package.json`
- Create: `frontend/public/manifest.json`
- Modify: `frontend/next.config.ts`

- [ ] **Step 1: Install the package**

```bash
cd frontend
npm install @ducanh2912/next-pwa
```

Expected output: package added to `node_modules`, `package.json` updated.

- [ ] **Step 2: Create the web app manifest**

Create `frontend/public/manifest.json`:

```json
{
  "name": "declare { life }",
  "short_name": "declareLife",
  "description": "Infrastructure-as-code for your personal operating system",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#0f1117",
  "theme_color": "#0f1117",
  "orientation": "portrait-primary",
  "icons": [
    {
      "src": "/icons/icon-192.png",
      "sizes": "192x192",
      "type": "image/png",
      "purpose": "any maskable"
    },
    {
      "src": "/icons/icon-512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "any maskable"
    }
  ]
}
```

- [ ] **Step 3: Create placeholder icons directory**

```bash
mkdir -p frontend/public/icons
```

You need two PNG icons. For now, generate simple dark-background icons with a `{ }` symbol. You can use any image editor or an online tool. Save them as:
- `frontend/public/icons/icon-192.png` (192×192 px, dark background `#0f1117`, white `{ }` text centered)
- `frontend/public/icons/icon-512.png` (512×512 px, same design)

Placeholder option using ImageMagick if available:
```bash
convert -size 192x192 xc:#0f1117 -fill white -gravity Center -pointsize 48 -annotate 0 "{ }" frontend/public/icons/icon-192.png
convert -size 512x512 xc:#0f1117 -fill white -gravity Center -pointsize 128 -annotate 0 "{ }" frontend/public/icons/icon-512.png
```

If ImageMagick is not available, create any 192×192 and 512×512 PNG files there — the PWA will work, icons can be polished later.

- [ ] **Step 4: Wrap next.config.ts with withPWA**

Replace the entire contents of `frontend/next.config.ts` with:

```typescript
import type { NextConfig } from "next";
import withPWA from "@ducanh2912/next-pwa";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000",
    NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "",
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
    NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
    NEXT_PUBLIC_FIREBASE_VAPID_KEY: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY || "",
  },
};

export default withPWA({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  skipWaiting: true,
})(nextConfig);
```

- [ ] **Step 5: Verify build compiles**

```bash
cd frontend
npm run build
```

Expected: Build completes without errors. You should see `sw.js` and `workbox-*.js` appear in `frontend/public/` after the build.

- [ ] **Step 6: Commit**

```bash
cd frontend
git add package.json package-lock.json next.config.ts public/manifest.json public/icons/
git commit -m "feat: add PWA shell with next-pwa and web manifest"
```

---

## Task 2: Add manifest link and theme-color to layout

**Files:**
- Modify: `frontend/src/app/layout.tsx`

- [ ] **Step 1: Update layout.tsx**

Replace the `export const metadata` block and the `<head>` section so `layout.tsx` reads:

```typescript
import type { Metadata } from "next";
import "./globals.css";
import Sidebar from "@/components/Sidebar";
import { ThemeProvider } from "@/lib/ThemeContext";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: "declare { life }",
  description: "Infrastructure-as-code for your personal operating system",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
          rel="stylesheet"
        />
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#0f1117" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="declareLife" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
      </head>
      <body className="min-h-screen bg-background antialiased">
        <ThemeProvider>
          <Sidebar />
          <div className="ml-64 min-h-screen">
            {children}
          </div>
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                background: "var(--surface-container-lowest)",
                border: "1px solid rgb(var(--outline-variant-rgb) / 0.3)",
                color: "var(--on-background)",
                fontFamily: "Inter, system-ui, sans-serif",
                fontSize: "13px",
                borderRadius: "12px",
                boxShadow: "0 20px 50px rgba(21, 28, 39, 0.08)",
              },
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
```

- [ ] **Step 2: Verify lint passes**

```bash
cd frontend
npm run lint
```

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/layout.tsx
git commit -m "feat: add manifest link and Apple PWA meta tags to layout"
```

---

## Task 3: Enable FCM in Firebase Console and get VAPID key

**Files:** None (Firebase Console configuration step)

- [ ] **Step 1: Enable Cloud Messaging in Firebase Console**

1. Go to [https://console.firebase.google.com](https://console.firebase.google.com) → select the `declare-life` project
2. In the left sidebar go to **Project Settings** (gear icon) → **Cloud Messaging** tab
3. Confirm Firebase Cloud Messaging API (V1) is enabled. If there's an "Enable" button, click it.

- [ ] **Step 2: Generate a VAPID key**

Still in **Project Settings → Cloud Messaging**:
1. Scroll to **Web configuration** section
2. Click **Generate key pair** under "Web Push certificates"
3. Copy the generated key string (it looks like a long base64 string)

- [ ] **Step 3: Add the VAPID key to .env.local**

Add to `frontend/.env.local`:
```
NEXT_PUBLIC_FIREBASE_VAPID_KEY=<paste the key you copied>
```

- [ ] **Step 4: Add the VAPID key to Vercel environment variables**

In the Vercel dashboard for the frontend project:
1. Settings → Environment Variables
2. Add `NEXT_PUBLIC_FIREBASE_VAPID_KEY` with the same value
3. Redeploy or it will pick up on next deploy

---

## Task 4: Initialize Firebase Messaging in firebase.ts

**Files:**
- Modify: `frontend/src/lib/firebase.ts`

- [ ] **Step 1: Update firebase.ts to export messaging**

Replace the entire contents of `frontend/src/lib/firebase.ts` with:

```typescript
import { initializeApp, getApps } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getMessaging, isSupported } from "firebase/messaging";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
export const db = getFirestore(app);

export async function getFirebaseMessaging() {
  const supported = await isSupported();
  if (!supported) return null;
  return getMessaging(app);
}
```

`isSupported()` returns false in SSR and in browsers that don't support FCM (e.g., iOS Safari before 16.4), so this is safe to call anywhere.

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd frontend
npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/firebase.ts
git commit -m "feat: add getFirebaseMessaging() helper to firebase.ts"
```

---

## Task 5: Create FCM service worker file

**Files:**
- Create: `frontend/public/firebase-messaging-sw.js`

FCM requires a service worker at exactly this path. It handles background push messages (when the app is not open).

- [ ] **Step 1: Create the service worker**

Create `frontend/public/firebase-messaging-sw.js`:

```javascript
importScripts("https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js");

// These values must match your Firebase project config.
// They are public and safe to include here.
firebase.initializeApp({
  apiKey: "AIzaSyDC6FTO4kBJjZFMYc9wEuv_odxInA7S0tg",
  authDomain: "declare-life.firebaseapp.com",
  projectId: "declare-life",
  storageBucket: "declare-life.firebasestorage.app",
  messagingSenderId: "1028864944099",
  appId: "1:1028864944099:web:89f4bec2bb026bdbbba2d6",
});

const messaging = firebase.messaging();

// Handle background messages
messaging.onBackgroundMessage((payload) => {
  const { title, body } = payload.notification ?? {};
  if (!title) return;

  self.registration.showNotification(title, {
    body: body ?? "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: payload.data ?? {},
    actions: payload.data?.plan_id
      ? [{ action: "open", title: "Review Plan" }]
      : [],
  });
});

// When user clicks the notification, open/focus the app
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = "/";
  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.includes(self.location.origin) && "focus" in client) {
            return client.focus();
          }
        }
        return clients.openWindow(url);
      })
  );
});
```

- [ ] **Step 2: Commit**

```bash
git add frontend/public/firebase-messaging-sw.js
git commit -m "feat: add FCM background service worker"
```

---

## Task 6: Create notifications.ts helper

**Files:**
- Create: `frontend/src/lib/notifications.ts`

- [ ] **Step 1: Create the notifications helper**

Create `frontend/src/lib/notifications.ts`:

```typescript
import { doc, setDoc } from "firebase/firestore";
import { db, getFirebaseMessaging } from "@/lib/firebase";

const VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY!;

/**
 * Request notification permission, get FCM token, and save it to Firestore.
 * Returns the token string, or null if permission was denied or unsupported.
 */
export async function registerForPushNotifications(userId: string): Promise<string | null> {
  if (typeof window === "undefined") return null;

  const permission = await Notification.requestPermission();
  if (permission !== "granted") return null;

  const messaging = await getFirebaseMessaging();
  if (!messaging) return null;

  const { getToken } = await import("firebase/messaging");
  const token = await getToken(messaging, { vapidKey: VAPID_KEY });
  if (!token) return null;

  await setDoc(doc(db, "fcm_tokens", userId), {
    token,
    userId,
    updatedAt: new Date().toISOString(),
    platform: navigator.userAgent,
  });

  return token;
}

/**
 * Returns whether the user has already granted notification permission.
 */
export function notificationPermissionStatus(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd frontend
npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/notifications.ts
git commit -m "feat: add registerForPushNotifications helper"
```

---

## Task 7: Create NotificationPermissionBanner component

**Files:**
- Create: `frontend/src/components/NotificationPermissionBanner.tsx`
- Modify: `frontend/src/app/layout.tsx`

- [ ] **Step 1: Create the banner component**

Create `frontend/src/components/NotificationPermissionBanner.tsx`:

```typescript
"use client";

import { useEffect, useState } from "react";
import { registerForPushNotifications, notificationPermissionStatus } from "@/lib/notifications";

const USER_ID_KEY = "declare_life_user_id";

export default function NotificationPermissionBanner() {
  const [show, setShow] = useState(false);
  const [userId, setUserId] = useState("demo_user");

  useEffect(() => {
    // Read the userId from localStorage if available (set by page.tsx toggle)
    const stored = localStorage.getItem(USER_ID_KEY);
    if (stored) setUserId(stored);

    const status = notificationPermissionStatus();
    if (status === "default") {
      setShow(true);
    }
  }, []);

  const handleEnable = async () => {
    setShow(false);
    await registerForPushNotifications(userId);
  };

  if (!show) return null;

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 px-5 py-4 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest shadow-ambient max-w-md w-full mx-4">
      <span className="material-symbols-outlined text-primary shrink-0" style={{ fontSize: "20px" }}>
        notifications
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-on-surface">Enable push notifications</p>
        <p className="text-xs text-on-surface-variant mt-0.5">
          Get alerts for SLO violations, plan approvals, and your 8 AM briefing.
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => setShow(false)}
          className="text-xs text-on-surface-variant hover:text-on-surface transition-colors px-2 py-1"
        >
          Not now
        </button>
        <button
          onClick={handleEnable}
          className="text-xs font-semibold bg-primary text-on-primary px-3 py-1.5 rounded-lg hover:opacity-90 transition-opacity"
        >
          Enable
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Mount the banner in layout.tsx**

In `frontend/src/app/layout.tsx`, add the import at the top:

```typescript
import NotificationPermissionBanner from "@/components/NotificationPermissionBanner";
```

And add the component inside `<ThemeProvider>`, after `<Toaster .../>`:

```typescript
          <NotificationPermissionBanner />
```

The full `<ThemeProvider>` block should look like:
```typescript
        <ThemeProvider>
          <Sidebar />
          <div className="ml-64 min-h-screen">
            {children}
          </div>
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                background: "var(--surface-container-lowest)",
                border: "1px solid rgb(var(--outline-variant-rgb) / 0.3)",
                color: "var(--on-background)",
                fontFamily: "Inter, system-ui, sans-serif",
                fontSize: "13px",
                borderRadius: "12px",
                boxShadow: "0 20px 50px rgba(21, 28, 39, 0.08)",
              },
            }}
          />
          <NotificationPermissionBanner />
        </ThemeProvider>
```

- [ ] **Step 3: Verify lint and TypeScript**

```bash
cd frontend
npm run lint && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/NotificationPermissionBanner.tsx frontend/src/app/layout.tsx
git commit -m "feat: add NotificationPermissionBanner for FCM opt-in"
```

---

## Task 8: Create backend FCM push helper

**Files:**
- Create: `backend/app/services/fcm.py`

`firebase-admin` is already in `requirements.txt` and the app is already initialized in `firebase.py`. The admin SDK's `messaging` module gives us FCM send capability with no new dependencies.

- [ ] **Step 1: Create fcm.py**

Create `backend/app/services/fcm.py`:

```python
"""
FCM push notification helper.
Reads the FCM token for a user from Firestore fcm_tokens/{user_id}
and sends a push via firebase-admin messaging.
"""
from __future__ import annotations
import logging
from firebase_admin import messaging
from app.services.firebase import get_db

logger = logging.getLogger(__name__)


def send_push(user_id: str, title: str, body: str, data: dict[str, str] | None = None) -> bool:
    """
    Send a push notification to user_id.
    Returns True if sent successfully, False if no token or send failed.
    data values must all be strings (FCM requirement).
    """
    db = get_db()
    token_doc = db.collection("fcm_tokens").document(user_id).get()
    if not token_doc.exists:
        logger.info("No FCM token for user %s — skipping push", user_id)
        return False

    token = token_doc.to_dict().get("token")
    if not token:
        return False

    message = messaging.Message(
        notification=messaging.Notification(title=title, body=body),
        data=data or {},
        token=token,
        webpush=messaging.WebpushConfig(
            notification=messaging.WebpushNotification(
                icon="/icons/icon-192.png",
                badge="/icons/icon-192.png",
            ),
            fcm_options=messaging.WebpushFCMOptions(link="/"),
        ),
    )

    try:
        messaging.send(message)
        logger.info("Push sent to %s: %s", user_id, title)
        return True
    except Exception as e:
        logger.error("FCM send failed for %s: %s", user_id, e)
        return False
```

- [ ] **Step 2: Commit**

```bash
git add backend/app/services/fcm.py
git commit -m "feat: add FCM send_push helper"
```

---

## Task 9: Wire FCM pushes into orchestrator.py

**Files:**
- Modify: `backend/app/agents/orchestrator.py`

We add push calls at two points:
1. After critical violations are detected
2. After the plan is stored in Firestore

- [ ] **Step 1: Add the import at the top of orchestrator.py**

Add after the existing imports (after `import yaml`):

```python
from app.services.fcm import send_push
```

- [ ] **Step 2: Add push after critical violations are detected**

In `run_cycle()`, find the loop `for v in violations:` that writes to `audit_trail`. After the `yield _sse("violation_detected", ...)` line and before `yield _sse("tool_call", ..., "done")`, add a push for P1 violations:

```python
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
```

- [ ] **Step 3: Add push after plan is stored in Firestore**

Find the block that stores the plan and the `yield _sse("plan_ready", ...)` line. Add a push call right before that yield:

```python
    db.collection("plans").document(plan.id).set({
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
        data={"plan_id": plan.id, "action_count": str(action_count)},
    )

    yield _sse("plan_ready", {"plan_id": plan.id, "action_count": len(plan.proposed_actions)})
```

- [ ] **Step 4: Verify the file is syntactically valid**

```bash
cd backend
python -c "from app.agents.orchestrator import run_cycle; print('OK')"
```

Expected: `OK`

- [ ] **Step 5: Commit**

```bash
git add backend/app/agents/orchestrator.py
git commit -m "feat: send FCM push on plan_ready and P1 violations"
```

---

## Task 10: Add /api/notify/morning-briefing endpoint

**Files:**
- Modify: `backend/main.py`

- [ ] **Step 1: Add the endpoint to main.py**

Find the `# ─── Morning Briefing (ElevenLabs) ───` section in `main.py`. Add the following new endpoint **after** the existing `/api/morning-briefing` GET endpoint (after the `return Response(...)` block):

```python
# ─── Morning Briefing Notification (called by Cloud Scheduler) ───────────────

@app.post("/api/notify/morning-briefing")
async def notify_morning_briefing(user_id: str = "demo_user"):
    """
    Send a push notification that the morning briefing is ready.
    Called by GCP Cloud Scheduler at 8 AM daily.
    Does NOT generate audio — just sends the push.
    """
    sent = send_push(
        user_id,
        title="Good morning.",
        body="Your morning briefing is ready. Tap to hear today's status.",
        data={"type": "morning_briefing"},
    )
    return {"status": "sent" if sent else "no_token", "user_id": user_id}
```

- [ ] **Step 2: Add the send_push import at the top of main.py**

At the top of `main.py`, add after the existing service imports:

```python
from app.services.fcm import send_push
```

- [ ] **Step 3: Verify the app starts**

```bash
cd backend
python -c "import main; print('OK')"
```

Expected: `OK`

- [ ] **Step 4: Commit**

```bash
git add backend/main.py
git commit -m "feat: add /api/notify/morning-briefing endpoint for cron push"
```

---

## Task 11: Deploy and verify end-to-end

**Files:** None (deployment + manual verification)

- [ ] **Step 1: Deploy the frontend to Vercel**

```bash
cd frontend
npm run build
```

Then push to main (Vercel auto-deploys on push):

```bash
git push origin main
```

- [ ] **Step 2: Deploy the backend to Railway**

```bash
git push origin main
```

Railway auto-deploys from main. Check the Railway dashboard for a successful deploy.

- [ ] **Step 3: Test PWA installability**

On your phone, open the deployed Vercel URL in Chrome (Android) or Safari (iOS):
- **Android Chrome:** Look for "Add to Home Screen" in the browser menu or install banner
- **iOS Safari:** Tap the Share button → "Add to Home Screen"
- **Desktop Chrome:** Look for the install icon in the address bar

- [ ] **Step 4: Test notification permission flow**

1. Open the deployed PWA
2. The `NotificationPermissionBanner` should appear at the bottom
3. Click "Enable" — browser should prompt for notification permission
4. Grant permission
5. Verify in Firestore console that `fcm_tokens/demo_user` was created with a token

- [ ] **Step 5: Test a push notification manually**

Use the Railway backend URL to trigger a test push:

```bash
curl -X POST "https://declarelife-production.up.railway.app/api/notify/morning-briefing?user_id=demo_user"
```

Expected response: `{"status": "sent", "user_id": "demo_user"}`
Expected result: Push notification appears on your phone/browser.

- [ ] **Step 6: Test plan_ready push**

1. Open the PWA on your phone
2. Click "Run Agent Cycle"
3. When the cycle completes, a push notification "Plan Ready for Approval" should arrive

---

## Task 12: Set up GCP Cloud Scheduler for 8 AM briefing

**Files:** None (GCP Console configuration)

- [ ] **Step 1: Create a GCP project (or use existing)**

If you don't have a GCP project, create one at [https://console.cloud.google.com](https://console.cloud.google.com). The free tier includes 3 Cloud Scheduler jobs at no cost.

- [ ] **Step 2: Enable the Cloud Scheduler API**

In GCP Console:
1. Go to **APIs & Services → Library**
2. Search for "Cloud Scheduler"
3. Click **Enable**

- [ ] **Step 3: Create the cron job**

In GCP Console → **Cloud Scheduler → Create Job**:

| Field | Value |
|---|---|
| Name | `declare-life-morning-briefing` |
| Region | `us-east1` (or closest to you) |
| Frequency | `0 8 * * *` |
| Timezone | Your local timezone (e.g., `America/New_York`) |
| Target type | `HTTP` |
| URL | `https://declarelife-production.up.railway.app/api/notify/morning-briefing?user_id=demo_user` |
| HTTP method | `POST` |
| Body | (leave empty) |
| Auth header | `None` (the endpoint has no auth requirement) |

Click **Create**.

- [ ] **Step 4: Test the job manually**

In GCP Console → Cloud Scheduler → click **Force Run** on the job.

Expected: Railway logs show the POST hit, and a push notification arrives on your phone.

- [ ] **Step 5: Commit any remaining files**

```bash
git status
git add -A
git commit -m "feat: PWA + FCM push notifications complete"
```

---

## Notes on iOS Limitations

- iOS Safari requires the PWA to be **installed to the home screen** before push notifications work. Web push on iOS 16.4+ requires:
  1. User visits the site in Safari
  2. User taps Share → Add to Home Screen
  3. User opens the installed PWA (from home screen icon, NOT Safari)
  4. Only then will the notification permission prompt appear

- iOS does not support the `actions` field on notifications (action buttons). The service worker code handles this gracefully — if `plan_id` data is present it adds an action, but iOS will simply show the notification without the button.

- Android Chrome and desktop Chrome support full Web Push including notification actions.
