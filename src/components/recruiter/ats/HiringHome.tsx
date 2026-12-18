"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, CalendarClock, ClipboardCheck, FileSignature, Inbox, ListTodo, Plus, RefreshCw, Settings2, Stamp, Users } from "lucide-react";
import { useToast } from "@/context/ToastContext";
import { ReminderForm, reminderTime } from "./RemindMe";
import ReminderSettingsDialog from "./ReminderSettingsDialog";
import RemindersDialog from "./RemindersDialog";
import { atsApi } from "@/lib/atsApi";
import OfferDialog from "@/components/recruiter/offers/OfferDialog";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import type { HiringHome as Home, HomeTask } from "@/types/ats";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { apiDate } from "@/lib/postedDate";
import { BTN_SECONDARY, CARD, errorMessage } from "./atsUi";

const time = (v: string | null) =>
  v ? apiDate(v).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "";
const day = (v: string | null) =>
  v ? apiDate(v).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "";

/** What needs attention today: interviews, scorecards owed, new applicants, offers out,
 *  where each open job's applicants are, and job requests waiting for my approval. */
export default function HiringHome({
  onOpenJob,
  onOpenTab,
}: {
  onOpenJob: (jobId: number) => void;
  onOpenTab: (tab: "interviews" | "offers" | "requests" | "reports" | "jobs") => void;
}) {
  const { can } = useRecruiterAuth();
  const [data, setData] = useState<Home | null>(null);
  // An offer opened from "Offers to send".
  const [offerFor, setOfferFor] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [allReminders, setAllReminders] = useState(false);
  const toast = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await atsApi.home(Intl.DateTimeFormat().resolvedOptions().timeZone));
      setError(null);
    } catch (e) {
      setError(errorMessage(e, "Couldn't load your hiring home"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  // Applicants moved, interviews scheduled, offers answered: refresh.
  useLiveUpdates(() => true, load, { delay: 2000, maxWait: 10000 });

  if (error && !data) {
    return (
      <div className={`${CARD} p-6 text-sm text-gray-600 dark:text-gray-300`}>
        {error}{" "}
        <button className="text-primary-blue underline" onClick={load}>
          Try again
        </button>
      </div>
    );
  }

  const remind = async (id: number, action: "done" | "snooze") => {
    try {
      if (action === "done") await atsApi.doneReminder(id);
      else await atsApi.snoozeReminder(id, 24);
      toast.success(action === "done" ? "Reminder done" : "Snoozed until tomorrow");
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const myToday = data?.interviews_today.filter((i) => i.mine) ?? [];
  // Sections show the first few; the counts are the real totals.
  const totals = {
    today: data?.interviews_today_total ?? data?.interviews_today.length,
    owed: data?.scorecards_owed_total ?? data?.scorecards_owed.length,
    requests: data?.requests_awaiting_me_total ?? data?.requests_awaiting_me?.length,
    reminders: data?.my_reminders_total ?? data?.my_reminders?.length ?? 0,
    openJobs: data?.open_jobs_total ?? data?.jobs?.length ?? 0,
  };
  const openMyScorecards = () => {
    window.history.replaceState(null, "", "/recruiter/dashboard?tab=interviews&show=my_scorecards");
    onOpenTab("interviews");
  };
  const tiles = [
    { label: "Interviews today", value: totals.today, sub: myToday.length ? `${myToday.length} with you` : undefined, onClick: () => onOpenTab("interviews") },
    { label: "Scorecards you owe", value: totals.owed, onClick: openMyScorecards },
    { label: "New applicants (7 days)", value: data?.new_applicants?.total, onClick: () => onOpenTab("jobs") },
    { label: "Offers out", value: can("offers.view") ? data?.offers_out?.total : undefined, onClick: () => onOpenTab("offers") },
    { label: "Requests waiting for you", value: totals.requests, onClick: () => onOpenTab("requests") },
  ].filter((t) => t.value !== undefined);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Hiring home</h1>
          <p className="text-sm text-[#60768D] dark:text-gray-400">What needs your attention today.</p>
        </div>
        <div className="flex gap-2">
          <button className={BTN_SECONDARY} onClick={() => setSettingsOpen(true)} title="Automatic reminders for work left waiting">
            <Settings2 className="h-4 w-4" /> Reminders
          </button>
          {can("reports.view") && (
            <button className={BTN_SECONDARY} onClick={() => onOpenTab("reports")}>
              Reports
            </button>
          )}
          <button className={BTN_SECONDARY} onClick={load} disabled={loading} aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map((t) => {
          const inner = (
            <>
              <p className="text-xs text-[#60768D] dark:text-gray-400">{t.label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-100">{data ? t.value : "–"}</p>
              {t.sub && <p className="text-xs text-[#60768D] dark:text-gray-400">{t.sub}</p>}
            </>
          );
          return (
            <button key={t.label} onClick={t.onClick} className={`${CARD} p-3 text-left hover:border-primary-blue`}>
              {inner}
            </button>
          );
        })}
      </div>

      {data?.my_tasks !== undefined && (
        <MyTasks
          tasks={data.my_tasks}
          total={data.my_tasks_total ?? data.my_tasks.length}
          overdue={data.my_tasks_overdue ?? 0}
          onChanged={load}
        />
      )}

      {data?.team_overdue && data.team_overdue.length > 0 && <TeamOverdueCard rows={data.team_overdue} />}

      {data?.my_reminders !== undefined && (
        <div className={CARD}>
          <div className="flex items-center justify-between gap-2 border-b border-[#E1E8F1] px-4 py-3 dark:border-gray-700">
            <span className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-primary-blue" />
              <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">My reminders</h2>
            </span>
            <span className="flex items-center gap-4">
              {totals.reminders > 0 && (
                <button className="text-sm text-primary-blue hover:underline" onClick={() => setAllReminders(true)}>
                  View all ({totals.reminders})
                </button>
              )}
              {!adding && (
                <button className="inline-flex items-center gap-1 text-sm text-primary-blue" onClick={() => setAdding(true)}>
                  <Plus className="h-4 w-4" /> Add
                </button>
              )}
            </span>
          </div>
          {adding && (
            <div className="border-b border-[#E1E8F1] p-4 dark:border-gray-700">
              <ReminderForm target={null} onCancel={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />
            </div>
          )}
          {data.my_reminders.length === 0 ? (
            <p className="px-4 py-4 text-sm text-[#60768D] dark:text-gray-400">
              No reminders. Use &quot;Remind me&quot; on a candidate or job request, or add one here.
            </p>
          ) : (
            <ul className="divide-y divide-[#E1E8F1] dark:divide-gray-700">
              {data.my_reminders.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
                  <span className="min-w-0">
                    <span className="block text-sm text-gray-900 dark:text-gray-100">{r.note}</span>
                    <span className={`block text-xs ${r.due ? "text-amber-700 dark:text-amber-300" : "text-[#60768D] dark:text-gray-400"}`}>
                      {r.due ? "Due " : ""}{reminderTime(r.remind_at)}
                      {r.about ? " · " : ""}
                      {r.about && (
                        <button className="hover:text-primary-blue"
                          onClick={() => (r.job_id ? onOpenJob(r.job_id) : onOpenTab("requests"))}>{r.about}</button>
                      )}
                    </span>
                  </span>
                  <span className="flex shrink-0 gap-2 text-xs">
                    <button className="text-[#60768D] hover:text-primary-blue" onClick={() => remind(r.id, "snooze")}>Tomorrow</button>
                    <button className="text-primary-blue hover:underline" onClick={() => remind(r.id, "done")}>Done</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Section icon={<CalendarClock className="h-4 w-4" />} title="Today's interviews" empty="No interviews today." items={data?.interviews_today}
          total={totals.today} onViewAll={() => onOpenTab("interviews")}>
          {(i) => (
            <Link key={i.id} href={`/recruiter/interviews/${i.key}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-gray-50 dark:hover:bg-gray-800">
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                  {i.candidate ?? "Candidate"}
                  {i.mine && <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-primary-blue dark:bg-blue-900/30">You</span>}
                </span>
                <span className="block truncate text-xs text-[#60768D] dark:text-gray-400">
                  {[i.job_title, i.round].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="shrink-0 text-sm tabular-nums text-gray-700 dark:text-gray-200">
                {i.status === "in_progress" ? "Live now" : time(i.scheduled_at)}
              </span>
            </Link>
          )}
        </Section>

        <Section icon={<ClipboardCheck className="h-4 w-4" />} title="Scorecards you owe" empty="You're up to date." items={data?.scorecards_owed}
          total={totals.owed} onViewAll={openMyScorecards}>
          {(i) => (
            <Link key={i.id} href={`/recruiter/interviews/${i.key}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-gray-50 dark:hover:bg-gray-800">
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">{i.candidate ?? "Candidate"}</span>
                <span className="block truncate text-xs text-[#60768D] dark:text-gray-400">{[i.job_title, i.round].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="shrink-0 text-xs text-[#60768D] dark:text-gray-400">{day(i.scheduled_at)}</span>
            </Link>
          )}
        </Section>

        {data?.new_applicants && (
          <Section icon={<Inbox className="h-4 w-4" />} title="New applicants this week" empty="No new applicants this week." items={data.new_applicants.jobs}
            onViewAll={() => onOpenTab("jobs")} viewAllLabel="All jobs">
            {(j) => (
              <button key={j.job_id} onClick={() => onOpenJob(j.job_id)} className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800">
                <span className="truncate text-sm text-gray-900 dark:text-gray-100">{j.title}</span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100">{j.count}</span>
              </button>
            )}
          </Section>
        )}

        {data?.offers_out && (
          <Section icon={<FileSignature className="h-4 w-4" />} title="Offers out" empty="No offers waiting for an answer." items={data.offers_out.items}
            total={data.offers_out.total} onViewAll={() => onOpenTab("offers")}>
            {(o) => (
              <button key={o.id} onClick={() => onOpenTab("offers")} className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">{o.candidate ?? "Candidate"}</span>
                  <span className="block truncate text-xs text-[#60768D] dark:text-gray-400">
                    {o.job_title}
                    {o.viewed ? " · Opened" : " · Not opened yet"}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-[#60768D] dark:text-gray-400">{o.expires_at ? `Expires ${day(o.expires_at)}` : ""}</span>
              </button>
            )}
          </Section>
        )}

        {data?.offers_to_send && data.offers_to_send.items.length > 0 && (
          <Section icon={<FileSignature className="h-4 w-4" />} title="Offers to send" empty="" items={data.offers_to_send.items}
            total={data.offers_to_send.total}>
            {(o) => (
              <button key={o.application_id} onClick={() => setOfferFor(o.application_id)} className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">{o.candidate ?? "Candidate"}</span>
                  <span className="block truncate text-xs text-[#60768D] dark:text-gray-400">
                    {o.job_title}
                    {o.draft_offer_id ? " · Draft not sent" : " · No letter yet"}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-[#60768D] dark:text-gray-400">{o.at_offer_since ? `At Offer since ${day(o.at_offer_since)}` : ""}</span>
              </button>
            )}
          </Section>
        )}

        {data?.requests_awaiting_me && data.requests_awaiting_me.length > 0 && (
          <Section icon={<Stamp className="h-4 w-4" />} title="Job requests waiting for your approval" empty="" items={data.requests_awaiting_me}
            total={totals.requests} onViewAll={() => onOpenTab("requests")}>
            {(r) => (
              <button key={r.id} onClick={() => onOpenTab("requests")} className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                    {r.number} {r.title}
                  </span>
                  <span className="block truncate text-xs text-[#60768D] dark:text-gray-400">
                    {r.openings} opening{r.openings === 1 ? "" : "s"}
                    {r.salary ? ` · ${r.salary}` : ""}
                  </span>
                </span>
              </button>
            )}
          </Section>
        )}
      </div>

      {data?.jobs && (
        <div className={CARD}>
          <div className="flex items-center gap-2 border-b border-[#E1E8F1] px-4 py-3 dark:border-gray-700">
            <Users className="h-4 w-4 text-primary-blue" />
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Open jobs: where applicants are now</h2>
            {totals.openJobs > (data.jobs?.length ?? 0) && (
              <button className="ml-auto text-sm text-primary-blue hover:underline" onClick={() => onOpenTab("jobs")}>
                {data.jobs.length} newest of {totals.openJobs}. View all
              </button>
            )}
          </div>
          {data.jobs.length === 0 ? (
            <p className="px-4 py-6 text-sm text-[#60768D] dark:text-gray-400">No open jobs.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#60768D] dark:text-gray-400">
                    <th className="px-4 py-2 font-medium">Job</th>
                    {data.jobs[0].stages.map((s) => (
                      <th key={s.key} className="px-3 py-2 text-right font-medium">
                        {s.label}
                      </th>
                    ))}
                    <th className="px-3 py-2 text-right font-medium" title="Rejected or withdrawn">
                      Closed
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.jobs.map((j) => (
                    <tr key={j.job_id} className="border-t border-[#E1E8F1] dark:border-gray-700">
                      <td className="max-w-[260px] px-4 py-2">
                        <button className="truncate text-left font-medium text-gray-900 hover:text-primary-blue dark:text-gray-100" onClick={() => onOpenJob(j.job_id)}>
                          {j.title}
                        </button>
                      </td>
                      {j.stages.map((s) => (
                        <td key={s.key} className={`px-3 py-2 text-right tabular-nums ${s.count ? "text-gray-900 dark:text-gray-100" : "text-gray-400"}`}>
                          {s.count}
                        </td>
                      ))}
                      <td className="px-3 py-2 text-right tabular-nums text-gray-400">{j.closed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {settingsOpen && <ReminderSettingsDialog onClose={() => setSettingsOpen(false)} />}
      {allReminders && <RemindersDialog onClose={() => setAllReminders(false)} onChanged={load} />}
      {offerFor !== null && (
        <OfferDialog
          applicationId={offerFor}
          onClose={() => {
            setOfferFor(null);
            void load();
          }}
          onChanged={() => void load()}
        />
      )}
    </div>
  );
}

function Section<T>({
  icon,
  title,
  empty,
  items,
  children,
  total,
  onViewAll,
  viewAllLabel,
}: {
  icon: React.ReactNode;
  title: string;
  empty: string;
  items: T[] | undefined;
  children: (item: T) => React.ReactNode;
  /** The real count; "View all" shows when there are more than listed. */
  total?: number;
  onViewAll?: () => void;
  viewAllLabel?: string;
}) {
  const more = items !== undefined && onViewAll && (viewAllLabel ? items.length > 0 : (total ?? 0) > items.length);
  return (
    <div className={CARD}>
      <div className="flex items-center gap-2 border-b border-[#E1E8F1] px-4 py-3 dark:border-gray-700">
        <span className="text-primary-blue">{icon}</span>
        <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</h2>
      </div>
      {items === undefined ? (
        <p className="px-4 py-6 text-sm text-[#60768D] dark:text-gray-400">Loading…</p>
      ) : items.length === 0 ? (
        <p className="px-4 py-6 text-sm text-[#60768D] dark:text-gray-400">{empty}</p>
      ) : (
        <div className="divide-y divide-[#E1E8F1] dark:divide-gray-700">{items.map(children)}</div>
      )}
      {more && (
        <button onClick={onViewAll} className="w-full border-t border-[#E1E8F1] px-4 py-2 text-left text-sm text-primary-blue hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800">
          {viewAllLabel ?? `View all ${total}`}
        </button>
      )}
    </div>
  );
}


const TASK_LABEL: Record<HomeTask["kind"], string> = {
  confirm: "Accept or decline",
  scorecard: "Scorecard",
  decision: "Decide",
  assigned: "Next step",
};

/** Where a task is done: the interview (answers, scorecards) or the candidate in the pipeline. */
function taskHref(t: HomeTask): string {
  if ((t.kind === "scorecard" || t.kind === "confirm") && t.interview_key) return `/recruiter/interviews/${t.interview_key}`;
  return `/recruiter/dashboard?tab=pipeline&job=${t.job_id}&application=${t.application_id}`;
}

function dueText(t: HomeTask): string {
  if (!t.due_at) return "";
  const when = apiDate(t.due_at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return t.overdue ? `Overdue since ${when}` : `Due ${when}`;
}

/** What I'm responsible for, soonest due first. Interview invitations can be answered here. */
function MyTasks({ tasks, total, overdue, onChanged }: { tasks: HomeTask[]; total: number; overdue: number; onChanged: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState<number | null>(null);
  const answer = async (t: HomeTask, response: "accepted" | "declined") => {
    if (!t.interview_id) return;
    setBusy(t.interview_id);
    try {
      await atsApi.respondToInterview(t.interview_id, response);
      toast.success(response === "accepted" ? "Accepted. The organiser is told." : "Declined. The organiser is told.");
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't send your answer"));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className={CARD}>
      <div className="flex items-center justify-between gap-2 border-b border-[#E1E8F1] px-4 py-3 dark:border-gray-700">
        <span className="flex items-center gap-2">
          <ListTodo className="h-4 w-4 text-primary-blue" />
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">My tasks</h2>
          {total > 0 && <span className="text-xs text-[#60768D] dark:text-gray-400">{total}</span>}
        </span>
        {overdue > 0 && (
          <span className="rounded-md bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 dark:bg-red-900/30 dark:text-red-300">
            {overdue} overdue
          </span>
        )}
      </div>
      {tasks.length === 0 ? (
        <p className="px-4 py-4 text-sm text-[#60768D] dark:text-gray-400">Nothing waiting on you.</p>
      ) : (
        <ul className="divide-y divide-[#E1E8F1] dark:divide-gray-700">
          {tasks.map((t) => (
            <li key={`${t.kind}-${t.interview_id ?? ""}-${t.application_id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
              <a href={taskHref(t)} className="min-w-0 hover:text-primary-blue">
                <span className="block truncate text-sm text-gray-900 dark:text-gray-100">
                  <span className="font-medium">{TASK_LABEL[t.kind]}:</span> {t.candidate || "Candidate"}
                  {t.round ? ` · ${t.round}` : ""}
                </span>
                <span className="block text-xs">
                  <span className={t.overdue ? "font-medium text-red-600" : "text-[#60768D] dark:text-gray-400"}>{dueText(t)}</span>
                  <span className="text-[#60768D] dark:text-gray-400"> · {t.job_title}</span>
                </span>
              </a>
              {t.kind === "confirm" && t.interview_id && (
                <span className="flex shrink-0 gap-2 text-xs">
                  <button disabled={busy === t.interview_id} onClick={() => answer(t, "accepted")} className="rounded bg-primary-blue px-2 py-1 font-medium text-white disabled:opacity-50">
                    Accept
                  </button>
                  <button disabled={busy === t.interview_id} onClick={() => answer(t, "declined")} className="font-medium text-red-600 hover:underline disabled:opacity-50">
                    Decline
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** For people who run hiring: who on the team has something overdue. */
function TeamOverdueCard({ rows }: { rows: NonNullable<Home["team_overdue"]> }) {
  const cell = (n: number) => <td className={`px-3 py-2 text-right tabular-nums ${n ? "font-medium text-red-600" : "text-[#60768D]"}`}>{n || "–"}</td>;
  return (
    <div className={CARD}>
      <div className="flex items-center gap-2 border-b border-[#E1E8F1] px-4 py-3 dark:border-gray-700">
        <Users className="h-4 w-4 text-primary-blue" />
        <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Overdue across the team</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs text-[#60768D] dark:text-gray-400">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Person</th>
              <th className="px-3 py-2 text-right font-medium">Not answered</th>
              <th className="px-3 py-2 text-right font-medium">Scorecards</th>
              <th className="px-3 py-2 text-right font-medium">Decisions</th>
              <th className="px-3 py-2 text-right font-medium">Candidates waiting</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E1E8F1] dark:divide-gray-700">
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="px-4 py-2 text-gray-900 dark:text-gray-100">{r.name}</td>
                {cell(r.confirm)}
                {cell(r.scorecard)}
                {cell(r.decision)}
                {cell(r.assigned)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
