"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Video, X } from "lucide-react";
import type { Interview, InterviewKind, PlanProgress, PlanRound, QuestionKit, Scorecard } from "@/types/ats";
import type { TeamPerson } from "@/types/team";
import { atsApi } from "@/lib/atsApi";
import { teamApi } from "@/lib/teamApi";
import { DURATIONS } from "./HiringTeamDialog";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import QuestionKitsManager from "./QuestionKitsManager";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";
import { useInterviewCreditCost } from "./InterviewCreditCost";
import WhenPicker, { nextQuarter } from "./WhenPicker";
import EveryonesTime, { useZones } from "./EveryonesTime";
import { useAiAvailability } from "./AiScreeningDialog";

interface Props {
  applicationId: number;
  candidateName: string;
  onClose: () => void;
  onScheduled: (iv: Interview) => void;
}


/** Next full hour (plus `days`), as a value for <input type="datetime-local">. */
function nextHour(days = 0): string {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Schedule a video interview; the candidate is emailed an invitation with a join link. */
export default function ScheduleInterviewDialog({ applicationId, candidateName, onClose, onScheduled }: Props) {
  const { recruiter, actor, isTeamMember, teamsEnabled } = useRecruiterAuth();
  const toast = useToast();
  const timezone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);
  const zones = useZones(applicationId);
  const me = isTeamMember && actor?.member_id ? `m:${actor.member_id}` : "owner";

  const [people, setPeople] = useState<{ key: string; name: string }[]>([
    { key: me, name: (isTeamMember ? actor?.name : recruiter?.full_name || recruiter?.company_name) || "Me" },
  ]);
  const [scorecards, setScorecards] = useState<Scorecard[]>([]);
  const [kind, setKind] = useState<InterviewKind>("one_to_one");
  const [roundName, setRoundName] = useState("First interview");
  const [when, setWhen] = useState(() => nextQuarter());
  // AI notes (transcript and summary) after the interview, when the platform offers them.
  const ai = useAiAvailability();
  const [aiNotes, setAiNotes] = useState(true);
  // Self-scheduling: offer a few times and let the candidate pick one.
  const [letPick, setLetPick] = useState(false);
  const [slots, setSlots] = useState<string[]>(() => [nextHour(1), nextHour(2), nextHour(3)]);
  const [duration, setDuration] = useState(45);
  const [interviewers, setInterviewers] = useState<string[]>([me]);
  const [mode, setMode] = useState<"video" | "audio">("video");
  const [instructions, setInstructions] = useState("");
  const [scorecardId, setScorecardId] = useState<number | "">("");
  const [kits, setKits] = useState<QuestionKit[]>([]);
  const [kitId, setKitId] = useState<number | "">("");
  // The job's default kit starts selected until the recruiter picks something else.
  const [defaultKitId, setDefaultKitId] = useState<number | null>(null);
  const kitPicked = useRef(false);
  const [managingKits, setManagingKits] = useState(false);
  const loadKits = () =>
    atsApi
      .questionKits({ applicationId })
      .then((r) => {
        const def = r.default_question_kit_id ?? null;
        setKits(r.kits);
        setDefaultKitId(def);
        setKitId((cur) => {
          if (!kitPicked.current && def) return def;
          return cur && r.kits.some((k) => k.id === cur) ? cur : "";
        });
      })
      .catch(() => {});
  const [saving, setSaving] = useState(false);
  // The job's interview plan: picking a round fills the form in.
  const [plan, setPlan] = useState<PlanRound[]>([]);
  const [progress, setProgress] = useState<PlanProgress[]>([]);
  const [planRoundId, setPlanRoundId] = useState<number | "">("");
  const [teamFirst, setTeamFirst] = useState<string[]>([]);
  const applyRound = (r: PlanRound | undefined) => {
    setPlanRoundId(r?.id ?? "");
    if (!r) return;
    setKind(r.kind);
    setMode(r.mode);
    setRoundName(r.name);
    setDuration(r.duration_minutes);
    if (r.interviewers.length) setInterviewers(r.interviewers.map((p) => p.key));
    if (r.question_kit) {
      kitPicked.current = true;
      setKitId(r.question_kit.id);
    }
    setScorecardId(r.scorecard?.id ?? "");
    setInstructions(r.instructions ?? "");
  };

  useEffect(() => {
    atsApi
      .planProgress(applicationId)
      .then((p) => {
        // The job's hiring-team interviewers are offered first.
        atsApi
          .hiringTeam(p.job_id)
          .then((t) => setTeamFirst(t.interviewers.filter((x) => x.active !== false).map((x) => x.key)))
          .catch(() => {});
        setPlan(p.plan);
        setProgress(p.rounds);
        // Start with the first round this candidate hasn't had yet.
        const open = new Set(["not_scheduled", "cancelled", "no_show"]);
        const next = p.plan.find((r) => open.has(p.rounds.find((x) => x.round_id === r.id)?.status ?? "not_scheduled"));
        if (next) applyRound(next);
      })
      .catch(() => {});
  }, [applicationId]);

  useEffect(() => {
    if (teamsEnabled) {
      teamApi
        .directory()
        .then((dir: TeamPerson[]) => setPeople(dir.map((p) => ({ key: p.key, name: p.name }))))
        .catch(() => {});
    }
    atsApi.scorecards().then(setScorecards).catch(() => {});
    loadKits();
  }, [teamsEnabled]);

  const toggle = (key: string) =>
    setInterviewers((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]));

  const offered = [...new Set(slots.filter(Boolean))];
  const cost = useInterviewCreditCost(kind, duration, interviewers.length);
  const problem =
    !roundName.trim() ? "Give the round a name." :
    letPick && offered.length < 2 ? "Offer at least two different times." :
    letPick && offered.some((s) => new Date(s).getTime() < Date.now() + 30 * 60_000)
      ? "Offer times at least 30 minutes from now." :
    !letPick && !when ? "Pick a date and time." :
    !letPick && new Date(when).getTime() < Date.now() - 5 * 60_000 ? "Pick a time in the future." :
    interviewers.length === 0 ? "Choose at least one interviewer." :
    kind === "panel" && interviewers.length < 2 ? "A panel needs at least two interviewers." : null;

  const save = async (allowConflict = false) => {
    if (problem) return;
    setSaving(true);
    try {
      const iv = await atsApi.scheduleInterview(applicationId, {
        allow_conflict: allowConflict,
        kind,
        mode,
        round_name: roundName.trim(),
        ...(letPick
          ? { slots: offered.map((s) => new Date(s).toISOString()) }
          : { scheduled_at: new Date(when).toISOString() }),
        duration_minutes: duration,
        timezone,
        interviewers,
        candidate_instructions: instructions.trim() || undefined,
        scorecard_template_id: scorecardId || null,
        question_kit_id: kitId || null,
        ai_notes: aiNotes,
        plan_round_id: planRoundId || null,
      });
      toast.success(
        letPick
          ? `${candidateName} has been emailed the ${offered.length} times to pick from.`
          : `Interview scheduled. ${candidateName} has been emailed an invitation.`,
      );
      onScheduled(iv);
    } catch (e) {
      const detail = (e as { detail?: { code?: string; message?: string } }).detail;
      if (detail?.code === "schedule_conflict") {
        setSaving(false);
        if (window.confirm(`${detail.message}\n\nSchedule it anyway?`)) await save(true);
        return;
      }
      toast.error(errorMessage(e, "Couldn't schedule the interview"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="schedule-title">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727]">
        <div className="flex items-start justify-between border-b border-gray-100 p-5 dark:border-gray-700">
          <div>
            <h2 id="schedule-title" className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
              <Video className="h-5 w-5 text-primary-blue" /> Schedule a video interview
            </h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
              With {candidateName}. They join from LetsMakeCV in the browser or app; nothing to install.
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm">
          {plan.length > 0 && (
            <label className="block font-medium text-gray-700 dark:text-gray-200">
              From the job&apos;s interview plan
              <select
                aria-label="Round from the interview plan"
                className={`${INPUT} mt-1 w-full`}
                value={planRoundId}
                onChange={(e) => applyRound(plan.find((r) => r.id === Number(e.target.value)))}
              >
                {plan.map((r, i) => {
                  const st = progress.find((x) => x.round_id === r.id)?.status ?? "not_scheduled";
                  const label = st === "completed" ? "done" : st === "scheduled" || st === "in_progress" ? "scheduled" : "not yet";
                  return (
                    <option key={r.id} value={r.id}>
                      {i + 1}. {r.name} ({label})
                    </option>
                  );
                })}
                <option value="">Another interview (not in the plan)</option>
              </select>
            </label>
          )}
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Interview type">
            {(["one_to_one", "panel"] as const).map((k) => (
              <button
                key={k}
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={`rounded-lg border px-3 py-2 text-left ${kind === k ? "border-primary-blue bg-blue-50 dark:bg-blue-900/20" : "border-gray-200 dark:border-gray-600"}`}
              >
                <span className="block font-medium text-gray-900 dark:text-gray-100">{k === "panel" ? "Panel" : "One-to-one"}</span>
                <span className="text-xs text-gray-500">{k === "panel" ? "Two or more interviewers" : "One interviewer, observers optional"}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4" role="radiogroup" aria-label="Call type">
            {(["video", "audio"] as const).map((m) => (
              <label key={m} className="inline-flex items-center gap-1.5 text-gray-700 dark:text-gray-200">
                <input type="radio" name="iv-mode" checked={mode === m} onChange={() => setMode(m)} />
                {m === "video" ? "Video call" : "Audio only"}
              </label>
            ))}
          </div>

          <label className="block font-medium text-gray-700 dark:text-gray-200">
            Round
            <input className={`${INPUT} mt-1 w-full`} maxLength={80} value={roundName} onChange={(e) => setRoundName(e.target.value)} />
          </label>

          <label className="flex items-center gap-2 text-gray-700 dark:text-gray-200">
            <input type="checkbox" checked={letPick} onChange={(e) => setLetPick(e.target.checked)} />
            Let {candidateName} pick from a few times
          </label>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            {letPick ? (
              <fieldset className="space-y-1.5">
                <legend className="font-medium text-gray-700 dark:text-gray-200">Times to offer</legend>
                {slots.map((s, i) => (
                  <div key={i} className="flex gap-1.5">
                    <input
                      type="datetime-local"
                      aria-label={`Time ${i + 1}`}
                      className={`${INPUT} w-full`}
                      value={s}
                      onChange={(e) => setSlots((cur) => cur.map((x, j) => (j === i ? e.target.value : x)))}
                    />
                    {slots.length > 2 && (
                      <button
                        type="button"
                        aria-label={`Remove time ${i + 1}`}
                        className="px-2 text-gray-400 hover:text-red-600"
                        onClick={() => setSlots((cur) => cur.filter((_, j) => j !== i))}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                {slots.length < 8 && (
                  <button
                    type="button"
                    className="text-xs text-primary-blue hover:underline"
                    onClick={() => setSlots((cur) => [...cur, nextHour(cur.length + 1)])}
                  >
                    + Add a time
                  </button>
                )}
              </fieldset>
            ) : (
              <WhenPicker value={when} onChange={setWhen} />
            )}
            <label className="block font-medium text-gray-700 dark:text-gray-200">
              Length
              <select className={`${INPUT} mt-1`} value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                {[...new Set([...DURATIONS, duration])].sort((a, b) => a - b).map((d) => (
                  <option key={d} value={d}>
                    {d} min
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="-mt-2 text-xs text-gray-500">
            Times are in your time zone ({timezone}). Everyone is emailed the time with its zone named, in
            their own zone when we know it.
            {letPick && " Offered times stay free on your calendar until they pick; a time taken meanwhile is withdrawn."}
          </p>

          <EveryonesTime
            zones={zones}
            times={letPick ? offered : [when]}
            candidateName={candidateName}
            people={people.filter((p) => p.key !== me && interviewers.includes(p.key))}
          />

          <fieldset>
            <legend className="font-medium text-gray-700 dark:text-gray-200">Interviewers</legend>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {[...people]
                .sort((a, b) => Number(teamFirst.includes(b.key)) - Number(teamFirst.includes(a.key)))
                .map((p) => (
                <label
                  key={p.key}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${
                    interviewers.includes(p.key) ? "border-primary-blue bg-blue-50 text-primary-blue dark:bg-blue-900/20" : "border-gray-200 text-gray-600 dark:border-gray-600 dark:text-gray-300"
                  }`}
                >
                  <input type="checkbox" className="sr-only" checked={interviewers.includes(p.key)} onChange={() => toggle(p.key)} />
                  {p.name}
                </label>
              ))}
            </div>
          </fieldset>

          {scorecards.length > 0 && (
            <label className="block font-medium text-gray-700 dark:text-gray-200">
              Scorecard
              <select className={`${INPUT} mt-1 w-full`} value={scorecardId} onChange={(e) => setScorecardId(e.target.value ? Number(e.target.value) : "")}>
                <option value="">Standard (skills, experience, problem solving, communication)</option>
                {scorecards.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div>
            <div className="flex items-center justify-between">
              <span className="font-medium text-gray-700 dark:text-gray-200">Question kit</span>
              <button type="button" className="text-xs font-medium text-primary-blue" onClick={() => setManagingKits(true)}>
                {kits.length ? "Manage kits" : "Create a kit"}
              </button>
            </div>
            <select
              aria-label="Question kit"
              className={`${INPUT} mt-1 w-full`}
              value={kitId}
              onChange={(e) => {
                kitPicked.current = true;
                setKitId(e.target.value ? Number(e.target.value) : "");
              }}
            >
              <option value="">No prepared questions</option>
              {kits.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name} · {k.questions.length} question{k.questions.length === 1 ? "" : "s"}
                  {k.minutes ? ` · ~${k.minutes} min` : ""}
                  {k.id === defaultKitId ? " · Job default" : ""}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-gray-500">
              {defaultKitId && kitId === defaultKitId ? "This job's default kit. " : ""}
              Interviewers see these in the room and tick each one off. The candidate never does.
            </span>
          </div>
          {managingKits && (
            <QuestionKitsManager
              onClose={() => {
                setManagingKits(false);
                loadKits();
              }}
            />
          )}

          <p className="flex items-start gap-2 rounded-lg border border-gray-200 p-3 text-xs text-gray-600 dark:border-gray-600 dark:text-gray-300">
            <span className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full bg-red-500" aria-hidden />
            <span>
              <span className="block font-medium text-gray-800 dark:text-gray-100">Recorded</span>
              Every interview is recorded. The candidate agrees to it before joining; recording starts when you
              admit them and stops when you end the interview. Recordings are deleted after 90 days.
            </span>
          </p>
          {ai?.live_summaries && (
            <label className="flex items-start gap-2 rounded-lg border border-gray-200 p-3 text-xs text-gray-600 dark:border-gray-600 dark:text-gray-300">
              <input type="checkbox" className="mt-0.5" checked={aiNotes} onChange={(e) => setAiNotes(e.target.checked)} />
              <span>
                <span className="block font-medium text-gray-800 dark:text-gray-100">AI notes after the interview</span>
                A transcript and summary for the team, made from the recording. Uses interview credits. You can
                turn this off until the interview ends.
              </span>
            </label>
          )}

          {cost.node}

          <label className="block font-medium text-gray-700 dark:text-gray-200">
            Note to the candidate <span className="font-normal text-gray-400">(optional)</span>
            <textarea
              className={`${INPUT} mt-1 w-full`}
              rows={3}
              maxLength={2000}
              placeholder="Anything to prepare, who they'll meet…"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </label>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-gray-100 p-4 dark:border-gray-700">
          <span className="text-xs text-red-600">{problem}</span>
          <div className="flex gap-2">
            <button className={BTN_SECONDARY} onClick={onClose}>
              Cancel
            </button>
            <button className={BTN_PRIMARY} disabled={!!problem || saving || cost.blocked} onClick={() => save()}>
              {saving ? "Scheduling…" : "Schedule and invite"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
