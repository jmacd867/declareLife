"use client";

import { useState } from "react";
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

  const impactBadge = (impact: "high" | "low") =>
    impact === "high"
      ? "bg-red-accent/10 text-red-accent border-red-accent/30"
      : "bg-blue-accent/10 text-blue-400 border-blue-400/30";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-surface border border-border rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl animate-slide-up">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <div className="text-sm font-bold text-white">
              terraform plan <span className="text-green-accent">—</span> remediation plan ready
            </div>
            <div className="text-xs text-gray-500 mt-0.5">
              {plan.violations.length} violations detected · {plan.proposed_actions.length} actions proposed
            </div>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white text-lg">
            ✕
          </button>
        </div>

        {/* Violations */}
        <div className="px-6 py-3 border-b border-border">
          <div className="text-[10px] text-gray-500 uppercase tracking-widest mb-2">
            violations detected
          </div>
          <div className="space-y-1">
            {plan.violations.map((v) => (
              <div key={v.id} className="flex items-center gap-2 text-xs">
                <span className="text-red-accent font-bold">[{v.severity}]</span>
                <span className="text-gray-400">{v.description}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex-1 overflow-y-auto px-6 py-3 space-y-2">
          <div className="text-[10px] text-gray-500 uppercase tracking-widest mb-2">
            proposed actions
          </div>
          {plan.proposed_actions.map((action) => {
            const state = actionStates[action.id];
            return (
              <div
                key={action.id}
                className={cn(
                  "border rounded-lg p-3 transition-all",
                  state === "approved"
                    ? "border-green-accent/40 bg-green-accent/5"
                    : state === "rejected"
                    ? "border-red-accent/40 bg-red-accent/5 opacity-50"
                    : "border-border bg-background"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-mono text-amber-accent">
                        {action.tool_called}()
                      </span>
                      <span
                        className={cn(
                          "text-[10px] border px-1.5 py-0.5 rounded",
                          impactBadge(action.impact)
                        )}
                      >
                        {action.impact} impact
                      </span>
                      <span className={cn("text-[10px]", confidenceColor(action.confidence))}>
                        {Math.round(action.confidence * 100)}% confidence
                      </span>
                    </div>
                    <div className="text-xs text-gray-300">{action.description}</div>
                  </div>
                  {!applying && !state && action.impact === "high" && (
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        onClick={() => handleAction(action, "approved")}
                        className="text-[10px] px-2 py-1 border border-green-accent/40 text-green-accent rounded hover:bg-green-accent/10 transition"
                      >
                        approve
                      </button>
                      <button
                        onClick={() => handleAction(action, "rejected")}
                        className="text-[10px] px-2 py-1 border border-red-accent/40 text-red-accent rounded hover:bg-red-accent/10 transition"
                      >
                        reject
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
          <div className="px-6 py-2">
            <div className="w-full bg-border rounded-full h-1">
              <div
                className="bg-green-accent h-1 rounded-full transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="text-[10px] text-gray-500 text-right mt-1">
              applying... {progress}%
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-border">
          <button
            onClick={onClose}
            className="text-sm text-gray-500 hover:text-white transition"
            disabled={applying}
          >
            cancel
          </button>
          <button
            onClick={handleApplyAll}
            disabled={applying}
            className="flex items-center gap-2 bg-green-accent text-black text-sm font-bold px-5 py-2 rounded-lg hover:bg-green-dim transition disabled:opacity-50"
          >
            {applying ? "applying..." : "terraform apply →"}
          </button>
        </div>
      </div>
    </div>
  );
}
