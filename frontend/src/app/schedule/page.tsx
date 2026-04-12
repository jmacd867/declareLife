"use client";

import { useState, useEffect, useCallback } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/AuthContext";
import type { CalendarEvent, Plan } from "@/lib/types";

const _rawAPI = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const API = _rawAPI.startsWith("http") ? _rawAPI : `https://${_rawAPI}`;

const DAY_NAMES = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_FULL  = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTH_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

type EventSource = "google" | "mock" | "proposed";
type EventType = "gym" | "deep_work" | "meeting" | "class" | "other";

interface DisplayEvent extends CalendarEvent {
  source: EventSource;
  eventType: EventType;
  date?: string; // YYYY-MM-DD
}

function inferType(title: string): EventType {
  const t = title.toLowerCase();
  if (/gym|lift|legs|upper|lower|push|pull|workout|weights|crossfit|strength|cardio/.test(t)) return "gym";
  if (/deep work|focus|flow|pomodoro/.test(t)) return "deep_work";
  // University courses — explicit known names + common academic patterns
  if (
    /lecture|class|seminar|lab|tutorial|professor|recitation|\d{3}/.test(t) ||
    /machine learning|deep learning|computer network|software engineer|game program|operating system/.test(t) ||
    /algorithm|data struct|database|discrete math|linear algebra|calculus|physics|chemistry|biology/.test(t) ||
    /psychology|sociology|philosophy|economics|statistics|artificial intel/.test(t) ||
    /death|disability|disease|soul|cse|cse\s?\d|ece\s?\d|math\s?\d|eng\s?\d/.test(t)
  ) return "class";
  if (/meet|call|standup|sync|review|interview|1:1|1on1|office hour/.test(t)) return "meeting";
  return "other";
}

const TYPE: Record<EventType, { dot: string; bg: string; text: string; border: string; label: string }> = {
  gym:       { dot: "bg-status-healthy",       bg: "bg-status-healthy-bg",    text: "text-status-healthy-text", border: "border-status-healthy-border", label: "Gym" },
  deep_work: { dot: "bg-primary",              bg: "bg-primary-fixed/40",     text: "text-on-primary-fixed-variant", border: "border-primary/20",       label: "Deep Work" },
  class:     { dot: "bg-secondary",            bg: "bg-secondary-fixed/30",   text: "text-on-secondary-fixed-variant", border: "border-secondary/20",   label: "Class" },
  meeting:   { dot: "bg-status-warning",       bg: "bg-status-warning-bg",    text: "text-status-warning",      border: "border-status-warning/30",     label: "Meeting" },
  other:     { dot: "bg-on-surface-variant/40", bg: "bg-surface-container",   text: "text-on-surface-variant",  border: "border-outline-variant/20",    label: "Event" },
};


function toISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function formatMonthRange(monday: Date): string {
  const sunday = addDays(monday, 6);
  const ms = MONTH_SHORT[monday.getMonth()];
  const ss = MONTH_SHORT[sunday.getMonth()];
  if (ms === ss) return `${ms} ${monday.getFullYear()}`;
  return `${ms} – ${ss} ${sunday.getFullYear()}`;
}

type Mode = "demo" | "live";

