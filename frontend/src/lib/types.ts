export type ViolationSeverity = "P1" | "P2" | "P3" | "P4";
export type ViolationStatus = "open" | "remediated" | "ignored";
export type PlanStatus = "pending_approval" | "approved" | "applied" | "rejected";
export type AuditStatus = "pending" | "approved" | "executed" | "rejected";
export type AgentName = "monitoring" | "drift" | "remediation" | "orchestrator";

export interface Violation {
  id: string;
  constraint: string;
  desired: string;
  actual: string;
  severity: ViolationSeverity;
  description: string;
  status: ViolationStatus;
}

export interface ProposedAction {
  id: string;
  violation_id: string;
  tool_called: string;
  description: string;
  confidence: number;
  impact: "high" | "medium" | "low";
  tool_params: Record<string, unknown>;
}

export interface Plan {
  id: string;
  userId: string;
  status: PlanStatus;
  violations: Violation[];
  proposed_actions: ProposedAction[];
  created_at: string;
}

export interface AuditEntry {
  id: string;
  userId: string;
  timestamp: string;
  agent: AgentName;
  action: string;
  description: string;
  reasoning: string;
  confidence: number;
  status: AuditStatus;
  tool_called: string;
  tool_params: Record<string, unknown>;
  tool_result: Record<string, unknown>;
}

export interface ConstraintCard {
  key: string;
  label: string;
  desired: string;
  actual: string;
  status: "healthy" | "warning" | "violation";
  unit?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  start_time: string;  // "HH:MM"
  end_time: string;    // "HH:MM"
  day_of_week: string; // "monday" .. "sunday"
  is_own: boolean;
}

export interface IncomingInvite {
  id: string;
  title: string;
  start_time: string;
  end_time?: string;
  date?: string;
  organizer: string;
  received_at: string;
  status: "pending" | "pending_human_decision" | "declined" | "accepted";
  decline_reason?: string;
}
