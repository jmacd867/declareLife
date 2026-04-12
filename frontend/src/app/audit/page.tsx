"use client";

import React, { useState, useEffect } from "react";
import { collection, onSnapshot, query, orderBy, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { cn, formatTimestamp, confidenceColor } from "@/lib/utils";
import type { AuditEntry, AgentName } from "@/lib/types";

const USER_ID = "demo_user";

const agentBadgeColors: Record<AgentName, string> = {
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

export default function AuditPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [filterAgent, setFilterAgent] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  useEffect(() => {
    const q = query(
      collection(db, "audit_trail"),
      where("userId", "==", USER_ID),
      orderBy("timestamp", "desc")
    );
    const unsub = onSnapshot(q, (snap) => {
      setEntries(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditEntry)));
    });
    return unsub;
  }, []);

  const filtered = entries.filter((e) => {
    if (filterAgent !== "all" && e.agent !== filterAgent) return false;
    if (filterStatus !== "all" && e.status !== filterStatus) return false;
    return true;
  });

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  return (
    <main className="pt-8 pb-16 px-4 md:px-12 min-h-screen">
      {/* Page header */}
      <div className="mb-8">
        <span className="text-xs font-bold uppercase tracking-widest text-primary mb-3 block">
          Immutable History
        </span>
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tighter text-on-surface leading-none mb-2">
              Audit Trail
            </h1>
            <p className="text-base text-on-surface-variant">
              {filtered.length} entries — every agent action logged with full reasoning.
            </p>
          </div>

          {/* Filters */}
          <div className="flex items-center gap-3">
            <select
              value={filterAgent}
              onChange={(e) => setFilterAgent(e.target.value)}
              className="bg-surface-container-lowest border border-outline-variant/30 text-sm text-on-surface rounded-xl px-3 py-2 focus:outline-none focus:border-primary/40 transition"
            >
              <option value="all">All Agents</option>
              <option value="monitoring">Monitoring</option>
              <option value="drift">Drift</option>
              <option value="remediation">Remediation</option>
              <option value="orchestrator">Orchestrator</option>
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="bg-surface-container-lowest border border-outline-variant/30 text-sm text-on-surface rounded-xl px-3 py-2 focus:outline-none focus:border-primary/40 transition"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="executed">Executed</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>
      </div>

      {/* Mobile card list */}
      <div className="md:hidden space-y-3">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-on-surface-variant bg-surface-container-lowest rounded-3xl border border-outline-variant/15">
            <span className="material-symbols-outlined text-4xl mb-3 opacity-40">gavel</span>
            <p className="text-sm">No audit entries yet.</p>
          </div>
        ) : filtered.map((entry) => (
          <div
            key={entry.id}
            className="bg-surface-container-lowest rounded-2xl border border-outline-variant/15 shadow-ambient overflow-hidden"
          >
            <div
              className="flex items-start justify-between gap-3 p-4 cursor-pointer"
              onClick={() => toggleExpand(entry.id)}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full", agentBadgeColors[entry.agent])}>
                    {entry.agent}
                  </span>
                  <span className={cn("text-[10px] font-semibold", statusColors[entry.status])}>
                    {entry.status}
                  </span>
                </div>
                <p className="text-sm text-on-surface leading-snug">{entry.description}</p>
                <p className="text-[11px] text-on-surface-variant font-mono mt-1.5">
                  {formatTimestamp(entry.timestamp)}
                </p>
              </div>
              <span className="material-symbols-outlined text-on-surface-variant shrink-0 mt-0.5" style={{ fontSize: "16px" }}>
                {expanded.has(entry.id) ? "expand_less" : "expand_more"}
              </span>
            </div>
            {expanded.has(entry.id) && (
              <div className="border-t border-surface-container px-4 pb-4 pt-3 space-y-3 bg-surface-container-low/30">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-1.5">Reasoning</p>
                  <p className="text-xs text-on-surface-variant leading-relaxed bg-surface-container rounded-xl p-3">
                    {entry.reasoning || "No reasoning captured."}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-1.5">Tool</p>
                  <p className="text-xs font-mono text-secondary bg-surface-container rounded-xl p-3">{entry.tool_called}()</p>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Desktop table */}
      <div className="hidden md:block bg-surface-container-lowest rounded-3xl border border-outline-variant/15 shadow-ambient overflow-hidden">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-on-surface-variant">
            <span className="material-symbols-outlined text-4xl mb-3 opacity-40">gavel</span>
            <p className="text-sm">No audit entries yet — run the agent to generate activity.</p>
          </div>
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="text-[10px] uppercase tracking-widest font-bold text-on-surface-variant border-b border-surface-container">
                <th className="py-4 px-6">Time</th>
                <th className="py-4">Agent</th>
                <th className="py-4">Description</th>
                <th className="py-4 hidden lg:table-cell">Tool</th>
                <th className="py-4 hidden lg:table-cell">Confidence</th>
                <th className="py-4 pr-6 text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry) => (
                <React.Fragment key={entry.id}>
                  <tr
                    className="border-b border-surface-container last:border-0 hover:bg-surface-container-low/50 transition-colors cursor-pointer"
                    onClick={() => toggleExpand(entry.id)}
                  >
                    <td className="py-4 px-6 text-xs text-on-surface-variant font-mono tabular-nums whitespace-nowrap">
                      {formatTimestamp(entry.timestamp)}
                    </td>
                    <td className="py-4 pr-4">
                      <span className={cn("text-[10px] font-bold px-2 py-1 rounded-full", agentBadgeColors[entry.agent])}>
                        {entry.agent}
                      </span>
                    </td>
                    <td className="py-4 pr-4 text-sm text-on-surface max-w-xs">{entry.description}</td>
                    <td className="py-4 pr-4 hidden lg:table-cell">
                      <span className="text-xs font-mono text-secondary">{entry.tool_called}()</span>
                    </td>
                    <td className="py-4 pr-4 hidden lg:table-cell">
                      <span className={cn("text-xs font-semibold", confidenceColor(entry.confidence))}>
                        {Math.round(entry.confidence * 100)}%
                      </span>
                    </td>
                    <td className="py-4 pr-6 text-right">
                      <div className="flex items-center justify-end gap-4">
                        <span className={cn("text-xs font-semibold", statusColors[entry.status])}>{entry.status}</span>
                        <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: "16px" }}>
                          {expanded.has(entry.id) ? "expand_less" : "expand_more"}
                        </span>
                      </div>
                    </td>
                  </tr>
                  {expanded.has(entry.id) && (
                    <tr key={`${entry.id}-expanded`} className="border-b border-surface-container bg-surface-container-low/30 animate-fade-in">
                      <td colSpan={6} className="px-6 pb-6 pt-4">
                        <div className="grid grid-cols-3 gap-4">
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-2">Gemini Reasoning</p>
                            <p className="text-xs text-on-surface-variant leading-relaxed bg-surface-container rounded-xl p-3">
                              {entry.reasoning || "No reasoning captured."}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-2">Tool Params</p>
                            <pre className="bg-surface-container rounded-xl p-3 text-xs text-secondary font-mono overflow-auto">
                              {JSON.stringify(entry.tool_params, null, 2)}
                            </pre>
                          </div>
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-2">Tool Result</p>
                            <pre className="bg-surface-container rounded-xl p-3 text-xs text-status-healthy font-mono overflow-auto">
                              {JSON.stringify(entry.tool_result, null, 2)}
                            </pre>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
