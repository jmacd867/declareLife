"use client";

import { useState, useEffect } from "react";
import { cn, confidenceColor } from "@/lib/utils";
import type { Plan, ProposedAction } from "@/lib/types";

interface Props {
  plan: Plan | null;
  onClose: () => void;
  onApplyAll: (planId: string) => Promise<void>;
  onApproveAction: (planId: string, actionId: string) => Promise<void>;
  onRejectAction: (planId: string, actionId: string) => Promise<void>;
}

export default function PlanApplyModal({
  plan,
  onClose,
  onApplyAll,
  onApproveAction,
  onRejectAction,
}: Props) {
  const [applying, setApplying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [actionStates, setActionStates] = useState<Record<string, "approved" | "rejected" | null>>({});

  // Prevent body scroll while modal is open
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  if (!plan) return null;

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

  const handleAction = async (action: ProposedAction, decision: "approved" | "rejected") => {
    setActionStates((prev) => ({ ...prev, [action.id]: decision }));
    if (decision === "approved") {
      await onApproveAction(plan.id, action.id);
    } else {
      await onRejectAction(plan.id, action.id);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-on-surface/20 backdrop-blur-sm px-4 pb-[4.5rem] pt-4 md:p-5 md:pb-5">
      <div className="bg-surface-container-lowest rounded-3xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-ambient border border-outline-variant/20 animate-slide-up">
        {/* Header */}
        <div className="flex items-start justify-between px-5 md:px-8 py-5 md:py-6 border-b border-surface-container">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span
                className="material-symbols-outlined text-primary"
                style={{ fontSize: "20px" }}
              >
                bolt
              </span>
              <h2 className="text-lg font-bold tracking-tight text-on-surface">
                Remediation Plan Ready
              </h2>
            </div>
            <p className="text-sm text-on-surface-variant">
              {plan.violations.length} violation{plan.violations.length !== 1 ? "s" : ""} detected
              {" · "}
              {plan.proposed_actions.length} action{plan.proposed_actions.length !== 1 ? "s" : ""} proposed
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-on-surface-variant hover:text-on-surface transition-colors mt-0.5"
          >
            <span className="material-symbols-outlined" style={{ fontSize: "20px" }}>close</span>
          </button>
        </div>

        {/* Violations */}
        <div className="px-5 md:px-8 py-4 border-b border-surface-container bg-surface-container-low/50">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-3">
            Violations Detected
          </p>
          <div className="space-y-2">
            {plan.violations.map((v) => (
              <div key={v.id} className="flex items-center gap-2 text-xs">
                <span className="font-bold text-error bg-error-container px-1.5 py-0.5 rounded-full text-[10px]">
                  {v.severity}
                </span>
                <span className="text-on-surface-variant">{v.description}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Proposed actions */}
        <div className="flex-1 overflow-y-auto px-5 md:px-8 py-4 space-y-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-3">
            Proposed Actions
          </p>
          {plan.proposed_actions.map((action) => {
            const state = actionStates[action.id];
            return (
              <div
                key={action.id}
                className={cn(
                  "rounded-2xl p-4 border transition-all",
                  state === "approved"
                    ? "border-status-healthy-border bg-status-healthy-bg"
                    : state === "rejected"
                    ? "border-status-violation-border bg-status-violation-bg opacity-50"
                    : "border-outline-variant/20 bg-surface-container-lowest"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                      <span className="text-xs font-mono font-semibold text-secondary">
                        {action.tool_called}()
                      </span>
                      <span
                        className={cn(
                          "text-[10px] font-bold px-2 py-0.5 rounded-full",
                          action.impact === "high"
                            ? "bg-error-container text-on-error-container"
                            : "bg-primary-fixed text-on-primary-fixed-variant"
                        )}
                      >
                        {action.impact} impact
                      </span>
                      <span className={cn("text-[10px] font-semibold", confidenceColor(action.confidence))}>
                        {Math.round(action.confidence * 100)}% confidence
                      </span>
                    </div>
                    <p className="text-xs text-on-surface-variant leading-relaxed">{action.description}</p>
                  </div>

                  {!applying && !state && action.impact === "high" && (
                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => handleAction(action, "approved")}
                        className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-status-healthy-bg text-status-healthy-text border border-status-healthy-border hover:bg-green-100 transition"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => handleAction(action, "rejected")}
                        className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-status-violation-bg text-status-violation-text border border-status-violation-border hover:bg-red-100 transition"
                      >
                        Reject
                      </button>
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
