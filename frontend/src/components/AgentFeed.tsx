"use client";

import { useEffect, useRef } from "react";
import { cn, formatTimestamp } from "@/lib/utils";
import type { AuditEntry } from "@/lib/types";

const agentBadgeColors: Record<string, string> = {
  monitoring: "bg-primary-fixed text-on-primary-fixed-variant",
  drift: "bg-secondary-fixed text-on-secondary-fixed-variant",
  remediation: "bg-status-healthy-bg text-status-healthy-text border border-status-healthy-border",
  orchestrator: "bg-surface-container text-on-surface-variant",
};

const statusColors: Record<string, string> = {
  pending: "text-on-surface-variant",
  approved: "text-secondary",
  executed: "text-status-healthy",
  rejected: "text-error",
};

const statusIcons: Record<string, string> = {
  pending: "schedule",
  approved: "check_circle",
  executed: "task_alt",
  rejected: "cancel",
};

interface Props {
  entries: AuditEntry[];
  isStreaming?: boolean;
}

export default function AgentFeed({ entries, isStreaming }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [entries]);

  return (
    <div className="bg-surface-container-lowest rounded-3xl border border-outline-variant/15 shadow-ambient overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-surface-container">
        <div>
          <h3 className="text-base font-bold text-on-surface tracking-tight">Recent Agent Activity</h3>
          <p className="text-xs text-on-surface-variant mt-0.5">
            {entries.length} actions logged with full reasoning
          </p>
        </div>
        {isStreaming && (
          <span className="flex items-center gap-2 text-xs font-semibold text-primary">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
            </span>
            Streaming
          </span>
        )}
      </div>

      {/* Feed rows */}
      <div className="overflow-y-auto max-h-64">
        {entries.length === 0 ? (
          <div className="flex items-center justify-center py-12 text-sm text-on-surface-variant">
            Waiting for agent activity...
          </div>
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="text-[10px] uppercase tracking-widest font-bold text-on-surface-variant border-b border-surface-container-low">
                <th className="pb-3 pt-4 px-6">Time</th>
                <th className="pb-3 pt-4">Agent</th>
                <th className="pb-3 pt-4">Action</th>
                <th className="pb-3 pt-4 hidden md:table-cell">Tool</th>
                <th className="pb-3 pt-4 text-right pr-6">Status</th>
              </tr>
            </thead>
            <tbody>
              {entries.slice(-50).map((entry) => (
                <tr
                  key={entry.id}
                  className="border-b border-surface-container-low last:border-0 hover:bg-surface-container-lowest/50 transition-colors animate-fade-in"
                >
                  <td className="py-3 px-6 text-xs text-on-surface-variant font-mono tabular-nums whitespace-nowrap">
                    {formatTimestamp(entry.timestamp)}
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={cn(
                        "text-[10px] font-bold px-2 py-1 rounded-full",
                        agentBadgeColors[entry.agent] ?? "bg-surface-container text-on-surface-variant"
                      )}
                    >
                      {entry.agent}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-xs text-on-surface flex-1">
                    {entry.description}
                  </td>
                  <td className="py-3 pr-4 hidden md:table-cell">
                    <span className="text-[11px] font-mono text-secondary">
                      {entry.tool_called}()
                    </span>
                  </td>
                  <td className="py-3 pr-6 text-right">
                    <span className={cn("flex items-center justify-end gap-1 text-xs font-semibold", statusColors[entry.status])}>
                      <span
                        className="material-symbols-outlined"
                        style={{ fontSize: "14px" }}
                      >
                        {statusIcons[entry.status]}
                      </span>
                      {entry.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
