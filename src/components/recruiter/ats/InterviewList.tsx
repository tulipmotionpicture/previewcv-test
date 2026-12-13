"use client";

import { useState } from "react";
import { Bot, CalendarClock, ClipboardCheck, FileText, Mail, Mic, Scale, Users, Video } from "lucide-react";
import type { Interview } from "@/types/ats";
import { apiDate } from "@/lib/postedDate";
import { Recordings } from "./RecordingPlayer";
import RescheduleDialog from "./RescheduleDialog";
import { AiReportDialog, LiveTranscriptDialog, aiDeadline } from "./AiReportDialog";
import { useAiAvailability } from "./AiScreeningDialog";
import { atsApi } from "@/lib/atsApi";
import { errorMessage } from "./atsUi";
import { useToast } from "@/context/ToastContext";
import type { AiStatus } from "@/types/ats";
import ScorecardsDialog from "./ScorecardsDialog";
import DecisionDialog from "./DecisionDialog";
import { TONE_CHIP } from "./TeamVerdict";
import { recTone, recWords } from "@/lib/hiringSignal";

const AI_STATUS: Record<AiStatus, { label: string; cls: string }> = {
  preparing: { label: "Preparing", cls: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200" },
  ready: { label: "Invited", cls: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-200" },
  in_progress: { label: "Taking it now", cls: "bg-violet-50 text-violet-700 dark:bg-violet-900/30 dark:text-violet-200" },
  scoring: { label: "Writing report", cls: "bg-violet-50 text-violet-700 dark:bg-violet-900/30 dark:text-violet-200" },
  done: { label: "Report ready", cls: "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-200" },
  failed: { label: "Couldn't prepare", cls: "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-200" },
  expired: { label: "Not taken", cls: "bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200" },
  incomplete: { label: "Ended early", cls: "bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200" },
};

export const INTERVIEW_STATUS: Record<string, { label: string; cls: string }> = {
  scheduled: { label: "Scheduled", cls: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-200" },
  in_progress: { label: "Live now", cls: "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-200" },
  completed: { label: "Completed", cls: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200" },
  cancelled: { label: "Cancelled", cls: "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-200" },
  no_show: { label: "No-show", cls: "bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200" },
};

export function interviewTime(iv: Pick<Interview, "scheduled_at" | "duration_minutes">): string {
  const start = apiDate(iv.scheduled_at);
  const end = new Date(start.getTime() + iv.duration_minutes * 60_000);
  const day = start.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const t = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${day}, ${t(start)} – ${t(end)}`;
}

/** Can this interview be joined now (opens 60 min early for interviewers)? */
export function joinable(iv: Interview): boolean {
  if (iv.status !== "scheduled" && iv.status !== "in_progress") return false;
  if (iv.proposed_slots) return false; // no time picked yet
  const start = apiDate(iv.scheduled_at).getTime();
  const now = Date.now();
  return now >= start - 60 * 60_000 && now <= start + (iv.duration_minutes + 120) * 60_000;
}

export function openRoom(iv: Pick<Interview, "id" | "key">) {
  window.open(`/recruiter/interviews/${iv.key ?? iv.id}`, `interview-${iv.id}`, "noopener");
}

interface Props {
  interviews: Interview[];
  showCandidate?: boolean;
  onCancel?: (iv: Interview) => void;
  /** Given when the viewer can change interviews: shows "Change time". */
  onChanged?: () => void;
  /** Reload after a candidate moved stage from the team verdict (shown with showCandidate). */
  onRefresh?: () => void;
}

export default function InterviewList({ interviews, showCandidate = false, onCancel, onChanged, onRefresh }: Props) {
  const [moving, setMoving] = useState<Interview | null>(null);
  const [report, setReport] = useState<Interview | null>(null);
  const [notes, setNotes] = useState<Interview | null>(null);
  const [cards, setCards] = useState<Interview | null>(null);
  const [deciding, setDeciding] = useState<Interview | null>(null);
  const ai = useAiAvailability();
  const toast = useToast();
  if (!interviews.length) return <p className="text-sm text-gray-500">No interviews yet.</p>;
  return (
    <ul className="space-y-2">
      {moving && (
        <RescheduleDialog
          iv={moving}
          onClose={() => setMoving(null)}
          onDone={() => {
            setMoving(null);
            onChanged?.();
          }}
        />
      )}
      {report && (
        <AiReportDialog iv={report} onClose={() => setReport(null)} />
      )}
      {cards && <ScorecardsDialog iv={cards} onClose={() => setCards(null)} />}
      {deciding && <DecisionDialog applicationId={deciding.application_id} onClose={() => setDeciding(null)} onChanged={onRefresh ?? onChanged} />}
      {notes && (
        <LiveTranscriptDialog
          interviewId={notes.id}
          iv={notes}
          title={`${notes.candidate.name ?? "Candidate"} · ${notes.round_name}`}
          canRetry={!!onChanged}
          onClose={() => setNotes(null)}
        />
      )}
      {interviews.map((iv) => {
        const isAi = iv.kind === "ai_screening";
        const st = isAi && iv.ai && iv.status !== "cancelled"
          ? { ...AI_STATUS[iv.ai.status], label: AI_STATUS[iv.ai.status].label + (iv.ai.overall_score != null ? ` · AI score ${iv.ai.overall_score.toFixed(1)}/10` : "") }
          : INTERVIEW_STATUS[iv.status] ?? INTERVIEW_STATUS.scheduled;
        const canJoin = joinable(iv) && iv.my_role;
        return (
          <li key={iv.id} className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-gray-900 dark:text-gray-100">
                  {showCandidate && iv.candidate.name ? `${iv.candidate.name} · ` : ""}
                  {isAi && <Bot className="mr-1 inline h-4 w-4 text-primary-blue" />}
                  {iv.round_name}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300">
                  <CalendarClock className="h-3.5 w-3.5" />{" "}
                  {isAi
                    ? iv.ai?.started_at
                      ? `Taken ${aiDeadline(iv.ai.started_at)} · ${iv.duration_minutes} min`
                      : `Take before ${aiDeadline(iv.ai?.deadline_at ?? null)} · ${iv.duration_minutes} min`
                    : iv.proposed_slots
                      ? "Time not picked yet"
                      : interviewTime(iv)}
                  {iv.mode === "audio" && (
                    <span className="inline-flex items-center gap-0.5">
                      · <Mic className="h-3 w-3" /> audio
                    </span>
                  )}
                  {showCandidate && iv.job_title ? ` · ${iv.job_title}` : ""}
                </p>
                {showCandidate && (iv.candidate.email || iv.stage) && (
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-500">
                    {iv.candidate.email && (
                      <a href={`mailto:${iv.candidate.email}`} className="inline-flex items-center gap-1 hover:text-primary-blue">
                        <Mail className="h-3.5 w-3.5" /> {iv.candidate.email}
                      </a>
                    )}
                    {iv.stage && (
                      <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                        Stage: {iv.stage}
                      </span>
                    )}
                  </p>
                )}
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-500">
                  <Users className="h-3.5 w-3.5" />
                  {isAi ? `AI interviewer · sent by ${iv.created_by}` : iv.interviewers.filter((p) => p.role === "interviewer").map((p) => p.name).join(", ")}
                  {iv.kind === "panel" ? " (panel)" : ""}
                  {iv.question_kit ? ` · kit: ${iv.question_kit.name}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${st.cls}`}>
                  {iv.proposed_slots && iv.status === "scheduled" ? "Awaiting pick" : st.label}
                </span>
                {canJoin && (
                  <button
                    onClick={() => openRoom(iv)}
                    className="inline-flex items-center gap-1 rounded-md bg-primary-blue px-2.5 py-1 text-xs font-medium text-white hover:bg-primary-blue-hover"
                  >
                    <Video className="h-3.5 w-3.5" /> Join
                  </button>
                )}
                {isAi && iv.ai && ["done", "scoring", "incomplete"].includes(iv.ai.status) && (
                  <button onClick={() => setReport(iv)} className="inline-flex items-center gap-1 text-xs font-medium text-primary-blue hover:underline">
                    <FileText className="h-3.5 w-3.5" /> AI report
                  </button>
                )}
                {isAi && iv.ai?.status === "failed" && onChanged && (
                  <button
                    onClick={async () => {
                      try {
                        await atsApi.aiRetry(iv.id);
                        toast.success("Preparing the interview again.");
                        onChanged();
                      } catch (e) {
                        toast.error(e instanceof Error ? e.message : "Couldn't retry");
                      }
                    }}
                    className="text-xs text-primary-blue hover:underline"
                  >
                    Retry
                  </button>
                )}
                {!isAi && ai?.live_summaries && iv.ai_notes !== false && iv.status === "completed" && iv.recordings.length > 0 && (
                  <button onClick={() => setNotes(iv)} className="inline-flex items-center gap-1 text-xs font-medium text-primary-blue hover:underline">
                    <Bot className="h-3.5 w-3.5" /> AI notes
                  </button>
                )}
                {showCandidate && (isAi ? iv.ai?.status === "done" : iv.status === "completed") && (
                  <button
                    onClick={() => setDeciding(iv)}
                    title="Everyone's scorecards for this candidate, and the next step"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary-blue hover:underline"
                  >
                    <Scale className="h-3.5 w-3.5" /> Team verdict
                  </button>
                )}
                {!isAi && onChanged && iv.status === "scheduled" && (
                  <button onClick={() => setMoving(iv)} className="text-xs text-primary-blue hover:underline">
                    Change time
                  </button>
                )}
                {!isAi && onChanged && ai?.live_summaries && (iv.status === "scheduled" || iv.status === "in_progress") && (
                  <button
                    onClick={async () => {
                      const on = iv.ai_notes === false;
                      try {
                        await atsApi.updateInterview(iv.id, { ai_notes: on });
                        toast.success(on ? "AI notes turned on for this interview" : "AI notes turned off for this interview");
                        onChanged();
                      } catch (e) {
                        toast.error(errorMessage(e, "Couldn't change AI notes"));
                      }
                    }}
                    title="A transcript and summary for the team after the interview (uses interview credits)"
                    className="text-xs text-primary-blue hover:underline"
                  >
                    {iv.ai_notes === false ? "AI notes off · Turn on" : "AI notes on · Turn off"}
                  </button>
                )}
                {onCancel && iv.status === "scheduled" && (
                  <button onClick={() => onCancel(iv)} className="text-xs text-red-600 hover:underline">
                    Cancel
                  </button>
                )}
              </div>
            </div>
            {iv.status === "cancelled" && iv.cancel_reason && <p className="mt-1 text-xs text-gray-500">Reason: {iv.cancel_reason}</p>}
            {iv.status === "scheduled" && iv.proposed_slots && (
              <p className="mt-2 rounded-md bg-sky-50 px-2.5 py-1.5 text-xs text-sky-900 dark:bg-sky-900/30 dark:text-sky-100">
                <span className="font-semibold">Waiting for the candidate to pick a time</span> from{" "}
                {iv.proposed_slots
                  .map((t) => apiDate(t).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }))
                  .join(" · ")}
              </p>
            )}
            {iv.reschedule_request && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900 dark:bg-amber-900/30 dark:text-amber-100">
                <span>
                  <span className="font-semibold">Asked for another time:</span> “{iv.reschedule_request.reason}”
                  {iv.reschedule_request.times.length > 0 && ` · suggests ${iv.reschedule_request.times.length} time${iv.reschedule_request.times.length === 1 ? "" : "s"}`}
                </span>
                {onChanged && (
                  <button onClick={() => setMoving(iv)} className="font-semibold underline">
                    Pick a new time
                  </button>
                )}
              </div>
            )}
            {iv.feedback && (iv.feedback.submitted > 0 || iv.status === "completed") && (
              <FeedbackLine iv={iv} onOpen={() => setCards(iv)} />
            )}
            <Recordings iv={iv} />
          </li>
        );
      })}
    </ul>
  );
}

/** "Scorecards 1 of 2 in · Asha: Hire · rated 3.5/5", and a button to read them in full. */
function FeedbackLine({ iv, onOpen }: { iv: Interview; onOpen: () => void }) {
  const fb = iv.feedback!;
  const due = iv.my_role === "interviewer" && !fb.mine_submitted && iv.status === "completed";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
      <span
        className="inline-flex items-center gap-1 font-medium text-gray-700 dark:text-gray-200"
        title="Each interviewer rates the candidate 1–5 on every scorecard skill and gives an overall hire call. Green means hire, red means don't hire."
      >
        <ClipboardCheck className="h-3.5 w-3.5" /> Scorecards {fb.submitted} of {fb.interviewers} in
      </span>
      {fb.items.map((f, i) => (
        <span
          key={`${f.name}-${i}`}
          className={`rounded-md px-1.5 py-0.5 ${TONE_CHIP[recTone(f.recommendation)]}`}
          title={`${f.name}'s call: ${recWords(f.recommendation)}.${f.average != null ? ` Their average skill rating: ${f.average.toFixed(1)} out of 5 (1 poor, 5 excellent).` : ""}`}
        >
          <span className="font-medium">{f.name}</span>: {recWords(f.recommendation)}
          {f.average != null ? ` · rated ${f.average.toFixed(1)}/5` : ""}
        </span>
      ))}
      {fb.hidden > 0 && <span className="text-gray-500">{fb.hidden} more after you submit yours</span>}
      {due && <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">Yours is due</span>}
      <button onClick={onOpen} className="font-medium text-primary-blue hover:underline">
        {due ? "Fill in your scorecard" : "View scorecards"}
      </button>
    </div>
  );
}
