"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Bot, CheckCircle2, MinusCircle, Printer, ShieldAlert, X } from "lucide-react";
import type { AiReport, Interview, LiveTranscript } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { apiDate } from "@/lib/postedDate";
import { useToast } from "@/context/ToastContext";
import { BTN_SECONDARY, errorMessage } from "./atsUi";

const SIGNALS: Record<string, string> = {
  tab_hidden: "Left the interview tab",
  face_missing: "No face on camera",
  multiple_faces: "More than one face",
  camera_covered: "Camera covered or dark",
  left_fullscreen: "Left full screen",
  mic_muted: "Muted the microphone",
};

const END_REASONS: Record<string, string> = {
  completed: "Finished normally",
  time_limit: "Reached the time limit",
  candidate_left: "The candidate left early",
  agent_shutdown: "The call was interrupted",
  mic_muted_too_long: "Ended because the candidate's microphone stayed muted after two reminders",
  camera_off_too_long: "Ended because the candidate's camera stayed off or covered after two reminders",
  no_response: "Ended because the candidate stopped responding after two reminders",
};

function Shell({ title, onClose, onPrint, children }: { title: string; onClose: () => void; onPrint?: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4 print:static print:block print:bg-transparent print:p-0" role="dialog" aria-modal="true" aria-label={title}>
      <div className="ats-print-area flex max-h-[92vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727] print:max-h-none print:max-w-none print:rounded-none print:shadow-none">
        <div className="flex items-center justify-between border-b border-gray-100 p-4 dark:border-gray-700">
          <h2 className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
            <Bot className="h-5 w-5 text-primary-blue" /> {title}
          </h2>
          <div className="flex items-center gap-1 print:hidden">
            {onPrint && (
              <button onClick={onPrint} className={BTN_SECONDARY} title="Print, or save as PDF from the print dialog">
                <Printer className="h-4 w-4" /> Print / PDF
              </button>
            )}
            <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm print:overflow-visible">{children}</div>
      </div>
    </div>
  );
}

/** Print only the open report: a copy goes in its own top-level box and the page is hidden
 *  (see `ats-printing` in globals.css), so nothing behind the dialog or its scroll area cuts it. */
function printReport(details: HTMLDetailsElement | null) {
  const area = document.querySelector(".ats-print-area");
  if (!area) return;
  const wasOpen = details?.open ?? false;
  if (details) details.open = true; // the transcript prints too
  const root = document.createElement("div");
  root.id = "ats-print-root";
  root.appendChild(area.cloneNode(true));
  document.body.appendChild(root);
  document.body.classList.add("ats-printing");
  const dark = document.documentElement.classList.contains("dark");
  document.documentElement.classList.remove("dark"); // print on white, whatever the theme
  const done = () => {
    document.body.classList.remove("ats-printing");
    if (dark) document.documentElement.classList.add("dark");
    root.remove();
    if (details) details.open = wasOpen;
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  window.print();
}

const fmtDate = (s: string | null | undefined) =>
  s ? apiDate(s).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : null;

const Bar = ({ label, value }: { label: string; value: number }) => (
  <div>
    <div className="flex justify-between text-xs text-gray-600 dark:text-gray-300">
      <span>{label}</span>
      <span className="font-semibold tabular-nums">{value}/10</span>
    </div>
    <div className="mt-1 h-1.5 rounded bg-gray-100 dark:bg-gray-800">
      <div className="h-1.5 rounded bg-primary-blue" style={{ width: `${value * 10}%` }} />
    </div>
  </div>
);

/** The key facts at the top of a report (only the ones that are known). */
function Facts({ rows }: { rows: [string, string | null | undefined][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 rounded-lg border border-gray-100 p-3 text-xs sm:grid-cols-2 dark:border-gray-700">
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k} className="flex gap-2">
            <dt className="w-20 shrink-0 text-gray-500">{k}</dt>
            <dd className="min-w-0 truncate font-medium text-gray-900 dark:text-gray-100 print:whitespace-normal">{v}</dd>
          </div>
        ))}
    </dl>
  );
}

const KIND: Record<string, string> = { one_to_one: "1:1", panel: "Panel", ai_screening: "AI screening" };

/** "45 min" from the call's start and end, else the planned length. */
function callLength(iv: Interview): string {
  if (iv.started_at && iv.ended_at) {
    const m = Math.round((apiDate(iv.ended_at).getTime() - apiDate(iv.started_at).getTime()) / 60000);
    if (m > 0) return `${m} min`;
  }
  return `${iv.duration_minutes} min planned`;
}

