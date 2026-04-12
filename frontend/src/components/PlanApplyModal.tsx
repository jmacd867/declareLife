"use client";

import { useState, useEffect } from "react";
import { cn, confidenceColor } from "@/lib/utils";
import type { Plan, ProposedAction, Violation, CalendarEvent } from "@/lib/types";

interface Props {
  plan: Plan | null;
  calendarEvents?: CalendarEvent[];
  onClose: () => void;
  onApplyAll: (planId: string) => Promise<void>;
  onApproveAction: (planId: string, actionId: string) => Promise<void>;
  onRejectAction: (planId: string, actionId: string) => Promise<void>;
}

/** Extract a human-readable event/target name from tool_params */
function extractTarget(action: ProposedAction, violation: Violation | undefined): string | null {
  const p = action.tool_params as Record<string, unknown>;
  const title =
    (p.title as string) ||
    (p.event_title as string) ||
    (p.event_name as string) ||
    (p.name as string) ||
    null;
  if (title) return title;

  if (violation?.description) {
    const quoted = violation.description.match(/"([^"]+)"/);
    if (quoted) return quoted[1];
    const words = violation.description.split(" ");
    return words.slice(0, 6).join(" ") + (words.length > 6 ? "…" : "");
  }
  return null;
}

/** Format tool_params as readable key=value pairs, skipping internal/long fields */
function formatParams(params: Record<string, unknown>): { key: string; value: string }[] {
  const skip = new Set(["event_id", "id", "user_id", "userId"]);
  return Object.entries(params)
    .filter(([k, v]) => !skip.has(k) && v !== null && v !== undefined && v !== "")
    .map(([k, v]) => ({ key: k.replace(/_/g, " "), value: String(v) }));
}

/** Group key: same tool + same target = recurring instances */
function groupKey(action: ProposedAction, target: string | null): string {
  return `${action.tool_called}::${target ?? action.violation_id}`;
}

interface ActionGroup {
  key: string;
  actions: ProposedAction[];
  target: string | null;
  violation: Violation | undefined;
}

/** Check if a proposed new_start_time conflicts with any existing calendar event on the same day */
function findConflict(params: Record<string, unknown>, calendarEvents: CalendarEvent[]): CalendarEvent | null {
  const newStart = params.new_start_time as string | undefined;
  const newEnd = params.new_end_time as string | undefined;
  if (!newStart) return null;

  const toMins = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };

  const startMins = toMins(newStart);
  const endMins = newEnd ? toMins(newEnd) : startMins + 60;

  for (const ev of calendarEvents) {
    const evStart = toMins(ev.start_time);
    const evEnd = toMins(ev.end_time);
    if (startMins < evEnd && endMins > evStart) return ev;
  }
  return null;
}

