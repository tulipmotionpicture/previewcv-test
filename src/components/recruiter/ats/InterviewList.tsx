"use client";

import { useState } from "react";
import { CalendarClock, Mic, Users, Video } from "lucide-react";
import type { Interview } from "@/types/ats";
import { apiDate } from "@/lib/postedDate";
import { Recordings } from "./RecordingPlayer";
import RescheduleDialog from "./RescheduleDialog";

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

export function openRoom(id: number) {
  window.open(`/recruiter/interviews/${id}`, `interview-${id}`, "noopener");
}

interface Props {
  interviews: Interview[];
  showCandidate?: boolean;
  onCancel?: (iv: Interview) => void;
  /** Given when the viewer can change interviews: shows "Change time". */
  onChanged?: () => void;
}

export default function InterviewList({ interviews, showCandidate = false, onCancel, onChanged }: Props) {
  const [moving, setMoving] = useState<Interview | null>(null);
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
      {interviews.map((iv) => {
        const st = INTERVIEW_STATUS[iv.status] ?? INTERVIEW_STATUS.scheduled;
        const canJoin = joinable(iv) && iv.my_role;
        return (
          <li key={iv.id} className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-gray-900 dark:text-gray-100">
                  {showCandidate && iv.candidate.name ? `${iv.candidate.name} · ` : ""}
                  {iv.round_name}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300">
                  <CalendarClock className="h-3.5 w-3.5" /> {iv.proposed_slots ? "Time not picked yet" : interviewTime(iv)}
                  {iv.mode === "audio" && (
                    <span className="inline-flex items-center gap-0.5">
                      · <Mic className="h-3 w-3" /> audio
                    </span>
                  )}
                  {showCandidate && iv.job_title ? ` · ${iv.job_title}` : ""}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-500">
                  <Users className="h-3.5 w-3.5" />
                  {iv.interviewers.filter((p) => p.role === "interviewer").map((p) => p.name).join(", ")}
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
                    onClick={() => openRoom(iv.id)}
                    className="inline-flex items-center gap-1 rounded-md bg-primary-blue px-2.5 py-1 text-xs font-medium text-white hover:bg-primary-blue-hover"
                  >
                    <Video className="h-3.5 w-3.5" /> Join
                  </button>
                )}
                {onChanged && iv.status === "scheduled" && (
                  <button onClick={() => setMoving(iv)} className="text-xs text-primary-blue hover:underline">
                    Change time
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
            <Recordings iv={iv} />
          </li>
        );
      })}
    </ul>
  );
}
