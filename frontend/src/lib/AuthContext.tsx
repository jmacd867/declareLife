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

<<<<<<< HEAD
// ─── Default manifest (mirrors seed_demo_data.py) ────────────────────────────
=======
// ─── Default manifest (mirrors seed_demo_data.py) ───────────────────────────
>>>>>>> 5ef177be3b90c76d6823fe1754fed1bc1082fd1d

const DEFAULT_MANIFEST_YAML = `life:
  sleep:
    minimum_hours: 7.0
    bedtime: "23:00"
  schedule:
    no_meetings_before: "10:00"
    max_meetings_per_day: 4
    deep_work_hours: 2.0
    deep_work_preference: morning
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
<<<<<<< HEAD
  { key: "sleep",            label: "Sleep Duration",      desired: "≥ 7h",       actual: "5.8h avg (last 3 nights)", status: "violation" },
  { key: "meetings",         label: "No Early Meetings",   desired: "after 10:00", actual: "8:30am booked Tuesday",   status: "violation" },
  { key: "gym",              label: "Gym Sessions",        desired: "3× / week",  actual: "1× this week",            status: "violation" },
  { key: "deep_work",        label: "Deep Work Blocks",    desired: "2h / day",   actual: "0h blocked",              status: "violation" },
  { key: "meetings_per_day", label: "Max Meetings / Day",  desired: "≤ 4",        actual: "5 on Thursday",           status: "warning"   },
];

// ─── Provider ─────────────────────────────────────────────────────────────────
=======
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
>>>>>>> 5ef177be3b90c76d6823fe1754fed1bc1082fd1d

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setLoading(false);

      if (!u) return;

      const now = new Date().toISOString();

<<<<<<< HEAD
      // 1. Upsert profile in users/{uid} — always keep in sync
=======
      // 1. Upsert profile in users/{uid}
>>>>>>> 5ef177be3b90c76d6823fe1754fed1bc1082fd1d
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

<<<<<<< HEAD
      // 2. Seed manifests/{uid} on first sign-in only
=======
      // 2. Seed manifests/{uid} only on first sign-in
>>>>>>> 5ef177be3b90c76d6823fe1754fed1bc1082fd1d
      const manifestRef = doc(db, "manifests", u.uid);
      const manifestSnap = await getDoc(manifestRef);
      if (!manifestSnap.exists()) {
        await setDoc(manifestRef, {
<<<<<<< HEAD
          userId: u.uid,
          displayName: u.displayName,
          email: u.email,
=======
>>>>>>> 5ef177be3b90c76d6823fe1754fed1bc1082fd1d
          yaml: DEFAULT_MANIFEST_YAML,
          parsed: DEFAULT_MANIFEST_PARSED,
          updated_at: now,
        });
      }

<<<<<<< HEAD
      // 3. Seed current_state/{uid} on first sign-in only
=======
      // 3. Seed current_state/{uid} only on first sign-in
>>>>>>> 5ef177be3b90c76d6823fe1754fed1bc1082fd1d
      const stateRef = doc(db, "current_state", u.uid);
      const stateSnap = await getDoc(stateRef);
      if (!stateSnap.exists()) {
        await setDoc(stateRef, {
          userId: u.uid,
<<<<<<< HEAD
          displayName: u.displayName,
          email: u.email,
=======
>>>>>>> 5ef177be3b90c76d6823fe1754fed1bc1082fd1d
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