export default function SchedulePage() {
  const { user } = useAuth();

  const [mode, setMode] = useState<Mode>(() => {
    if (typeof window === "undefined") return "demo";
    return localStorage.getItem("userMode") === "live" ? "live" : "demo";
  });

  // Live mode uses the Firebase UID; Demo uses the mock user
  const userId = mode === "demo" ? "demo_user" : (user?.uid ?? "");

  const switchMode = (m: Mode) => {
    localStorage.setItem("userMode", m);
    setMode(m);
  };

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [weekMonday, setWeekMonday] = useState<Date>(() => { const d = new Date(); d.setHours(0,0,0,0); return d; });
  const [events, setEvents] = useState<DisplayEvent[]>([]);
  const [proposedEvents, setProposedEvents] = useState<DisplayEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<"google" | "mock" | null>(null);

  // Fetch calendar events whenever userId or week changes
  const fetchEvents = useCallback(() => {
    setLoading(true);
    setError(null);
    setEvents([]); // always clear stale events so a failed fetch never shows wrong data
    const weekStart = toISODate(weekMonday);
    fetch(`${API}/api/calendar-events?user_id=${userId}&week_start=${weekStart}`)
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
        return r.json();
      })
      .then((data: { events: (CalendarEvent & { date?: string })[]; source: "google" | "mock" }) => {
        setSource(data.source);
        setEvents(
          data.events.map((e) => ({
            ...e,
            source: data.source,
            eventType: inferType(e.title),
          }))
        );
        setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message);
        setLoading(false);
      });
  }, [userId, weekMonday]);

  useEffect(() => {
    if (mode === "live" && !userId) return; // wait for Firebase Auth to resolve
    fetchEvents();
  }, [fetchEvents, mode, userId]);

  // Subscribe to the single current plan document for this user.
  // The orchestrator always writes to `{userId}_current`, so there's exactly
  // one plan doc per user — no accumulation, no index needed.
  useEffect(() => {
    const planDocId = `${userId}_current`;
    return onSnapshot(doc(db, "plans", planDocId), (snap) => {
      const proposed: DisplayEvent[] = [];
      if (snap.exists()) {
        const plan = { id: snap.id, ...snap.data() } as Plan;
        // Only surface proposed events while the plan is awaiting approval.
        // Once applied, those blocks exist as real calendar events.
        if (plan.status === "pending_approval") {
          plan.proposed_actions
            .filter((a) => a.tool_called === "create_calendar_block")
            .forEach((a) => {
              const p = a.tool_params as Record<string, string>;
              if (!p.start_time || !p.date) return;
              // Only include if this date falls within the displayed week
              const eventDate = new Date(p.date + "T00:00:00Z");
              const weekEnd = addDays(weekMonday, 7);
              if (eventDate < weekMonday || eventDate >= weekEnd) return;
              const dayIdx = eventDate.getUTCDay();
              const dayOfWeek = DAY_NAMES[dayIdx === 0 ? 6 : dayIdx - 1];
              proposed.push({
                id: a.id,
                title: p.title ?? "Agent Block",
                start_time: p.start_time,
                end_time: p.end_time ?? p.start_time,
                day_of_week: dayOfWeek,
                is_own: true,
                source: "proposed",
                eventType: inferType(p.title ?? ""),
                date: p.date,
              });
            });
        }
      }
      setProposedEvents(proposed);
    });
  }, [userId, weekMonday]);

  const allEvents = [...events, ...proposedEvents];
  const todayISO = toISODate(new Date());

  // Build columns: 7 days starting from weekMonday (which may be any day of the week)
  const columns = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekMonday, i);
    const dateISO = toISODate(date);
    const isToday = dateISO === todayISO;
    const dayName = DAY_NAMES[date.getDay() === 0 ? 6 : date.getDay() - 1]; // getDay: 0=Sun,1=Mon…
    const dayEvents = allEvents
      .filter((e) => e.day_of_week === dayName)
      .sort((a, b) => a.start_time.localeCompare(b.start_time));
    return { dayName, date, dateISO, isToday, dayEvents, i };
  });

  // Sorted list for the list view — order by actual date order (column index)
  const listEvents = [...allEvents].sort((a, b) => {
    const aIdx = columns.findIndex((c) => c.dayName === a.day_of_week);
    const bIdx = columns.findIndex((c) => c.dayName === b.day_of_week);
    const di = aIdx - bIdx;
    return di !== 0 ? di : a.start_time.localeCompare(b.start_time);
  });

  const totalEvents = allEvents.length;
  const isCurrentWeek = toISODate(weekMonday) === todayISO;

  return (
    <main className="pt-8 pb-16 px-4 md:px-12 min-h-screen">

      {/* ── Header ───────────────────────────────────────────────────── */}
      <div className="mb-8">
        <span className="text-xs font-bold uppercase tracking-widest text-primary mb-3 block">
          Weekly View
        </span>
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tighter text-on-surface leading-none mb-2">
              Schedule
            </h1>
            <p className="text-base text-on-surface-variant">
              {loading
                ? "Loading events…"
                : error
                ? "Could not load events."
                : `${totalEvents} event${totalEvents !== 1 ? "s" : ""} this week${proposedEvents.length > 0 ? ` · ${proposedEvents.length} agent-proposed` : ""}`}
            </p>
          </div>

          <div className="flex flex-col items-start md:items-end gap-2">
            {/* Demo / Live toggle */}
            <div className="flex items-center gap-1 bg-surface-container rounded-xl p-1">
              {(["demo", "live"] as Mode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => switchMode(m)}
                  className={cn(
                    "px-4 py-1.5 rounded-lg text-sm font-semibold transition-all duration-200 capitalize",
                    mode === m
                      ? "bg-surface-container-lowest text-on-surface shadow-sm"
                      : "text-on-surface-variant hover:text-on-surface"
                  )}
                >
                  {m === "demo" ? "Demo" : "Live"}
                </button>
              ))}
            </div>

            {/* Legend — hidden on smallest screens to avoid clutter */}
            <div className="hidden sm:flex items-center gap-2 flex-wrap md:justify-end">
              {(["gym", "deep_work", "class", "meeting", "other"] as EventType[]).map((t) => (
                <span key={t} className="flex items-center gap-1 text-[11px] text-on-surface-variant">
                  <span className={cn("w-2 h-2 rounded-full shrink-0", TYPE[t].dot)} />
                  {TYPE[t].label}
                </span>
              ))}
              <span className="flex items-center gap-1 text-[11px] text-on-surface-variant">
                <span className="w-2 h-2 rounded-full shrink-0 bg-secondary opacity-60 border border-secondary" />
                Proposed
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Week navigation bar ───────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-5 bg-surface-container-lowest border border-outline-variant/15 rounded-2xl px-5 py-3">
        <button
          onClick={() => setWeekMonday((m) => addDays(m, -7))}
          className="flex items-center gap-1.5 text-sm font-medium text-on-surface-variant hover:text-on-surface transition-colors"
        >
          <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>chevron_left</span>
          Prev
        </button>

        <div className="flex flex-col items-center gap-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-on-surface">
              {formatMonthRange(weekMonday)}
            </span>
            {!isCurrentWeek && (
              <button
                onClick={() => { const d = new Date(); d.setHours(0,0,0,0); setWeekMonday(d); }}
                className="text-[11px] font-bold text-primary bg-primary-fixed/30 hover:bg-primary-fixed/50 px-2.5 py-1 rounded-full transition-colors"
              >
                Today
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-xs text-on-surface-variant">
              {toISODate(weekMonday)} – {toISODate(addDays(weekMonday, 6))}
            </span>
            {source && (
              <span className={cn(
                "text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full",
                source === "google"
                  ? "bg-primary-fixed/60 text-on-primary-fixed-variant"
                  : "bg-surface-container text-on-surface-variant"
              )}>
                {source === "google" ? "GCal" : "Demo"}
              </span>
            )}
          </div>
        </div>

        <button
          onClick={() => setWeekMonday((m) => addDays(m, 7))}
          className="flex items-center gap-1.5 text-sm font-medium text-on-surface-variant hover:text-on-surface transition-colors"
        >
          Next
          <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>chevron_right</span>
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-5 flex items-center gap-3 bg-error/10 border border-error/20 rounded-2xl px-5 py-4">
          <span className="material-symbols-outlined text-error" style={{ fontSize: "20px" }}>error</span>
          <div>
            <p className="text-sm text-error font-medium">{error}</p>
            {mode === "live" && error.includes("401") && (
              <div className="mt-1.5 space-y-1">
                <p className="text-xs text-error/70">
                  Google Calendar is not authorized.
                </p>
                <a
                  href={`${API}/api/auth/google/start?user_id=${userId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-error bg-error/10 hover:bg-error/20 px-3 py-1.5 rounded-lg transition-colors"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: "14px" }}>open_in_new</span>
                  Connect Google Calendar
                </a>
                <p className="text-[10px] text-error/50">
                  After authorizing, return here and refresh.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Calendar grid ─────────────────────────────────────────────── */}
      {loading ? (
        <>
          {/* Desktop skeleton */}
          <div className="hidden md:grid md:grid-cols-7 gap-3 mb-6">
            {DAY_NAMES.map((d) => (
              <div key={d} className="bg-surface-container-lowest rounded-3xl border border-outline-variant/15 p-4 animate-pulse min-h-[140px]" />
            ))}
          </div>
          {/* Mobile skeleton */}
          <div className="md:hidden space-y-3 mb-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-surface-container-lowest rounded-3xl border border-outline-variant/15 p-4 animate-pulse min-h-[80px]" />
            ))}
          </div>
        </>
      ) : (
        <>
          {/* Desktop 7-col grid */}
          <div className="hidden md:grid md:grid-cols-7 gap-3 mb-6">
            {columns.map(({ dayName, date, isToday, dayEvents }) => (
              <div
                key={dayName}
                className={cn(
                  "rounded-3xl border p-4 flex flex-col gap-2 min-h-[160px] transition-all",
                  isToday
                    ? "bg-surface-container-lowest border-primary/40 shadow-primary-glow/20"
                    : "bg-surface-container-lowest border-outline-variant/15 shadow-ambient"
                )}
              >
                {/* Day header */}
                <div className="mb-1">
                  <span className={cn("text-[10px] font-bold uppercase tracking-widest block", isToday ? "text-primary" : "text-on-surface-variant")}>
                    {DAY_SHORT[date.getDay() === 0 ? 6 : date.getDay() - 1]}
                  </span>
                  <span className={cn("text-lg font-extrabold leading-none tracking-tight", isToday ? "text-primary" : "text-on-surface")}>
                    {date.getDate()}
                  </span>
                  {isToday && <span className="text-[9px] font-bold text-primary block">Today</span>}
                </div>

                {dayEvents.length === 0
                  ? <p className="text-[10px] text-on-surface-variant/30 italic">No events</p>
                  : dayEvents.map((ev) => <GridEventChip key={`${ev.id}-${ev.source}`} ev={ev} />)
                }
              </div>
            ))}
          </div>

          {/* Mobile: day list */}
          <div className="md:hidden space-y-3 mb-6">
            {columns.filter((c) => c.dayEvents.length > 0).map(({ dayName, date, isToday, dayEvents }) => (
              <div
                key={dayName}
                className={cn(
                  "rounded-3xl border p-4",
                  isToday ? "bg-surface-container-lowest border-primary/40" : "bg-surface-container-lowest border-outline-variant/15"
                )}
              >
                <div className="flex items-center gap-2 mb-3">
                  <span className={cn("text-sm font-bold", isToday ? "text-primary" : "text-on-surface")}>
                    {DAY_FULL[date.getDay() === 0 ? 6 : date.getDay() - 1]} {date.getDate()}
                  </span>
                  {isToday && <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">Today</span>}
                </div>
                <div className="space-y-2">
                  {dayEvents.map((ev) => <ListEventRow key={`${ev.id}-${ev.source}`} ev={ev} showDay={false} />)}
                </div>
              </div>
            ))}
            {columns.every((c) => c.dayEvents.length === 0) && <EmptyState isLive={mode === "live"} />}
          </div>

          {/* ── List view ─────────────────────────────────────────────── */}
          {totalEvents > 0 && (
            <div className="bg-surface-container-lowest rounded-3xl border border-outline-variant/15 shadow-ambient overflow-hidden mb-6">
              <div className="px-4 md:px-6 py-5 border-b border-surface-container flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold tracking-tight text-on-surface">All Events</h2>
                  <p className="text-xs text-on-surface-variant mt-0.5">Chronological — Mon → Sun</p>
                </div>
                <span className="text-xs font-semibold text-on-surface-variant bg-surface-container px-3 py-1 rounded-full">
                  {totalEvents} total
                </span>
              </div>
              <div className="divide-y divide-surface-container">
                {listEvents.map((ev, i) => {
                  const col = columns.find((c) => c.dayName === ev.day_of_week);
                  const colDate = col?.date ?? weekMonday;
                  const showDayHeader = i === 0 || listEvents[i - 1].day_of_week !== ev.day_of_week;
                  const isToday = toISODate(colDate) === todayISO;
                  return (
                    <div key={`list-${ev.id}-${ev.source}-${i}`}>
                      {showDayHeader && (
                        <div className={cn("px-4 md:px-6 py-2 flex items-center gap-2", isToday ? "bg-primary/5" : "bg-surface-container-low/40")}>
                          <span className={cn("text-[10px] font-bold uppercase tracking-widest", isToday ? "text-primary" : "text-on-surface-variant")}>
                            {DAY_FULL[colDate.getDay() === 0 ? 6 : colDate.getDay() - 1]} {colDate.getDate()} {MONTH_SHORT[colDate.getMonth()]}
                          </span>
                          {isToday && <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">Today</span>}
                        </div>
                      )}
                      <ListEventRow ev={ev} showDay={false} />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Empty state (desktop) */}
          {totalEvents === 0 && <div className="hidden md:block"><EmptyState isLive={mode === "live"} /></div>}

          {/* ── Stats ────────────────────────────────────────────────── */}
          {totalEvents > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {(["gym", "deep_work", "class", "meeting", "other"] as EventType[]).map((t) => {
                const count = allEvents.filter((e) => e.eventType === t).length;
                return (
                  <div key={t} className="bg-surface-container-lowest rounded-2xl border border-outline-variant/15 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-1">{TYPE[t].label}</p>
                    <p className="text-2xl font-extrabold tracking-tighter text-on-surface">{count}</p>
                    <p className="text-xs text-on-surface-variant mt-0.5">this week</p>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </main>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function GridEventChip({ ev }: { ev: DisplayEvent }) {
  const t = TYPE[ev.eventType];
  const isProposed = ev.source === "proposed";
  return (
    <div className={cn(
      "rounded-xl px-2 py-1.5 border text-left w-full",
      isProposed ? "border-secondary/30 bg-secondary-fixed/10" : `${t.bg} border ${t.border}`
    )}>
      <div className="flex items-center gap-1 mb-0.5">
        <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", t.dot)} />
        <p className={cn("text-[11px] font-semibold truncate", t.text)}>{ev.title}</p>
      </div>
      <p className="text-[10px] text-on-surface-variant tabular-nums pl-2.5">
        {ev.start_time}{ev.end_time && ev.end_time !== ev.start_time ? `–${ev.end_time}` : ""}
      </p>
      {isProposed && <p className="text-[9px] font-bold text-secondary pl-2.5 mt-0.5">agent</p>}
    </div>
  );
}

function ListEventRow({ ev, showDay }: { ev: DisplayEvent; showDay: boolean }) {
  const t = TYPE[ev.eventType];
  const isProposed = ev.source === "proposed";
  const dayIdx = DAY_NAMES.indexOf(ev.day_of_week);

  return (
    <div className={cn(
      "px-4 md:px-6 py-3.5 flex items-center gap-3 hover:bg-surface-container-low/30 transition-colors",
      isProposed && "bg-secondary-fixed/5"
    )}>
      <div className={cn("w-2 h-2 rounded-full shrink-0", t.dot)} />
      {showDay && (
        <span className="w-8 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant shrink-0">
          {DAY_SHORT[dayIdx]}
        </span>
      )}
      <div className="w-20 md:w-28 shrink-0">
        <p className="text-xs font-mono tabular-nums text-on-surface-variant leading-tight">
          {ev.start_time}
          {ev.end_time && ev.end_time !== ev.start_time && (
            <span className="hidden sm:inline text-on-surface-variant/50"> – {ev.end_time}</span>
          )}
        </p>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-on-surface truncate">{ev.title}</p>
        {isProposed && <p className="text-[10px] text-secondary font-semibold">Agent proposed</p>}
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full border hidden sm:inline-block", t.bg, t.text, t.border)}>
          {t.label}
        </span>
        {ev.source === "google" && (
          <span className="material-symbols-outlined text-on-surface-variant/40" style={{ fontSize: "14px" }}>cloud</span>
        )}
        {isProposed && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed-variant hidden sm:inline-block">proposed</span>
        )}
      </div>
    </div>
  );
}

function EmptyState({ isLive }: { isLive: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 border-2 border-dashed border-outline-variant/30 rounded-3xl">
      <span className="material-symbols-outlined text-4xl text-on-surface-variant/40 mb-4">calendar_month</span>
      <p className="text-sm font-semibold text-on-surface-variant mb-1">No events this week</p>
      <p className="text-xs text-on-surface-variant/60 text-center max-w-xs">
        {isLive
          ? "Your Google Calendar has no events in this date range."
          : "Run the agent cycle to seed demo data, or navigate to another week."}
      </p>
    </div>
  );
}
