"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, setDoc, getDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextValue>({ user: null, loading: true });

// ─── Default manifest (mirrors seed_demo_data.py) ───────────────────────────

const DEFAULT_MANIFEST_YAML = `life:
  sleep:
    minimum_hours: 7.0
    bedtime: "23:00"
  schedule:
    no_meetings_before: "10:00"
    max_meetings_per_day: 4
    deep_work_hours: 2.0
    deep_work_preference: morning
    weekday:
      no_meetings_before: "10:00"
      max_meetings_per_day: 4
    weekend:
      no_meetings_before: "12:00"
      max_meetings_per_day: 2
      no_meetings: false
    auto_respond: false  # if true, agent sends replies without asking you first
  fitness:
    gym_sessions_per_week: 3
    preferred_days: [tuesday, thursday, saturday]
  focus:
    notification_blackout: true
    pomodoro_blocks: true
`;

const DEFAULT_MANIFEST_PARSED = {
  life: {
    sleep: { minimum_hours: 7.0, bedtime: "23:00" },
    schedule: {
      no_meetings_before: "10:00",
      max_meetings_per_day: 4,
      deep_work_hours: 2.0,
      deep_work_preference: "morning",
    },
    fitness: {
      gym_sessions_per_week: 3,
      preferred_days: ["tuesday", "thursday", "saturday"],
      gym_keywords: [
        "gym", "lift", "legs", "upper", "lower", "push", "pull",
        "workout", "weights", "crossfit", "strength", "cardio",
      ],
    },
    focus: { notification_blackout: true, pomodoro_blocks: true },
  },
};

const DEFAULT_CONSTRAINTS = [
  {
    key: "sleep",
    label: "Sleep Duration",
    desired: "≥ 7h",
    actual: "5.8h avg (last 3 nights)",
    status: "violation",
  },
  {
    key: "meetings",
    label: "No Early Meetings",
    desired: "after 10:00",
    actual: "8:30am booked Tuesday",
    status: "violation",
  },
  {
    key: "gym",
    label: "Gym Sessions",
    desired: "3× / week",
    actual: "1× this week",
    status: "violation",
  },
  {
    key: "deep_work",
    label: "Deep Work Blocks",
    desired: "2h / day",
    actual: "0h blocked",
    status: "violation",
  },
  {
    key: "meetings_per_day",
    label: "Max Meetings / Day",
    desired: "≤ 4",
    actual: "5 on Thursday",
    status: "warning",
  },
];

// ─── Provider ────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setLoading(false);

      if (!u) return;

      const now = new Date().toISOString();

      // 1. Upsert profile in users/{uid} — always keep in sync
      await setDoc(
        doc(db, "users", u.uid),
        {
          uid: u.uid,
          displayName: u.displayName,
          email: u.email,
          photoURL: u.photoURL,
          lastSignIn: serverTimestamp(),
        },
        { merge: true }
      );

      // 2. Seed manifests/{uid} on first sign-in only
      const manifestRef = doc(db, "manifests", u.uid);
      const manifestSnap = await getDoc(manifestRef);
      if (!manifestSnap.exists()) {
        await setDoc(manifestRef, {
          userId: u.uid,
          displayName: u.displayName,
          email: u.email,
          yaml: DEFAULT_MANIFEST_YAML,
          parsed: DEFAULT_MANIFEST_PARSED,
          updated_at: now,
        });
      }

      // 3. Seed current_state/{uid} on first sign-in only
      const stateRef = doc(db, "current_state", u.uid);
      const stateSnap = await getDoc(stateRef);
      if (!stateSnap.exists()) {
        await setDoc(stateRef, {
          userId: u.uid,
          displayName: u.displayName,
          email: u.email,
          constraints: DEFAULT_CONSTRAINTS,
          updated_at: now,
        });
      }
    });
    return unsub;
  }, []);

  return <AuthContext.Provider value={{ user, loading }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
