"use client";

import { useState, useEffect, useCallback } from "react";
import { collection, onSnapshot, query, orderBy, limit, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import ConstraintCard from "@/components/ConstraintCard";
import AgentFeed from "@/components/AgentFeed";
import PlanApplyModal from "@/components/PlanApplyModal";
import IncomingInviteToast from "@/components/IncomingInviteToast";
import type { ConstraintCard as ConstraintCardType, AuditEntry, Plan, IncomingInvite } from "@/lib/types";

const API = process.env.NEXT_PUBLIC_API_URL;
const USER_ID = "demo_user";

// Demo seed constraints — will be replaced by real Firestore data
const SEED_CONSTRAINTS: ConstraintCardType[] = [
  { key: "sleep", label: "Sleep Duration", desired: "≥ 7h", actual: "5.8h", status: "violation" },
  { key: "meetings", label: "No Early Meetings", desired: "after 10:00", actual: "8:30am booked", status: "violation" },
  { key: "gym", label: "Gym Sessions", desired: "3× / week", actual: "1× this week", status: "violation" },
  { key: "deep_work", label: "Deep Work Blocks", desired: "2h / day", actual: "0h blocked", status: "violation" },
  { key: "meetings_per_day", label: "Max Meetings / Day", desired: "≤ 4", actual: "5 on Thursday", status: "warning" },
];

export default function Dashboard() {
  const [constraints, setConstraints] = useState<ConstraintCardType[]>(SEED_CONSTRAINTS);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [activePlan, setActivePlan] = useState<Plan | null>(null);
  const [incomingInvite, setIncomingInvite] = useState<IncomingInvite | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [animatingCards, setAnimatingCards] = useState<Set<string>>(new Set());

  // Subscribe to audit trail
  useEffect(() => {
    const q = query(
      collection(db, "audit_trail"),
      where("userId", "==", USER_ID),
      orderBy("timestamp", "desc"),
      limit(50)
    );
    const unsub = onSnapshot(q, (snap) => {
      const entries = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditEntry));
      setAuditEntries(entries.reverse());
    });
    return unsub;
  }, []);

  // Subscribe to pending plans
  useEffect(() => {
    const q = query(
      collection(db, "plans"),
      where("userId", "==", USER_ID),
      where("status", "==", "pending_approval"),
      orderBy("created_at", "desc"),
      limit(1)
    );
    const unsub = onSnapshot(q, (snap) => {
      if (!snap.empty) {
        const doc = snap.docs[0];
        setActivePlan({ id: doc.id, ...doc.data() } as Plan);
      } else {
        setActivePlan(null);
      }
    });
    return unsub;
  }, []);

  // Subscribe to incoming invites
  useEffect(() => {
    const q = query(
      collection(db, "incoming_invites"),
      where("userId", "==", USER_ID),
      orderBy("received_at", "desc"),
      limit(1)
    );
    const unsub = onSnapshot(q, (snap) => {
      if (!snap.empty) {
        const doc = snap.docs[0];
        setIncomingInvite({ id: doc.id, ...doc.data() } as IncomingInvite);
      }
    });
    return unsub;
  }, []);

  // Subscribe to current_state for constraint cards
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "current_state"), (snap) => {
      if (!snap.empty) {
        const data = snap.docs[0].data();
        if (data.constraints) {
          setConstraints(data.constraints);
        }
      }
    });
    return unsub;
  }, []);

  const runAgentCycle = useCallback(async () => {
    setIsRunning(true);
    setIsStreaming(true);

    try {
      const source = new EventSource(`${API}/api/run-cycle?user_id=${USER_ID}`);

      source.addEventListener("tool_call", (e) => {
        const data = JSON.parse(e.data);
        console.log("tool_call", data);
      });

      source.addEventListener("violation_detected", (e) => {
        const data = JSON.parse(e.data);
        console.log("violation", data);
      });

      source.addEventListener("plan_ready", () => {
        source.close();
        setIsRunning(false);
        setIsStreaming(false);
        setLastRun(new Date().toLocaleTimeString());
      });

      source.addEventListener("error", () => {
        source.close();
        setIsRunning(false);
        setIsStreaming(false);
        setLastRun(new Date().toLocaleTimeString());
      });
    } catch (err) {
      console.error(err);
      setIsRunning(false);
      setIsStreaming(false);
    }
  }, []);

  const handleApplyAll = async (planId: string) => {
    const res = await fetch(`${API}/api/apply-plan/${planId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: USER_ID, approve_all: true }),
    });
    if (res.ok) {
      // Animate all cards to healthy
      const keys = constraints.map((c) => c.key);
      setAnimatingCards(new Set(keys));
      setTimeout(() => {
        setConstraints((prev) =>
          prev.map((c) => ({ ...c, status: "healthy" as const }))
        );
        setAnimatingCards(new Set());
      }, 600);
    }
  };

  const handleApproveAction = async (planId: string, actionId: string) => {
    await fetch(`${API}/api/apply-plan/${planId}/action/${actionId}`, {
      method: "POST",
      body: JSON.stringify({ decision: "approve" }),
    });
  };

  const handleRejectAction = async (planId: string, actionId: string) => {
    await fetch(`${API}/api/apply-plan/${planId}/action/${actionId}`, {
      method: "POST",
      body: JSON.stringify({ decision: "reject" }),
    });
  };

  const playMorningBriefing = async () => {
    const res = await fetch(`${API}/api/morning-briefing?user_id=${USER_ID}`);
    if (res.ok) {
      const { audio_url } = await res.json();
      if (audio_url) new Audio(audio_url).play();
    }
  };

  const [lastRun, setLastRun] = useState<string | null>(null);
  const violationCount = constraints.filter((c) => c.status === "violation").length;
  const healthyCount = constraints.filter((c) => c.status === "healthy").length;

  return (
    <div className="p-6 space-y-6">
      {/* Status bar */}
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-white">
            life infrastructure status
          </h1>
          <div className="flex items-center gap-4 text-xs text-gray-500">
            <span>
              <span className="text-green-accent font-bold">{healthyCount}</span> SLOs met
            </span>
            <span>
              <span className="text-red-accent font-bold">{violationCount}</span> violations
            </span>
            {lastRun && <span>last run: {lastRun}</span>}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={playMorningBriefing}
            className="text-xs border border-border text-gray-400 px-3 py-2 rounded-lg hover:border-amber-accent/40 hover:text-amber-accent transition"
          >
            ▶ morning briefing
          </button>
          <button
            onClick={runAgentCycle}
            disabled={isRunning}
            className="flex items-center gap-2 bg-green-accent text-black text-sm font-bold px-5 py-2 rounded-lg hover:bg-green-dim transition disabled:opacity-60"
          >
            {isRunning ? (
              <>
                <span className="w-2 h-2 rounded-full bg-black status-pulse" />
                running...
              </>
            ) : (
              "▶ run agent"
            )}
          </button>
        </div>
      </div>

      {/* Constraint grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {constraints.map((card) => (
          <ConstraintCard
            key={card.key}
            card={card}
            animating={animatingCards.has(card.key)}
          />
        ))}
      </div>

      {/* Agent feed */}
      <AgentFeed entries={auditEntries} isStreaming={isStreaming} />

      {/* Plan/Apply modal */}
      {activePlan && (
        <PlanApplyModal
          plan={activePlan}
          onClose={() => setActivePlan(null)}
          onApplyAll={handleApplyAll}
          onApproveAction={handleApproveAction}
          onRejectAction={handleRejectAction}
        />
      )}

      {/* Incoming invite toast */}
      <IncomingInviteToast
        invite={incomingInvite}
        onDismiss={() => setIncomingInvite(null)}
      />
    </div>
  );
}