/** The AI screening report: scores, evidence, questions covered, integrity signals and the transcript. */
export function AiReportDialog({ iv, onClose }: { iv: Interview; onClose: () => void }) {
  const interviewId = iv.id;
  const candidateName = iv.candidate.name ?? "Candidate";
  const toast = useToast();
  const [r, setR] = useState<AiReport | null>(null);
  const transcriptRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    atsApi.aiReport(interviewId).then(setR).catch((e) => toast.error(errorMessage(e, "Couldn't load the report")));
  }, [interviewId, toast]);

  const rep = r?.report;
  const strengths = rep?.evidence.filter((x) => x.type === "strength") ?? [];
  const flags = rep?.evidence.filter((x) => x.type === "red_flag") ?? [];
  const signals = Object.entries(rep?.integrity_signals ?? {});

  return (
    <Shell title={`AI screening · ${candidateName}`} onClose={onClose} onPrint={r?.report ? () => printReport(transcriptRef.current) : undefined}>
      <Facts
        rows={[
          ["Candidate", candidateName],
          ["Email", iv.candidate.email],
          ["Applied for", iv.job_title],
          ["Stage", iv.stage],
          ["Taken", fmtDate(iv.ai?.started_at)],
          ["Sent by", iv.created_by],
        ]}
      />
      {!r ? (
        <div className="h-40 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
      ) : !rep ? (
        <p className="text-gray-600 dark:text-gray-300">
          {r.status === "scoring"
            ? "The interview is over; the report is being written. Check back in a minute."
            : r.status === "incomplete"
              ? "The interview ended before the candidate answered anything, so there's no report."
              : r.error || "No report yet."}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-4">
            <div className="rounded-xl bg-primary-blue/10 px-4 py-3 text-center">
              <p className="text-3xl font-semibold tabular-nums text-primary-blue">{rep.overall_score.toFixed(1)}</p>
              <p className="text-xs text-gray-600 dark:text-gray-300">out of 10</p>
            </div>
            <div className="min-w-[220px] flex-1 space-y-2">
              <Bar label="Technical competence" value={rep.individual_scores.technical_competence} />
              <Bar label="Communication" value={rep.individual_scores.communication_clarity} />
              <Bar label="Fit for the role" value={rep.individual_scores.role_alignment} />
            </div>
          </div>
          <p className="text-gray-800 dark:text-gray-100">{rep.summary}</p>
          <p className="text-xs text-gray-500">
            AI assessment to help you review; it doesn&apos;t decide. {r.end_reason && `${END_REASONS[r.end_reason] ?? r.end_reason}.`}
          </p>

          {(rep.integrity_concerns.length > 0 || signals.length > 0) && (
            <section className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-900/20">
              <h3 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-200">
                <ShieldAlert className="h-4 w-4" /> Integrity
              </h3>
              <ul className="list-disc space-y-0.5 pl-5 text-amber-900 dark:text-amber-100">
                {rep.integrity_concerns.map((c) => (
                  <li key={c}>{c}</li>
                ))}
                {signals.map(([k, v]) => (
                  <li key={k}>
                    {SIGNALS[k] ?? k}: {v.count}×{v.total_ms ? ` (${Math.round(v.total_ms / 1000)} s in all)` : ""}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Strengths</h3>
              <ul className="space-y-1">
                {strengths.map((s) => (
                  <li key={s.detail} className="flex gap-1.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" /> {s.detail}
                  </li>
                ))}
                {!strengths.length && <li className="text-gray-500">None noted.</li>}
              </ul>
            </section>
            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Red flags</h3>
              <ul className="space-y-1">
                {flags.map((s) => (
                  <li key={s.detail} className="flex gap-1.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" /> {s.detail}
                  </li>
                ))}
                {!flags.length && <li className="text-gray-500">None noted.</li>}
              </ul>
            </section>
          </div>

          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Questions</h3>
            <ul className="space-y-2">
              {rep.questions.map((q) => (
                <li key={q.question} className="rounded-lg bg-gray-50 p-2.5 dark:bg-gray-800/60">
                  <p className="flex gap-1.5 font-medium text-gray-800 dark:text-gray-100">
                    {q.covered ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" /> : <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />}
                    {q.question}
                  </p>
                  <p className="mt-0.5 pl-6 text-gray-600 dark:text-gray-300">{q.note}</p>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {r && r.transcript.length > 0 && (
        <details ref={transcriptRef}>
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-gray-500">Transcript</summary>
          <ul className="mt-2 space-y-1.5">
            {r.transcript.map((t, i) => (
              <li key={i}>
                <span className={`font-medium ${t.role === "ai" ? "text-primary-blue" : "text-gray-900 dark:text-gray-100"}`}>
                  {t.role === "ai" ? "AI" : candidateName}:
                </span>{" "}
                {t.text}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Shell>
  );
}

/** AI notes on a live interview: summary and transcript (after you've submitted your scorecard). */
export function LiveTranscriptDialog({ interviewId, title, canRetry, onClose, iv }: {
  interviewId: number; title: string; canRetry: boolean; onClose: () => void;
  /** The interview, for the facts at the top of the report (and its printout). */
  iv?: Interview;
}) {
  const toast = useToast();
  const [t, setT] = useState<LiveTranscript | null>(null);
  const transcriptRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    atsApi.liveTranscript(interviewId).then(setT).catch((e) => toast.error(errorMessage(e, "Couldn't load the AI notes")));
  }, [interviewId, toast]);
  const s = t?.summary;
  const list = (label: string, items?: string[]) =>
    items && items.length > 0 ? (
      <section>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</h3>
        <ul className="list-disc space-y-0.5 pl-5">
          {items.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </section>
    ) : null;

  return (
    <Shell title={`AI notes · ${title}`} onClose={onClose}
      onPrint={t?.visible && t.status === "done" ? () => printReport(transcriptRef.current) : undefined}>
      {iv && (
        <Facts
          rows={[
            ["Candidate", iv.candidate.name ?? "Candidate"],
            ["Email", iv.candidate.email],
            ["Applied for", iv.job_title],
            ["Round", iv.round_name],
            ["Interview", `${KIND[iv.kind] ?? iv.kind}, ${iv.mode === "audio" ? "audio" : "video"}`],
            ["Held", fmtDate(iv.started_at ?? iv.scheduled_at)],
            ["Length", callLength(iv)],
            ["Interviewers", iv.interviewers.filter((x) => x.role === "interviewer").map((x) => x.name).join(", ")],
            ["Stage", iv.stage],
            ["Languages", t?.visible ? t.summary?.language : null],
          ]}
        />
      )}
      {!t ? (
        <div className="h-40 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
      ) : !t.visible ? (
        <div className="space-y-3 text-gray-600 dark:text-gray-300">
          <p>
            {t.reason ??
              (t.status === "none"
                ? "No AI notes for this interview (it wasn't recorded, or AI notes were off)."
                : t.status === "failed"
                  ? `The transcript couldn't be made: ${t.error ?? "unknown error"}`
                  : "The transcript is being made from the recording. Check back in a few minutes.")}
          </p>
          {t.status === "failed" && canRetry && (
            <button
              className={BTN_SECONDARY}
              onClick={async () => {
                await atsApi.retryTranscript(interviewId).catch((e) => toast.error(errorMessage(e)));
                toast.success("Trying again.");
                onClose();
              }}
            >
              Try again
            </button>
          )}
        </div>
      ) : (
        <>
          {s && (
            <>
              <p className="text-gray-800 dark:text-gray-100">{s.overview}</p>
              {s.topics.length > 0 && (
                <section>
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Topics</h3>
                  <dl className="space-y-1.5">
                    {s.topics.map((x) => (
                      <div key={x.topic}>
                        <dt className="font-medium text-gray-800 dark:text-gray-100">{x.topic}</dt>
                        <dd className="text-gray-600 dark:text-gray-300">{x.notes}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                {list("Strengths", s.strengths)}
                {list("Concerns", s.concerns)}
              </div>
              {list("Worth asking next round", s.follow_ups)}
              {list("Their questions", s.candidate_questions)}
              <p className="text-xs text-gray-500">
                AI notes from the interview to help you review; they don&apos;t decide anything. Quotes in other languages are translated.
              </p>
            </>
          )}
          <details ref={transcriptRef}>
            <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-gray-500">Transcript</summary>
            <ul className="mt-2 space-y-1.5">
              {(t.segments ?? []).map((x, i) => (
                <li key={i}>
                  <span className="mr-1 text-xs tabular-nums text-gray-400">{x.start}</span>
                  <span className="font-medium text-gray-900 dark:text-gray-100">{x.speaker}:</span> {x.text}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </Shell>
  );
}

export function aiDeadline(at: string | null): string {
  return at ? apiDate(at).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
}
