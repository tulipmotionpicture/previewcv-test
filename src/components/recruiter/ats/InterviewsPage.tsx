"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, List, ListChecks, Mail } from "lucide-react";
import type { Interview, InterviewSummary } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { apiDate } from "@/lib/postedDate";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import InterviewList, { INTERVIEW_STATUS } from "./InterviewList";
import QuestionKitsManager from "./QuestionKitsManager";
import EmailSettingsDialog from "./EmailSettingsDialog";
import CalendarFeedDialog from "./CalendarFeedDialog";
import { BTN_SECONDARY, CARD, errorMessage } from "./atsUi";

type Range = "upcoming" | "past";
type View = "list" | "calendar";

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** All the company's interviews (or just mine): counts, a list by day, or a month calendar. */
export default function InterviewsPage() {
  const { can } = useRecruiterAuth();
  const toast = useToast();
  const [view, setView] = useState<View>("list");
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

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const load = useCallback(async () => {
    setItems(null);
    const now = new Date();
    try {
      if (view === "calendar") {
        // The whole grid, including the days from neighbouring months it shows.
        const from = new Date(month.getFullYear(), month.getMonth(), 1 - 7);
        const to = new Date(month.getFullYear(), month.getMonth() + 1, 7);
        setItems(await atsApi.interviews({ from: from.toISOString(), to: to.toISOString(), mine }));
      } else {
        const dayAgo = new Date(now.getTime() - 24 * 3600_000).toISOString();
        const list = await atsApi.interviews(
          range === "upcoming"
            ? { from: dayAgo, mine }
            : { from: new Date(now.getTime() - 90 * 24 * 3600_000).toISOString(), to: now.toISOString(), mine },
        );
        const open = (iv: Interview) => iv.status === "scheduled" || iv.status === "in_progress";
        setItems(range === "upcoming" ? list.filter(open) : list.filter((iv) => !open(iv)).reverse());
      }
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't load interviews"));
      setItems([]);
    }
    atsApi.interviewSummary(tz).then(setSummary).catch(() => {});
  }, [view, range, mine, month, toast, tz]);

  useEffect(() => {
    load();
  }, [load]);

  const byDay = useMemo(() => {
    const m = new Map<string, Interview[]>();
    (items || []).forEach((iv) => {
      if (iv.proposed_slots) return; // no time yet: listed under "Waiting" instead
      const k = dayKey(apiDate(iv.scheduled_at));
      m.set(k, [...(m.get(k) || []), iv]);
    });
    return m;
  }, [items]);
  const waiting = useMemo(() => (items || []).filter((iv) => iv.proposed_slots && iv.status === "scheduled"), [items]);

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
          <button className={BTN_SECONDARY} onClick={() => setFeedOpen(true)} title="Add my interviews to Google, Outlook or Apple Calendar">
            <CalendarPlus className="h-4 w-4" /> Calendar link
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

      {items === null ? (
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
          onChanged={can("applicants.interview") ? load : undefined}
        />
      ) : items.length === 0 ? (
        <div className={`${CARD} p-10 text-center text-sm text-gray-500`}>
          {range === "upcoming" ? "No upcoming interviews." : "No interviews in the last 90 days."}
        </div>
      ) : (
        <>
        {waiting.length > 0 && (
          <section className={`${CARD} p-4`}>
            <h2 className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-200">Waiting for the candidate to pick a time</h2>
            <InterviewList interviews={waiting} showCandidate onCancel={cancel} onChanged={can("applicants.interview") ? load : undefined} />
          </section>
        )}
        {[...byDay.entries()].map(([k, list]) => (
          <section key={k} className={`${CARD} p-4`}>
            <h2 className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-200">
              {apiDate(list[0].scheduled_at).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
            </h2>
            <InterviewList interviews={list} showCandidate onCancel={cancel} onChanged={can("applicants.interview") ? load : undefined} />
          </section>
        ))}
        </>
      )}
      {managingKits && <QuestionKitsManager onClose={() => setManagingKits(false)} />}
      {emailSettings && <EmailSettingsDialog onClose={() => setEmailSettings(false)} />}
      {feedOpen && <CalendarFeedDialog onClose={() => setFeedOpen(false)} />}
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
}: {
  month: Date;
  byDay: Map<string, Interview[]>;
  picked: string | null;
  onPick: (k: string | null) => void;
  onMonth: (d: Date) => void;
  onCancel?: (iv: Interview) => void;
  onChanged?: () => void;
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
          <InterviewList interviews={pickedList} showCandidate onCancel={onCancel} onChanged={onChanged} />
        </section>
      )}
    </div>
  );
}
