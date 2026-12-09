"use client";

import { useEffect, useMemo, useState } from "react";
import { Video, X } from "lucide-react";
import type { Interview, InterviewKind, Scorecard } from "@/types/ats";
import type { TeamPerson } from "@/types/team";
import { atsApi } from "@/lib/atsApi";
import { teamApi } from "@/lib/teamApi";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";

interface Props {
  applicationId: number;
  candidateName: string;
  onClose: () => void;
  onScheduled: (iv: Interview) => void;
}

const DURATIONS = [15, 30, 45, 60, 90];

/** Next full hour, as a value for <input type="datetime-local">. */
function nextHour(): string {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Schedule a video interview; the candidate is emailed an invitation with a join link. */
export default function ScheduleInterviewDialog({ applicationId, candidateName, onClose, onScheduled }: Props) {
  const { recruiter, actor, isTeamMember, teamsEnabled } = useRecruiterAuth();
  const toast = useToast();
  const timezone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);
  const me = isTeamMember && actor?.member_id ? `m:${actor.member_id}` : "owner";

  const [people, setPeople] = useState<{ key: string; name: string }[]>([
    { key: me, name: (isTeamMember ? actor?.name : recruiter?.full_name || recruiter?.company_name) || "Me" },
  ]);
  const [scorecards, setScorecards] = useState<Scorecard[]>([]);
  const [kind, setKind] = useState<InterviewKind>("one_to_one");
  const [roundName, setRoundName] = useState("First interview");
  const [when, setWhen] = useState(nextHour);
  const [duration, setDuration] = useState(45);
  const [interviewers, setInterviewers] = useState<string[]>([me]);
  const [mode, setMode] = useState<"video" | "audio">("video");
  const [recording, setRecording] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [scorecardId, setScorecardId] = useState<number | "">("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (teamsEnabled) {
      teamApi
        .directory()
        .then((dir: TeamPerson[]) => setPeople(dir.map((p) => ({ key: p.key, name: p.name }))))
        .catch(() => {});
    }
    atsApi.scorecards().then(setScorecards).catch(() => {});
    // Start from the company's recording default.
    atsApi.settings().then((s) => setRecording(s.record_interviews_default)).catch(() => {});
  }, [teamsEnabled]);

  const toggle = (key: string) =>
    setInterviewers((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]));

  const problem =
    !roundName.trim() ? "Give the round a name." :
    !when ? "Pick a date and time." :
    new Date(when).getTime() < Date.now() - 5 * 60_000 ? "Pick a time in the future." :
    interviewers.length === 0 ? "Choose at least one interviewer." :
    kind === "panel" && interviewers.length < 2 ? "A panel needs at least two interviewers." : null;

  const save = async () => {
    if (problem) return;
    setSaving(true);
    try {
      const iv = await atsApi.scheduleInterview(applicationId, {
        kind,
        mode,
        round_name: roundName.trim(),
        scheduled_at: new Date(when).toISOString(),
        duration_minutes: duration,
        timezone,
        interviewers,
        recording_enabled: recording,
        candidate_instructions: instructions.trim() || undefined,
        scorecard_template_id: scorecardId || null,
      });
      toast.success(`Interview scheduled. ${candidateName} has been emailed an invitation.`);
      onScheduled(iv);
    } catch (e) {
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

          <div className="grid grid-cols-[1fr_auto] gap-2">
            <label className="block font-medium text-gray-700 dark:text-gray-200">
              Date and time
              <input type="datetime-local" className={`${INPUT} mt-1 w-full`} value={when} onChange={(e) => setWhen(e.target.value)} />
            </label>
            <label className="block font-medium text-gray-700 dark:text-gray-200">
              Length
              <select className={`${INPUT} mt-1`} value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                {DURATIONS.map((d) => (
                  <option key={d} value={d}>
                    {d} min
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="-mt-2 text-xs text-gray-500">Times are in your time zone ({timezone}). The candidate sees the same time with the zone named.</p>

          <fieldset>
            <legend className="font-medium text-gray-700 dark:text-gray-200">Interviewers</legend>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {people.map((p) => (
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

          <label className="flex items-start gap-2 rounded-lg border border-gray-200 p-3 dark:border-gray-600">
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={recording} onChange={(e) => setRecording(e.target.checked)} />
            <span>
              <span className="block font-medium text-gray-800 dark:text-gray-100">Allow recording</span>
              <span className="text-xs text-gray-500">The candidate is asked for consent before joining. You start and stop recording in the room.</span>
            </span>
          </label>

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
            <button className={BTN_PRIMARY} disabled={!!problem || saving} onClick={save}>
              {saving ? "Scheduling…" : "Schedule and invite"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
