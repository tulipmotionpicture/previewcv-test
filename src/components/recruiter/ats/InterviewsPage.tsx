"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, List, ListChecks, Mail, Search, X } from "lucide-react";
import type { Interview, InterviewSummary } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import { apiDate } from "@/lib/postedDate";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import InterviewList, { INTERVIEW_STATUS } from "./InterviewList";
import QuestionKitsManager from "./QuestionKitsManager";
import EmailSettingsDialog from "./EmailSettingsDialog";
import CalendarFeedDialog from "./CalendarFeedDialog";
import Pager, { usePaged } from "./Pager";
import { BTN_SECONDARY, CARD, errorMessage } from "./atsUi";

type Range = "upcoming" | "past";
type View = "list" | "calendar";
type Kind = "" | "ai_screening" | "one_to_one" | "panel";
interface Filters {
  q: string;
  kind: Kind;
  job: string;
  status: string;
  interviewer: string;
}
const NO_FILTERS: Filters = { q: "", kind: "", job: "", status: "", interviewer: "" };
const SELECT =
  "rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-700 dark:border-gray-600 dark:bg-[#282727] dark:text-gray-200";

function matches(iv: Interview, f: Filters): boolean {
  if (f.kind && iv.kind !== f.kind) return false;
  if (f.job && String(iv.job_id) !== f.job) return false;
  if (f.status === "my_scorecard") {
    // Interviews I took and haven't sent my scorecard for.
    if (!(iv.status === "completed" && iv.my_role === "interviewer" && iv.feedback && !iv.feedback.mine_submitted)) return false;
  } else if (f.status) {
    const st = iv.kind === "ai_screening" && iv.ai && iv.status !== "cancelled" ? `ai:${iv.ai.status}` : iv.status;
    if (f.status === "completed" ? !(st === "completed" || st === "ai:done") : st !== f.status) return false;
  }
  if (f.interviewer && !iv.interviewers.some((p) => p.key === f.interviewer)) return false;
  const q = f.q.trim().toLowerCase();
  if (q) {
    const hay = [iv.candidate.name, iv.candidate.email, iv.job_title, iv.round_name, iv.stage, ...iv.interviewers.map((p) => p.name)]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  return true;
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** All the company's interviews (or just mine): counts, a list by day, or a month calendar. */
export default function InterviewsPage() {
  const { can } = useRecruiterAuth();
  const toast = useToast();

  // Hiring Home's "View all" for scorecards: past interviews, only mine still owed.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("show") !== "my_scorecards") return;
    setView("list");
    setRange("past");
    setFilters({ ...NO_FILTERS, status: "my_scorecard" });
    url.searchParams.delete("show");
    window.history.replaceState(null, "", url.toString());
  }, []);

  // Back from connecting a Google or Outlook calendar: say how it went, once.
  useEffect(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get("calendar");
    if (!result) return;
    if (result === "connected") toast.success("Calendar connected. Your interviews are being added to it.");
    else if (result === "cancelled") toast.info("Calendar not connected.");
    else if (result === "permission") {
      // Reopen "My calendar" with the explanation and the connect buttons right there.
      setCalendarNotice("permission");
      setFeedOpen(true);
    }
    else toast.error("Couldn't connect your calendar. Try again.");
    url.searchParams.delete("calendar");
    window.history.replaceState(null, "", url.toString());
  }, [toast]);
  // The toast helper changes whenever a toast shows; a ref keeps that from reloading the list
  // (which would also close any dialog opened from it).
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  });
  const [view, setView] = useState<View>("list");
  const [calendarNotice, setCalendarNotice] = useState<"permission" | null>(null);
  const [range, setRange] = useState<Range>("upcoming");
  const [mine, setMine] = useState(true);
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [picked, setPicked] = useState<string | null>(null);
  const [items, setItems] = useState<Interview[] | null>(null);
  const [summary, setSummary] = useState<InterviewSummary | null>(null);
  const [managingKits, setManagingKits] = useState(false);
  const [emailSettings, setEmailSettings] = useState(false);
  const [feedOpen, setFeedOpen] = useState(false);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  /** Quiet: refresh in place, keeping the list (and any dialog opened from it) on screen. */
  // Only the latest load may fill the list (switching views quickly must not show an older answer).
  const loadSeq = useRef(0);
  const load = useCallback(async (quiet = false) => {
    const seq = ++loadSeq.current;
    const fill = (list: Interview[]) => {
      if (seq === loadSeq.current) setItems(list);
    };
    if (!quiet) setItems(null);
    const now = new Date();
    try {
      if (view === "calendar") {
        // The whole grid, including the days from neighbouring months it shows.
        const from = new Date(month.getFullYear(), month.getMonth(), 1 - 7);
        const to = new Date(month.getFullYear(), month.getMonth() + 1, 7);
        fill(await atsApi.interviews({ from: from.toISOString(), to: to.toISOString(), mine, limit: 500 }));
      } else {
        const dayAgo = new Date(now.getTime() - 24 * 3600_000).toISOString();
        const list = await atsApi.interviews(
          range === "upcoming"
            ? { from: dayAgo, mine, limit: 500 }
            : { from: new Date(now.getTime() - 90 * 24 * 3600_000).toISOString(), to: now.toISOString(), mine, limit: 500 },
        );
        const open = (iv: Interview) => iv.status === "scheduled" || iv.status === "in_progress";
        fill(range === "upcoming" ? list.filter(open) : list.filter((iv) => !open(iv)).reverse());
      }
    } catch (e) {
      if (seq !== loadSeq.current) return;
      toastRef.current.error(errorMessage(e, "Couldn't load interviews"));
      setItems([]);
    }
    atsApi.interviewSummary(tz).then(setSummary).catch(() => {});
  }, [view, range, mine, month, tz]);

  useEffect(() => {
    load();
  }, [load]);
  const refresh = useCallback(() => load(true), [load]);
  // A teammate scheduled, moved or scored something, or an AI report landed.
  useLiveUpdates((e) => e.t === "interview" || e.t === "application", refresh);

  const shown = useMemo(() => (items ? items.filter((iv) => matches(iv, filters)) : null), [items, filters]);
  const filtering = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);
  // Choices come from what's loaded, so every option finds something.
  const options = useMemo(() => {
    const jobs = new Map<string, string>();
    const people = new Map<string, string>();
    (items || []).forEach((iv) => {
      if (iv.job_title) jobs.set(String(iv.job_id), iv.job_title);
      iv.interviewers.filter((p) => p.role === "interviewer").forEach((p) => people.set(p.key, p.name));
    });
    const sorted = (m: Map<string, string>) => [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
    return { jobs: sorted(jobs), people: sorted(people) };
  }, [items]);

  const groupByDay = (list: Interview[]) => {
    const m = new Map<string, Interview[]>();
    list.forEach((iv) => {
      if (iv.proposed_slots) return; // no time yet: listed under "Waiting" instead
      const k = dayKey(apiDate(iv.scheduled_at));
      m.set(k, [...(m.get(k) || []), iv]);
    });
    return m;
  };
  // The calendar shows the whole month; the list shows 25 interviews a page.
  const byDay = useMemo(() => groupByDay(shown || []), [shown]);
  const dated = useMemo(() => (shown || []).filter((iv) => !iv.proposed_slots), [shown]);
  const resetKey = `${JSON.stringify(filters)}|${range}|${mine}`;
  const listPage = usePaged(dated, 25, resetKey);
  const byDayPage = useMemo(() => groupByDay(listPage.pageItems), [listPage.pageItems]);
  const waiting = useMemo(() => (shown || []).filter((iv) => iv.proposed_slots && iv.status === "scheduled"), [shown]);
  const waitingPage = usePaged(waiting, 10, resetKey);
  const capped = (items?.length ?? 0) >= 500;

  const cancel = can("applicants.interview")
    ? async (iv: Interview) => {
        const reason = window.prompt(
          `Cancel "${iv.round_name}" with ${iv.candidate.name}? They and the other interviewers are emailed. Reason (optional):`,
          "",
        );
        if (reason === null) return;
        try {
          await atsApi.cancelInterview(iv.id, reason || undefined);
          toast.success("Interview cancelled");
          load();
        } catch (e) {
          toast.error(errorMessage(e));
        }
      }
    : undefined;

  const tiles: { label: string; value: number | undefined; hint?: string }[] = [
    { label: "Today", value: summary?.today },
    { label: "Upcoming", value: summary?.upcoming },
    { label: "Your open scorecards", value: summary?.pending_feedback, hint: "Interviews you took without submitting a scorecard" },
    { label: "Completed (30 days)", value: summary?.completed_30d },
    { label: "Cancelled or no-show (30 days)", value: summary?.cancelled_30d },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Interviews</h1>
          <p className="text-sm text-[#60768D] dark:text-gray-400">
            Schedule interviews from a candidate&apos;s panel in the Hiring Pipeline. Join from here when it&apos;s time.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-gray-200 p-0.5 dark:border-gray-600" role="tablist">
            {(
              [
                ["list", List, "List"],
                ["calendar", CalendarDays, "Calendar"],
              ] as const
            ).map(([v, Icon, label]) => (
              <button
                key={v}
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${view === v ? "bg-primary-blue text-white" : "text-gray-600 dark:text-gray-300"}`}
              >
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>
          {view === "list" && (
            <div className="inline-flex rounded-lg border border-gray-200 p-0.5 dark:border-gray-600">
              {(["upcoming", "past"] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  aria-pressed={range === r}
                  className={`rounded-md px-3 py-1.5 text-sm capitalize ${range === r ? "bg-primary-blue text-white" : "text-gray-600 dark:text-gray-300"}`}
                >
                  {r}
                </button>
              ))}
            </div>
          )}
          <button className={BTN_SECONDARY} onClick={() => setManagingKits(true)}>
            <ListChecks className="h-4 w-4" /> Question kits
          </button>
          <button className={BTN_SECONDARY} onClick={() => setFeedOpen(true)} title="Put my interviews in Google, Outlook or Apple Calendar">
            <CalendarPlus className="h-4 w-4" /> My calendar
          </button>
          <button className={BTN_SECONDARY} onClick={() => setEmailSettings(true)} title="My email notifications">
            <Mail className="h-4 w-4" /> Emails
          </button>
          <label className="inline-flex items-center gap-1.5 text-sm text-gray-700 dark:text-gray-200">
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Only mine
          </label>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map((t) => (
          <div key={t.label} className={`${CARD} p-3`} title={t.hint}>
            <p className="text-xs text-[#60768D] dark:text-gray-400">{t.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-100">{t.value ?? "–"}</p>
          </div>
        ))}
      </div>

      <div className={`${CARD} flex flex-wrap items-center gap-2 p-3`}>
        <label className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            placeholder="Search name, email, job, round or interviewer"
            aria-label="Search interviews"
            className="w-full rounded-lg border border-gray-200 bg-white py-1.5 pl-8 pr-3 text-sm text-gray-800 dark:border-gray-600 dark:bg-[#282727] dark:text-gray-100"
          />
        </label>
        <select aria-label="Type" className={SELECT} value={filters.kind} onChange={(e) => setFilters({ ...filters, kind: e.target.value as Kind })}>
          <option value="">All types</option>
          <option value="ai_screening">AI screening</option>
          <option value="one_to_one">One-to-one</option>
          <option value="panel">Panel</option>
        </select>
        <select aria-label="Job" className={SELECT} value={filters.job} onChange={(e) => setFilters({ ...filters, job: e.target.value })}>
          <option value="">All jobs</option>
          {options.jobs.map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
        <select aria-label="Status" className={SELECT} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
          <option value="">Any status</option>
          <option value="scheduled">Scheduled</option>
          <option value="in_progress">Live now</option>
          <option value="completed">Completed or report ready</option>
          <option value="my_scorecard">My open scorecards</option>
          <option value="ai:ready">AI: invited, not taken yet</option>
          <option value="ai:expired">AI: not taken in time</option>
          <option value="cancelled">Cancelled</option>
          <option value="no_show">No-show</option>
        </select>
        {options.people.length > 0 && (
          <select aria-label="Interviewer" className={SELECT} value={filters.interviewer} onChange={(e) => setFilters({ ...filters, interviewer: e.target.value })}>
            <option value="">Any interviewer</option>
            {options.people.map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        )}
        {filtering && (
          <button className="inline-flex items-center gap-1 text-sm text-primary-blue hover:underline" onClick={() => setFilters(NO_FILTERS)}>
            <X className="h-4 w-4" /> Clear
          </button>
        )}
        {filtering && shown && (
          <span className="text-xs text-gray-500">
            {shown.length} of {items?.length ?? 0}
          </span>
        )}
      </div>

      {shown === null ? (
        <div className={`${CARD} h-40 animate-pulse`} />
      ) : view === "calendar" ? (
        <Calendar
          month={month}
          byDay={byDay}
          picked={picked}
          onPick={setPicked}
          onMonth={(d) => {
            setMonth(d);
            setPicked(null);
          }}
          onCancel={cancel}
          onChanged={can("applicants.interview") ? () => load() : undefined}
          onRefresh={refresh}
        />
      ) : shown.length === 0 ? (
        <div className={`${CARD} p-10 text-center text-sm text-gray-500`}>
          {filtering
            ? "No interviews match these filters."
            : range === "upcoming"
              ? "No upcoming interviews."
              : "No interviews in the last 90 days."}
        </div>
      ) : (
        <>
        {capped && (
          <div className={`${CARD} p-3 text-sm text-amber-800 dark:text-amber-200`}>
            Showing the first 500 interviews. Filter by job, interviewer or status to see the rest.
          </div>
        )}
        {waiting.length > 0 && (
          <section className={`${CARD} p-4`}>
            <h2 className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-200">Waiting for the candidate to pick a time</h2>
            <InterviewList interviews={waitingPage.pageItems} showCandidate onCancel={cancel} onChanged={can("applicants.interview") ? () => load() : undefined} onRefresh={refresh} />
            <Pager {...waitingPage} onPage={waitingPage.setPage} noun="interview" className="mt-3" />
          </section>
        )}
        {[...byDayPage.entries()].map(([k, list]) => (
          <section key={k} className={`${CARD} p-4`}>
            <h2 className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-200">
              {apiDate(list[0].scheduled_at).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
            </h2>
            <InterviewList interviews={list} showCandidate onCancel={cancel} onChanged={can("applicants.interview") ? () => load() : undefined} onRefresh={refresh} />
          </section>
        ))}
        <Pager {...listPage} onPage={(p) => { listPage.setPage(p); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          noun="interview" className={`${CARD} px-4 py-2`} />
        </>
      )}
      {managingKits && <QuestionKitsManager onClose={() => setManagingKits(false)} />}
      {emailSettings && <EmailSettingsDialog onClose={() => setEmailSettings(false)} />}
      {feedOpen && (
        <CalendarFeedDialog notice={calendarNotice} onClose={() => { setFeedOpen(false); setCalendarNotice(null); }} />
      )}
    </div>
  );
}

function Calendar({
  month,
  byDay,
  picked,
  onPick,
  onMonth,
  onCancel,
  onChanged,
  onRefresh,
}: {
  month: Date;
  byDay: Map<string, Interview[]>;
  picked: string | null;
  onPick: (k: string | null) => void;
  onMonth: (d: Date) => void;
  onCancel?: (iv: Interview) => void;
  onChanged?: () => void;
  onRefresh?: () => void;
}) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7; // Monday first
  const days = Array.from({ length: 42 }, (_, i) => new Date(month.getFullYear(), month.getMonth(), 1 - lead + i));
  const today = dayKey(new Date());
  const pickedList = picked ? byDay.get(picked) || [] : [];
  const time = (iv: Interview) => apiDate(iv.scheduled_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

  return (
    <div className="space-y-3">
      <div className={`${CARD} p-3`}>
        <div className="mb-2 flex items-center justify-between">
          <button
            aria-label="Previous month"
            className="rounded-md p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700"
            onClick={() => onMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-100">
            {month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
          </h2>
          <button
            aria-label="Next month"
            className="rounded-md p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700"
            onClick={() => onMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg bg-gray-200 text-xs dark:bg-gray-700">
          {WEEKDAYS.map((d) => (
            <div key={d} className="bg-gray-50 px-2 py-1 text-center font-medium text-gray-500 dark:bg-[#1f1f1f]">
              {d}
            </div>
          ))}
          {days.map((d) => {
            const k = dayKey(d);
            const list = byDay.get(k) || [];
            const inMonth = d.getMonth() === month.getMonth();
            return (
              <button
                key={k}
                onClick={() => onPick(list.length ? k : null)}
                aria-label={`${d.toDateString()}: ${list.length} interview${list.length === 1 ? "" : "s"}`}
                className={`min-h-[84px] bg-white p-1.5 text-left align-top dark:bg-[#282727] ${inMonth ? "" : "opacity-50"} ${
                  picked === k ? "ring-2 ring-inset ring-primary-blue" : ""
                }`}
              >
                <span
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                    k === today ? "bg-primary-blue font-semibold text-white" : "text-gray-600 dark:text-gray-300"
                  }`}
                >
                  {d.getDate()}
                </span>
                <span className="mt-0.5 block space-y-0.5">
                  {list.slice(0, 3).map((iv) => (
                    <span
                      key={iv.id}
                      className={`block truncate rounded px-1 py-0.5 text-[10.5px] ${(INTERVIEW_STATUS[iv.status] ?? INTERVIEW_STATUS.scheduled).cls}`}
                    >
                      {time(iv)} {iv.candidate.name}
                    </span>
                  ))}
                  {list.length > 3 && <span className="block text-[10.5px] text-gray-500">+{list.length - 3} more</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {picked && pickedList.length > 0 && (
        <section className={`${CARD} p-4`}>
          <h2 className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-200">
            {apiDate(pickedList[0].scheduled_at).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
          </h2>
          <InterviewList interviews={pickedList} showCandidate onCancel={onCancel} onChanged={onChanged} onRefresh={onRefresh} />
        </section>
      )}
    </div>
  );
}
