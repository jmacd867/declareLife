"use client";

import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import type { IncomingInvite } from "@/lib/types";

interface Props {
  invite: IncomingInvite | null;
  planId: string | null;
  onDismiss: () => void;
  onApprove: (planId: string, actionId: string) => Promise<void>;
  onReject: (planId: string, actionId: string) => Promise<void>;
  proposedActionId?: string | null;
  proposedMessage?: string | null;
}

const FADE_DELAY_MS = 2000;

export default function IncomingInviteToast({
  invite,
  planId,
  onDismiss,
  onApprove,
  onReject,
  proposedActionId,
  proposedMessage,
}: Props) {
  const [deciding, setDeciding] = useState<"accepting" | "rejecting" | null>(null);
  const [decided, setDecided] = useState<"accepted" | "rejected" | null>(null);
  const [fading, setFading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  // Auto-dismiss after decision
  useEffect(() => {
    if (!decided) return;
    const fadeTimer = setTimeout(() => setFading(true), FADE_DELAY_MS);
    const dismissTimer = setTimeout(() => onDismiss(), FADE_DELAY_MS + 500);
    return () => { clearTimeout(fadeTimer); clearTimeout(dismissTimer); };
  }, [decided, onDismiss]);

  if (!invite) return null;

  const isEvaluating = invite.status === "pending";
  const needsDecision = invite.status === "pending_human_decision";
  const isDeclined = invite.status === "declined";
  const isAccepted = invite.status === "accepted";

  // Is the agent proposing to decline (violation) or accept (compliant)?
  const agentIsProposingDecline = proposedMessage && proposedMessage.toLowerCase().includes("declin");
  const isViolation = (invite as IncomingInvite & { violation?: boolean }).violation
    || agentIsProposingDecline;

  const handleAccept = async () => {
    console.log("[InviteToast] accept clicked — planId:", planId, "actionId:", proposedActionId);
    if (!planId || !proposedActionId) return;
    setDeciding("accepting");
    await onApprove(planId, proposedActionId);
    setDecided("accepted");
    setDeciding(null);
  };

  const handleReject = async () => {
    console.log("[InviteToast] reject clicked — planId:", planId, "actionId:", proposedActionId);
    if (!planId || !proposedActionId) return;
    setDeciding("rejecting");
    await onReject(planId, proposedActionId);
    setDecided("rejected");
    setDeciding(null);
  };

  return (
    <div
      className={cn(
        "fixed top-4 left-4 right-4 md:top-6 md:right-6 md:left-auto md:w-[420px] z-[60]",
        "transition-all duration-500",
        fading ? "opacity-0 translate-y-2 pointer-events-none" : "opacity-100 translate-y-0 animate-slide-up"
      )}
    >
      <div className="glass-panel rounded-3xl p-6 border border-outline-variant/20 shadow-ambient">

        {/* Header */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-status-warning" style={{ fontSize: "18px" }}>
              mail
            </span>
            <span className="text-xs font-bold uppercase tracking-widest text-status-warning">
              Incoming Invite
            </span>
          </div>
          <button onClick={onDismiss} className="text-on-surface-variant hover:text-on-surface transition-colors">
            <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>close</span>
          </button>
        </div>

        {/* Invite details */}
        <p className="text-sm font-semibold text-on-surface mb-0.5">{invite.title}</p>
        <p className="text-xs text-on-surface-variant mb-4">
          {invite.date ? `${invite.date} · ` : ""}
          {invite.start_time}{invite.end_time ? `–${invite.end_time}` : ""} · from {invite.organizer}
        </p>

        {/* Evaluating */}
        {isEvaluating && (
          <div className="rounded-2xl p-4 border border-outline-variant/20 bg-surface-container-low">
            <div className="flex items-center gap-2 text-xs font-medium text-secondary">
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-secondary" />
              </span>
              Agent evaluating against manifest...
            </div>
          </div>
        )}

        {/* Auto-declined by agent (no human action needed) */}
        {isDeclined && (
          <div className="rounded-2xl p-4 border border-status-violation-border bg-status-violation-bg space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-status-violation">
              <span className="material-symbols-outlined" style={{ fontSize: "14px" }}>cancel</span>
              Auto-declined by agent
            </div>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              {invite.decline_reason ?? "Declined — violates manifest schedule policy."}
            </p>
          </div>
        )}

        {/* Already accepted in Firestore */}
        {isAccepted && (
          <div className="rounded-2xl p-4 border border-status-healthy-border bg-status-healthy-bg">
            <div className="flex items-center gap-2 text-xs font-bold text-status-healthy-text">
              <span className="material-symbols-outlined" style={{ fontSize: "14px" }}>check_circle</span>
              Accepted — added to your calendar
            </div>
          </div>
        )}

        {/* Post-decision confirmation states */}
        {decided === "accepted" && (
          <div className="rounded-2xl p-4 border border-status-healthy-border bg-status-healthy-bg">
            <div className="flex items-center gap-2 text-xs font-bold text-status-healthy-text">
              <span className="material-symbols-outlined" style={{ fontSize: "14px" }}>check_circle</span>
              {isViolation ? "Agent response overridden — meeting accepted and added to calendar" : "Meeting accepted — added to your calendar"}
            </div>
          </div>
        )}

        {decided === "rejected" && (
          <div className="rounded-2xl p-4 border border-status-violation-border bg-status-violation-bg">
            <div className="flex items-center gap-2 text-xs font-bold text-status-violation">
              <span className="material-symbols-outlined" style={{ fontSize: "14px" }}>cancel</span>
              {isViolation ? "Agent's decline confirmed — meeting declined" : "Meeting declined"}
            </div>
          </div>
        )}

        {/* Needs human decision */}
        {needsDecision && !decided && (
          <div className="space-y-3">
            {/* Agent's proposed message */}
            {proposedMessage && (
              <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low overflow-hidden">
                <button
                  onClick={() => setShowPreview((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 text-xs font-semibold text-on-surface-variant hover:text-on-surface transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined" style={{ fontSize: "14px" }}>smart_toy</span>
                    {isViolation ? "Agent's proposed decline message" : "Agent's proposed accept message"}
                  </span>
                  <span className="material-symbols-outlined" style={{ fontSize: "14px" }}>
                    {showPreview ? "expand_less" : "expand_more"}
                  </span>
                </button>
                {showPreview && (
                  <div className="px-4 pb-4">
                    <p className="text-xs text-on-surface-variant leading-relaxed italic border-l-2 border-primary/30 pl-3">
                      &ldquo;{proposedMessage}&rdquo;
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Buttons — labels depend on whether agent is proposing decline or accept */}
            <div className="flex gap-2">
              {isViolation ? (
                // Agent wants to decline — user can override (accept) or confirm (decline)
                <>
                  <button
                    onClick={handleAccept}
                    disabled={!!deciding}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl border transition-all",
                      "border-outline-variant/30 bg-surface-container text-on-surface-variant hover:opacity-80",
                      deciding && "opacity-50 cursor-not-allowed"
                    )}
                  >
                    {deciding === "accepting" ? <span className="animate-pulse">Accepting...</span> : (
                      <><span className="material-symbols-outlined" style={{ fontSize: "14px" }}>event_available</span>Accept anyway</>
                    )}
                  </button>
                  <button
                    onClick={handleReject}
                    disabled={!!deciding}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl border transition-all",
                      "border-status-violation-border bg-status-violation-bg text-status-violation hover:opacity-80",
                      deciding && "opacity-50 cursor-not-allowed"
                    )}
                  >
                    {deciding === "rejecting" ? <span className="animate-pulse">Declining...</span> : (
                      <><span className="material-symbols-outlined" style={{ fontSize: "14px" }}>cancel</span>Confirm decline</>
                    )}
                  </button>
                </>
              ) : (
                // Agent wants to accept — user can decline or confirm accept
                <>
                  <button
                    onClick={handleReject}
                    disabled={!!deciding}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl border transition-all",
                      "border-outline-variant/30 bg-surface-container text-on-surface-variant hover:opacity-80",
                      deciding && "opacity-50 cursor-not-allowed"
                    )}
                  >
                    {deciding === "rejecting" ? <span className="animate-pulse">Declining...</span> : (
                      <><span className="material-symbols-outlined" style={{ fontSize: "14px" }}>cancel</span>Decline</>
                    )}
                  </button>
                  <button
                    onClick={handleAccept}
                    disabled={!!deciding}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl border transition-all",
                      "border-status-healthy-border bg-status-healthy-bg text-status-healthy-text hover:opacity-80",
                      deciding && "opacity-50 cursor-not-allowed"
                    )}
                  >
                    {deciding === "accepting" ? <span className="animate-pulse">Accepting...</span> : (
                      <><span className="material-symbols-outlined" style={{ fontSize: "14px" }}>check_circle</span>Accept meeting</>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
