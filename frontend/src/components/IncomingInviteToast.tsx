"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { IncomingInvite } from "@/lib/types";

interface Props {
  invite: IncomingInvite | null;
  onDismiss: () => void;
}

export default function IncomingInviteToast({ invite, onDismiss }: Props) {
  const [agentStatus, setAgentStatus] = useState<"evaluating" | "declined" | null>(null);

  useEffect(() => {
    if (!invite) {
      setAgentStatus(null);
      return;
    }
    const t1 = setTimeout(() => setAgentStatus("evaluating"), 500);
    const t2 = setTimeout(() => setAgentStatus("declined"), 2500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [invite]);

  if (!invite) return null;

  return (
    <div className="fixed top-4 left-4 right-4 md:top-6 md:right-6 md:left-auto md:w-96 z-[60] animate-slide-up">
      <div className="glass-panel rounded-3xl p-6 border border-outline-variant/20 shadow-ambient">
        {/* Header */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2">
            <span
              className="material-symbols-outlined text-status-warning"
              style={{ fontSize: "18px" }}
            >
              mail
            </span>
            <span className="text-xs font-bold uppercase tracking-widest text-status-warning">
              Incoming Invite
            </span>
          </div>
          <button
            onClick={onDismiss}
            className="text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>close</span>
          </button>
        </div>

        {/* Invite details */}
        <p className="text-sm font-semibold text-on-surface mb-0.5">{invite.title}</p>
        <p className="text-xs text-on-surface-variant mb-4">
          {invite.start_time} · from {invite.organizer}
        </p>

        {/* Agent evaluation */}
        <div className={cn("rounded-2xl p-4 border", agentStatus ? "border-outline-variant/20 bg-surface-container-low" : "border-transparent")}>
          {agentStatus === "evaluating" && (
            <div className="flex items-center gap-2 text-xs font-medium text-secondary">
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-secondary" />
              </span>
              Agent evaluating against manifest...
            </div>
          )}
          {agentStatus === "declined" && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-status-violation">
                <span className="material-symbols-outlined" style={{ fontSize: "14px" }}>cancel</span>
                Auto-declined by agent
              </div>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Your manifest policy requires no meetings before{" "}
                <span className="font-semibold text-on-surface">10:00am</span>.
                Next available:{" "}
                <span className="font-semibold text-on-surface">10:00am same day</span>.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
