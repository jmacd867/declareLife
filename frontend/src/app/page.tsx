"use client";

import { useState, useEffect, useCallback } from "react";
import { collection, doc, onSnapshot, query, orderBy, limit, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { cn } from "@/lib/utils";
import ConstraintCard from "@/components/ConstraintCard";
import AgentFeed from "@/components/AgentFeed";
import PlanApplyModal from "@/components/PlanApplyModal";
import IncomingInviteToast from "@/components/IncomingInviteToast";
import type { ConstraintCard as ConstraintCardType, AuditEntry, Plan, IncomingInvite, CalendarEvent } from "@/lib/types";
import { useAuth } from "@/lib/AuthContext";

const _rawAPI = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const API = _rawAPI.startsWith("http") ? _rawAPI : `https://${_rawAPI}`;

type Mode = "demo" | "live";

const SEED_CONSTRAINTS: ConstraintCardType[] = [
  { key: "sleep", label: "Sleep Duration", desired: "≥ 7h", actual: "5.8h", status: "violation" },
  { key: "meetings", label: "No Early Meetings", desired: "after 10:00", actual: "8:30am booked", status: "violation" },
  { key: "gym", label: "Gym Sessions", desired: "3× / week", actual: "1× this week", status: "violation" },
  { key: "deep_work", label: "Deep Work Blocks", desired: "2h / day", actual: "0h blocked", status: "violation" },
  { key: "meetings_per_day", label: "Max Meetings / Day", desired: "≤ 4", actual: "5 on Thursday", status: "warning" },
];

export default function Dashboard() {
  const { user } = useAuth();

  // "mode" is what the user toggled; the actual userId for API calls is derived.
  const [mode, setMode] = useState<Mode>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("userMode") === "live" ? "live" : "demo";
    }
    return "demo";
  });

  // Live mode uses the Firebase-authenticated UID; Demo mode uses the mock user.
  const userId = mode === "demo" ? "demo_user" : (user?.uid ?? "");

  const switchMode = (m: Mode) => {
    localStorage.setItem("userMode", m);
    setMode(m);
  };
  const [constraints, setConstraints] = useState<ConstraintCardType[]>(SEED_CONSTRAINTS);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [activePlan, setActivePlan] = useState<Plan | null>(null);
  const [activeInvitePlan, setActiveInvitePlan] = useState<Plan | null>(null);
  const [incomingInvite, setIncomingInvite] = useState<IncomingInvite | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [animatingCards, setAnimatingCards] = useState<Set<string>>(new Set());
  const [googleConnected, setGoogleConnected] = useState<boolean | null>(null);
  const [briefingState, setBriefingState] = useState<"idle" | "loading" | "playing">("idle");
  const [modalOpen, setModalOpen] = useState(false);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);

  // Subscribe to audit trail — re-runs when userId changes
  useEffect(() => {
    const q = query(
      collection(db, "audit_trail"),
      where("userId", "==", userId),
      orderBy("timestamp", "desc"),
      limit(50)
    );
    const unsub = onSnapshot(q, (snap) => {
      const entries = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditEntry));
      setAuditEntries(entries.reverse());
    });
    return unsub;
  }, [userId]);

  // Subscribe to regular agent cycle plan (_current doc) — never invite plans
  useEffect(() => {
    const unsub = onSnapshot(doc(db, "plans", `${userId}_current`), (snap) => {
      if (snap.exists() && snap.data()?.status === "pending_approval") {
        const plan = { ...snap.data(), id: snap.id } as Plan;
        setActivePlan(plan);
        const seenKey = `seen_plan_${plan.id}_${plan.created_at}`;
        if (!localStorage.getItem(seenKey)) {
          localStorage.setItem(seenKey, "1");
          setModalOpen(true);
        }
      } else {
        setActivePlan(null);
        setModalOpen(false);
      }
    });
    return unsub;
  }, [userId]);

  // Subscribe to invite plan — derived from the incomingInvite doc id
  useEffect(() => {
    if (!incomingInvite?.id) {
      setActiveInvitePlan(null);
      return;
    }
    const invitePlanId = `${userId}_invite_${incomingInvite.id}`;
    const unsub = onSnapshot(doc(db, "plans", invitePlanId), (snap) => {
      if (snap.exists() && snap.data()?.status === "pending_approval") {
        setActiveInvitePlan({ ...snap.data(), id: snap.id } as Plan);
      } else {
        setActiveInvitePlan(null);
      }
    });
    return unsub;
  }, [userId, incomingInvite?.id]);

  // Subscribe to incoming invites — re-runs when userId changes
  useEffect(() => {
    const q = query(
      collection(db, "incoming_invites"),
      where("userId", "==", userId),
      orderBy("received_at", "desc"),
      limit(1)
    );
    const unsub = onSnapshot(q, (snap) => {
      if (!snap.empty) {
        const d = snap.docs[0];
        setIncomingInvite({ id: d.id, ...d.data() } as IncomingInvite);
      }
    });
    return unsub;
  }, [userId]);

  // Subscribe to current_state — uses doc() so it handles missing docs gracefully
  useEffect(() => {
    const unsub = onSnapshot(doc(db, "current_state", userId), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data.constraints) setConstraints(data.constraints);
      } else {
        // No state yet for this user (e.g. before first agent run in Live mode)
        setConstraints(mode === "demo" ? SEED_CONSTRAINTS : []);
      }
    });
    return unsub;
  }, [userId]);

  // Fetch calendar events for the current week — used by modal for conflict detection
  useEffect(() => {
    if (!userId) return;
    const today = new Date().toISOString().slice(0, 10);
    fetch(`${API}/api/calendar-events?user_id=${userId}&week_start=${today}`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data?.events) setCalendarEvents(data.events); })
      .catch(() => {});
  }, [userId]);

  // Check Google Calendar auth status when in Live mode with a real UID
  useEffect(() => {
    if (mode !== "live" || !userId) {
      setGoogleConnected(null);
      return;
    }
    setGoogleConnected(null);
    fetch(`${API}/api/auth/status/${userId}`)
      .then((r) => r.json())
      .then((d) => setGoogleConnected(d.google_connected))
      .catch(() => setGoogleConnected(false));
  }, [mode, userId]);

  const runAgentCycle = useCallback(async () => {
    setIsRunning(true);
    setIsStreaming(true);

    try {
      const source = new EventSource(`${API}/api/run-cycle?user_id=${userId}`);

      source.addEventListener("tool_call", (e) => {
        console.log("tool_call", JSON.parse(e.data));
      });

      source.addEventListener("violation_detected", (e) => {
        console.log("violation", JSON.parse(e.data));
      });

      source.addEventListener("plan_ready", () => {
        source.close();
        setIsRunning(false);
        setIsStreaming(false);
      });

      source.addEventListener("error", () => {
        source.close();
        setIsRunning(false);
        setIsStreaming(false);
      });
    } catch (err) {
      console.error(err);
      setIsRunning(false);
      setIsStreaming(false);
    }
  }, [userId]);

  const handleApplyAll = async (planId: string) => {
    const res = await fetch(`${API}/api/apply-plan/${planId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId, approve_all: true }),
    });
    if (res.ok) {
      const keys = constraints.map((c) => c.key);
      setAnimatingCards(new Set(keys));
      setTimeout(() => {
        setConstraints((prev) => prev.map((c) => ({ ...c, status: "healthy" as const })));
        setAnimatingCards(new Set());
      }, 600);
    }
  };

  const handleApproveAction = async (planId: string, actionId: string) => {
    await fetch(`${API}/api/apply-plan/${planId}/action/${actionId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "approve" }),
    });
  };

  const handleRejectAction = async (planId: string, actionId: string) => {
    await fetch(`${API}/api/apply-plan/${planId}/action/${actionId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "reject" }),
    });
  };

  const playMorningBriefing = async () => {
    if (briefingState !== "idle") return;
    setBriefingState("loading");

    try {
      const res = await fetch(`${API}/api/morning-briefing?user_id=${userId}`);
      if (!res.ok) throw new Error(`Server error: ${res.status}`);

      // Backend returns raw MP3 bytes — create a blob URL and play it
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);

      audio.onplay = () => setBriefingState("playing");
      audio.onended = () => {
        setBriefingState("idle");
        URL.revokeObjectURL(url);
      };
      audio.onerror = () => {
        setBriefingState("idle");
        URL.revokeObjectURL(url);
      };

      await audio.play();
    } catch (err) {
      console.error("Morning briefing failed:", err);
      setBriefingState("idle");
    }
  };

  const violationCount = constraints.filter((c) => c.status === "violation").length;
  const warningCount = constraints.filter((c) => c.status === "warning").length;
  const healthyCount = constraints.filter((c) => c.status === "healthy").length;
  const isAllHealthy = constraints.length > 0 && healthyCount === constraints.length;
  const deviations = constraints.filter((c) => c.status !== "healthy");

  return (
    <main className="pt-8 pb-16 px-4 md:px-12 min-h-screen">
      {/* Hero section */}
      <section className="mb-10 relative">
        <div className="max-w-2xl">
          <span className="text-xs font-bold uppercase tracking-widest text-primary mb-4 block">
            System Protocol: declare &#123; life &#125;
          </span>
          <h1 className="text-3xl md:text-5xl font-extrabold tracking-tighter text-on-surface mb-4 leading-none">
            {constraints.length === 0
              ? "Awaiting First Run."
              : isAllHealthy
              ? "Equilibrium Established."
              : violationCount > 0
              ? `${violationCount} Drift${violationCount !== 1 ? "s" : ""} Detected.`
              : "Minor Deviations."}
          </h1>
          <p className="text-base text-on-surface-variant leading-relaxed mb-8 max-w-xl">
            {constraints.length === 0
              ? "No state loaded yet. Run the agent cycle to collect current state."
              : isAllHealthy
              ? "Your life infrastructure is operating within all declared parameters."
              : `${healthyCount} of ${constraints.length} SLOs met. ${deviations.length} constraint${deviations.length !== 1 ? "s require" : " requires"} attention.`}
          </p>

          {/* Action buttons */}
          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={runAgentCycle}
              disabled={isRunning}
              className={cn(
                "flex items-center gap-2 text-sm font-semibold rounded-full px-5 py-2.5 transition-all duration-200 tracking-wide select-none",
                isRunning
                  ? "bg-surface-container text-on-surface-variant cursor-default"
                  : "bg-on-surface text-background hover:opacity-80 active:scale-[0.97]"
              )}
            >
              {isRunning ? (
                <>
                  <svg className="animate-spin h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="14 42" />
                  </svg>
                  Running…
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>bolt</span>
                  Run Agent Cycle
                </>
              )}
            </button>

            <button
              onClick={playMorningBriefing}
              disabled={briefingState !== "idle"}
              className="flex items-center gap-2 text-sm font-medium text-on-surface-variant bg-surface-container-high hover:bg-surface-container-highest px-5 py-3 rounded-xl transition-all disabled:opacity-60"
            >
              {briefingState === "loading" && (
                <>
                  <span className="flex h-2 w-2 relative">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-on-surface-variant opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-on-surface-variant" />
                  </span>
                  Generating...
                </>
              )}
              {briefingState === "playing" && (
                <>
                  <span className="material-symbols-outlined status-pulse" style={{ fontSize: "16px" }}>graphic_eq</span>
                  Playing...
                </>
              )}
              {briefingState === "idle" && (
                <>
                  <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>volume_up</span>
                  Morning Briefing
                </>
              )}
            </button>

            {/* Review Plan button — shown when a plan exists but modal is closed */}
            {activePlan && !modalOpen && (
              <button
                onClick={() => setModalOpen(true)}
                className="flex items-center gap-2 text-sm font-medium text-status-warning bg-surface-container-high hover:bg-surface-container-highest px-5 py-3 rounded-xl transition-all"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-status-warning status-pulse shrink-0" />
                Review Plan ({activePlan.proposed_actions?.length ?? 0})
              </button>
            )}

            {/* Demo / Live toggle */}
            <div className="flex items-center gap-1 bg-surface-container rounded-xl p-1 border border-outline-variant/20">
              <button
                onClick={() => switchMode("demo")}
                className={cn(
                  "text-xs font-semibold px-3 py-1.5 rounded-lg transition-all",
                  mode === "demo"
                    ? "bg-status-healthy-bg text-status-healthy-text shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                )}
              >
                Demo
              </button>
              <button
                onClick={() => switchMode("live")}
                className={cn(
                  "text-xs font-semibold px-3 py-1.5 rounded-lg transition-all",
                  mode === "live"
                    ? "bg-primary-fixed text-on-primary-fixed shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                )}
              >
                Live
              </button>
            </div>

            {/* Google Calendar status (Live mode only) */}
            {mode === "live" && userId && (
              <div className="flex items-center">
                {googleConnected === null ? (
                  <span className="text-xs text-on-surface-variant">Checking...</span>
                ) : googleConnected ? (
                  <span className="flex items-center gap-1 text-xs font-semibold text-status-healthy">
                    <span className="w-1.5 h-1.5 rounded-full bg-status-healthy" />
                    Connected
                  </span>
                ) : (
                  <a
                    href={`${API}/api/auth/google/start?user_id=${userId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-xs font-semibold text-status-warning hover:text-status-warning-text transition-colors"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-status-warning status-pulse" />
                    Authorize
                    <span className="material-symbols-outlined" style={{ fontSize: "11px" }}>open_in_new</span>
                  </a>
                )}
              </div>
            )}
          </div>

        </div>

        {/* Live monitoring card — hidden on mobile, floats on desktop */}
        <div className="hidden md:block absolute top-0 right-0 glass-panel p-6 rounded-3xl shadow-ambient border border-outline-variant/15 w-72">
          <div className="flex items-center justify-between mb-5">
            <span className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
              Live Monitoring
            </span>
            <span className="flex h-2.5 w-2.5 relative">
              {isStreaming && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
              )}
              <span
                className={cn(
                  "relative inline-flex rounded-full h-2.5 w-2.5",
                  isStreaming ? "bg-primary" : isAllHealthy ? "bg-status-healthy" : "bg-status-violation"
                )}
              />
            </span>
          </div>

          <div className="space-y-5">
            <div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-on-surface-variant">SLOs Met</span>
                <span className="font-bold text-on-surface">{healthyCount}/{constraints.length || "—"}</span>
              </div>
              <div className="h-1.5 w-full bg-surface-container rounded-full overflow-hidden">
                <div
                  className="h-full bg-status-healthy rounded-full transition-all duration-700"
                  style={{ width: constraints.length ? `${(healthyCount / constraints.length) * 100}%` : "0%" }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-on-surface-variant">Active Violations</span>
                <span className={cn("font-bold", violationCount > 0 ? "text-status-violation" : "text-status-healthy")}>
                  {violationCount}
                </span>
              </div>
              <div className="h-1.5 w-full bg-surface-container rounded-full overflow-hidden">
                <div
                  className="h-full bg-error rounded-full transition-all duration-700"
                  style={{ width: constraints.length ? `${(violationCount / constraints.length) * 100}%` : "0%" }}
                />
              </div>
            </div>

            {warningCount > 0 && (
              <div>
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-on-surface-variant">Warnings</span>
                  <span className="font-bold text-status-warning">{warningCount}</span>
                </div>
                <div className="h-1.5 w-full bg-surface-container rounded-full overflow-hidden">
                  <div
                    className="h-full bg-status-warning rounded-full transition-all duration-700"
                    style={{ width: `${(warningCount / constraints.length) * 100}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Empty state for user_1 before first run */}
      {constraints.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 border-2 border-dashed border-outline-variant/30 rounded-3xl">
          <span className="material-symbols-outlined text-4xl text-on-surface-variant/40 mb-4">
            manage_search
          </span>
          <p className="text-sm font-semibold text-on-surface-variant mb-1">No state loaded yet</p>
          <p className="text-xs text-on-surface-variant/60">
            Click &quot;Run Agent Cycle&quot; to collect current state for this user.
          </p>
        </div>
      ) : (
        /* Bento grid */
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* SLO status cards — full width on mobile, 8 cols on desktop */}
          <div className="md:col-span-8 bg-surface-container-lowest rounded-3xl p-6 md:p-8 border border-outline-variant/15 shadow-ambient">
            <div className="flex items-start justify-between mb-6">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-on-surface">SLO Status</h2>
                <p className="text-sm text-on-surface-variant mt-0.5">
                  Declared constraints vs. current reality
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {constraints.map((card) => (
                <ConstraintCard
                  key={card.key}
                  card={card}
                  animating={animatingCards.has(card.key)}
                />
              ))}
            </div>
          </div>

          {/* Right column — full width on mobile, 4 cols on desktop */}
          <div className="md:col-span-4 flex flex-col gap-6">
            {/* Deviations panel */}
            <div className="bg-surface-container-lowest rounded-3xl p-6 border border-outline-variant/15 shadow-ambient flex-1">
              <h3 className="text-base font-bold text-on-surface mb-5 flex items-center gap-2">
                <span className="material-symbols-outlined text-error" style={{ fontSize: "18px" }}>warning</span>
                Detected Deviations
              </h3>
              <div className="space-y-4">
                {deviations.length === 0 ? (
                  <p className="text-sm text-on-surface-variant">No deviations detected.</p>
                ) : (
                  deviations.map((c) => (
                    <div key={c.key} className="flex items-start gap-3">
                      <div
                        className={cn(
                          "w-2 h-2 rounded-full mt-1.5 shrink-0",
                          c.status === "violation" ? "bg-status-violation" : "bg-status-warning"
                        )}
                      />
                      <div>
                        <p className="text-sm font-semibold text-on-surface">{c.label}</p>
                        <p className="text-xs text-on-surface-variant mt-0.5">Actual: {c.actual}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
              {deviations.length > 0 && (
                <button
                  onClick={runAgentCycle}
                  disabled={isRunning}
                  className="w-full mt-6 py-2.5 rounded-xl bg-surface-container-high text-sm font-semibold text-on-surface hover:bg-surface-container-highest transition-all disabled:opacity-50"
                >
                  {isRunning ? "Running..." : "Analyze & Remediate"}
                </button>
              )}
            </div>

            {/* Oversight card */}
            <div className="bg-primary rounded-3xl p-6 relative overflow-hidden shadow-primary-glow">
              <div className="relative z-10">
                <p className="text-[10px] uppercase tracking-widest font-bold text-on-primary/60 mb-2">
                  Automated Oversight
                </p>
                <h4 className="text-base font-bold text-on-primary leading-snug mb-3">
                  {healthyCount} of {constraints.length} SLOs continuously enforced.
                </h4>
                <span className="material-symbols-outlined text-on-primary/30" style={{ fontSize: "40px" }}>
                  verified_user
                </span>
              </div>
              <div className="absolute -right-8 -bottom-8 w-36 h-36 bg-white/10 rounded-full blur-3xl" />
            </div>
          </div>

          {/* Agent feed — full width */}
          <div className="md:col-span-12">
            <AgentFeed entries={auditEntries} isStreaming={isStreaming} />
          </div>
        </div>
      )}

      {/* Plan/Apply modal */}
      {activePlan && modalOpen && (
        <PlanApplyModal
          plan={activePlan}
          calendarEvents={calendarEvents}
          onClose={() => setModalOpen(false)}
          onApplyAll={handleApplyAll}
          onApproveAction={handleApproveAction}
          onRejectAction={handleRejectAction}
        />
      )}

      {/* Incoming invite toast */}
      <IncomingInviteToast
        invite={incomingInvite}
        planId={activeInvitePlan?.id ?? null}
        proposedActionId={activeInvitePlan?.proposed_actions?.[0]?.id ?? null}
        proposedMessage={
          (activeInvitePlan?.proposed_actions?.[0]?.tool_params?.decline_message as string) ??
          activeInvitePlan?.proposed_actions?.[0]?.description ??
          null
        }
        onApprove={handleApproveAction}
        onReject={handleRejectAction}
        onDismiss={() => setIncomingInvite(null)}
      />
    </main>
  );
}