export default function PlanApplyModal({
  plan,
  calendarEvents = [],
  onClose,
  onApplyAll,
  onApproveAction,
  onRejectAction,
}: Props) {
  const [applying, setApplying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [actionStates, setActionStates] = useState<Record<string, "approved" | "rejected" | null>>({});
  const [violationsOpen, setViolationsOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const toggleGroup = (key: string) =>
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  // Auto-close after 1s when every action has been approved or rejected
  useEffect(() => {
    if (!plan || applying) return;
    const allDecided =
      plan.proposed_actions.length > 0 &&
      plan.proposed_actions.every((a) => actionStates[a.id] != null);
    if (!allDecided) return;
    const timer = setTimeout(onClose, 1000);
    return () => clearTimeout(timer);
  }, [actionStates, plan, applying, onClose]);

  if (!plan) return null;

  const violationById = Object.fromEntries(plan.violations.map((v) => [v.id, v]));

  // Build groups — preserve insertion order so the first occurrence determines the group card position
  const groupMap = new Map<string, ActionGroup>();
  for (const action of plan.proposed_actions) {
    const violation = violationById[action.violation_id];
    const target = extractTarget(action, violation);
    const key = groupKey(action, target);
    if (!groupMap.has(key)) {
      groupMap.set(key, { key, actions: [], target, violation });
    }
    groupMap.get(key)!.actions.push(action);
  }
  const groups = Array.from(groupMap.values());

  /** Apply a decision to every action in a group */
  const handleGroupDecision = async (group: ActionGroup, decision: "approved" | "rejected") => {
    // Optimistically mark all in the group
    setActionStates((prev) => {
      const next = { ...prev };
      for (const a of group.actions) next[a.id] = decision;
      return next;
    });
    // Fire API calls for each
    await Promise.all(
      group.actions.map((a) =>
        decision === "approved"
          ? onApproveAction(plan.id, a.id)
          : onRejectAction(plan.id, a.id)
      )
    );
  };

  /** Group state: approved if all approved, rejected if all rejected, null otherwise */
  function groupState(group: ActionGroup): "approved" | "rejected" | null {
    const states = group.actions.map((a) => actionStates[a.id] ?? null);
    if (states.every((s) => s === "approved")) return "approved";
    if (states.every((s) => s === "rejected")) return "rejected";
    return null;
  }

  const handleApplyAll = async () => {
    setApplying(true);
    const total = plan.proposed_actions.length;
    for (let i = 0; i < total; i++) {
      await new Promise((r) => setTimeout(r, 400));
      setProgress(Math.round(((i + 1) / total) * 100));
    }
    await onApplyAll(plan.id);
    setApplying(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-on-surface/20 backdrop-blur-sm px-4 pb-[4.5rem] pt-4 md:p-5 md:pb-5">
      <div className="bg-surface-container-lowest rounded-3xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-ambient border border-outline-variant/20 animate-slide-up">

        {/* Header */}
        <div className="flex items-start justify-between px-5 md:px-8 py-5 md:py-6 border-b border-surface-container">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="material-symbols-outlined text-primary" style={{ fontSize: "20px" }}>bolt</span>
              <h2 className="text-lg font-bold tracking-tight text-on-surface">Remediation Plan Ready</h2>
            </div>
            <p className="text-sm text-on-surface-variant">
              {plan.violations.length} violation{plan.violations.length !== 1 ? "s" : ""} detected
              {" · "}
              {groups.length} action{groups.length !== 1 ? "s" : ""} proposed
              {groups.length < plan.proposed_actions.length && (
                <span className="text-on-surface-variant/60">
                  {" "}({plan.proposed_actions.length} total)
                </span>
              )}
            </p>
          </div>
          <button onClick={onClose} className="text-on-surface-variant hover:text-on-surface transition-colors mt-0.5">
            <span className="material-symbols-outlined" style={{ fontSize: "20px" }}>close</span>
          </button>
        </div>

        {/* Violations — collapsible */}
        <div className="border-b border-surface-container bg-surface-container-low/50">
          <button
            onClick={() => setViolationsOpen((o) => !o)}
            className="w-full flex items-center justify-between px-5 md:px-8 py-3 text-left"
          >
            <span className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
              Violations Detected
            </span>
            <span
              className="material-symbols-outlined text-on-surface-variant transition-transform duration-200"
              style={{ fontSize: "16px", transform: violationsOpen ? "rotate(180deg)" : "rotate(0deg)" }}
            >
              expand_more
            </span>
          </button>
          {violationsOpen && (
            <div className="px-5 md:px-8 pb-4 space-y-2">
              {plan.violations.map((v) => (
                <div key={v.id} className="flex items-start gap-2 text-xs">
                  <span className="font-bold text-error bg-error-container px-1.5 py-0.5 rounded-full text-[10px] shrink-0 mt-0.5">
                    {v.severity}
                  </span>
                  <span className="text-on-surface-variant leading-relaxed">{v.description}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Proposed actions — grouped */}
        <div className="flex-1 overflow-y-auto px-5 md:px-8 py-4 space-y-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-3">
            Proposed Actions
          </p>
          {groups.map((group) => {
            const state = groupState(group);
            const isRecurring = group.actions.length > 1;
            const params = formatParams(group.actions[0].tool_params as Record<string, unknown>);
            const action0 = group.actions[0];

            return (
              <div
                key={group.key}
                className={cn(
                  "rounded-2xl p-4 border transition-all",
                  state === "approved"
                    ? "border-status-healthy-border bg-status-healthy-bg"
                    : state === "rejected"
                    ? "border-status-violation-border bg-status-violation-bg opacity-50"
                    : "border-outline-variant/20 bg-surface-container-lowest"
                )}
              >
                <div className="flex flex-col gap-2.5">
                  {/* Tool name + badges */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-semibold text-secondary">
                      {action0.tool_called}()
                    </span>
                    <span
                      className={cn(
                        "text-[10px] font-bold px-2 py-0.5 rounded-full",
                        action0.impact === "high"
                          ? "bg-error-container text-on-error-container"
                          : "bg-primary-fixed text-on-primary-fixed-variant"
                      )}
                    >
                      {action0.impact} impact
                    </span>
                    <span className={cn("text-[10px] font-semibold", confidenceColor(action0.confidence))}>
                      {Math.round(action0.confidence * 100)}% confidence
                    </span>
                    {isRecurring && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-secondary-fixed/40 text-on-secondary-fixed-variant">
                        ×{group.actions.length} recurring
                      </span>
                    )}
                  </div>

                  {/* Target event */}
                  {group.target && (
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: "13px" }}>
                        event
                      </span>
                      <span className="text-xs font-semibold text-on-surface truncate">{group.target}</span>
                    </div>
                  )}

                  {/* Params */}
                  {params.length > 0 && (
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {params.map(({ key, value }) => (
                        <span key={key} className="text-[10px] text-on-surface-variant">
                          <span className="font-semibold">{key}:</span> {value}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Description */}
                  <p className="text-xs text-on-surface-variant leading-relaxed">{action0.description}</p>

                  {/* Recurring instances dropdown */}
                  {isRecurring && (
                    <div>
                      <button
                        onClick={() => toggleGroup(group.key)}
                        className="flex items-center gap-1 text-[10px] text-on-surface-variant hover:text-on-surface transition-colors"
                      >
                        <span
                          className="material-symbols-outlined transition-transform duration-200"
                          style={{ fontSize: "13px", transform: expandedGroups[group.key] ? "rotate(180deg)" : "rotate(0deg)" }}
                        >
                          expand_more
                        </span>
                        {expandedGroups[group.key] ? "Hide" : "Show"} all {group.actions.length} instances
                      </button>
                      {expandedGroups[group.key] && (
                        <div className="mt-2 space-y-2 pl-2 border-l-2 border-outline-variant/30">
                          {group.actions.map((a, i) => {
                            const ap = formatParams(a.tool_params as Record<string, unknown>);
                            const aViolation = violationById[a.violation_id];
                            const aTarget = extractTarget(a, aViolation);
                            const conflict = findConflict(a.tool_params as Record<string, unknown>, calendarEvents);
                            return (
                              <div key={a.id} className="text-[10px] text-on-surface-variant space-y-0.5">
                                {/* Instance title */}
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-on-surface">#{i + 1}</span>
                                  {aTarget && (
                                    <span className="font-semibold text-on-surface">{aTarget}</span>
                                  )}
                                </div>
                                {/* Params */}
                                <div className="flex flex-wrap gap-x-3 gap-y-0.5 pl-3">
                                  {ap.map(({ key, value }) => (
                                    <span key={key}>
                                      <span className="font-semibold">{key}:</span> {value}
                                    </span>
                                  ))}
                                </div>
                                {/* Conflict warning */}
                                {conflict && (
                                  <div className="flex items-center gap-1 pl-3 text-status-warning font-semibold">
                                    <span className="material-symbols-outlined" style={{ fontSize: "11px" }}>warning</span>
                                    Conflicts with "{conflict.title}" ({conflict.start_time}–{conflict.end_time})
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Approve / Reject */}
                  {!applying && !state && (
                    <div className="flex gap-2 pt-0.5">
                      <button
                        onClick={() => handleGroupDecision(group, "approved")}
                        className="flex-1 text-[11px] font-semibold px-3 py-2 rounded-lg bg-status-healthy-bg text-status-healthy-text border border-status-healthy-border hover:opacity-80 transition"
                      >
                        Approve{isRecurring ? ` All ${group.actions.length}` : ""}
                      </button>
                      <button
                        onClick={() => handleGroupDecision(group, "rejected")}
                        className="flex-1 text-[11px] font-semibold px-3 py-2 rounded-lg bg-status-violation-bg text-status-violation-text border border-status-violation-border hover:opacity-80 transition"
                      >
                        Reject{isRecurring ? ` All ${group.actions.length}` : ""}
                      </button>
                    </div>
                  )}

                  {/* State badge */}
                  {state && (
                    <div className={cn(
                      "text-[10px] font-bold uppercase tracking-widest text-center py-1 rounded-lg",
                      state === "approved" ? "text-status-healthy-text" : "text-status-violation-text"
                    )}>
                      {state === "approved"
                        ? `✓ Approved${isRecurring ? ` (${group.actions.length} instances)` : ""}`
                        : `✗ Rejected${isRecurring ? ` (${group.actions.length} instances)` : ""}`}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Progress bar */}
        {applying && (
          <div className="px-5 md:px-8 py-3 border-t border-surface-container">
            <div className="w-full bg-surface-container rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-primary h-1.5 rounded-full transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-[11px] text-on-surface-variant text-right mt-1.5">
              Applying... {progress}%
            </p>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between px-5 md:px-8 py-4 md:py-5 border-t border-surface-container">
          <button
            onClick={onClose}
            disabled={applying}
            className="text-sm text-on-surface-variant hover:text-on-surface transition-colors disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            onClick={handleApplyAll}
            disabled={applying}
            className={cn(
              "flex items-center gap-2 text-sm font-semibold rounded-full px-6 py-2.5 transition-all duration-200 tracking-wide select-none",
              applying
                ? "bg-surface-container text-on-surface-variant cursor-default"
                : "bg-on-surface text-background hover:opacity-80 active:scale-[0.97]"
            )}
          >
            {applying ? (
              <>
                <svg className="animate-spin h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="14 42" />
                </svg>
                Applying…
              </>
            ) : (
              <>
                Apply All
                <span className="material-symbols-outlined" style={{ fontSize: "16px" }}>bolt</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
