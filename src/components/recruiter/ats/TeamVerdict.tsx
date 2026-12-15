"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Bot, ChevronDown, ClipboardCheck, FileText, Info } from "lucide-react";
import type { Interview } from "@/types/ats";
import { VERDICT_TEXT, hiringSignal, recTone, recWords, type HiringSignal } from "@/lib/hiringSignal";
import { apiDate } from "@/lib/postedDate";

export const TONE_CHIP = {
  good: "bg-green-50 text-green-800 dark:bg-green-900/30 dark:text-green-200",
  bad: "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-200",
  neutral: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200",
} as const;

const TONE_BANNER = {
  good: "border-green-200 bg-green-50 text-green-900 dark:border-green-900 dark:bg-green-900/20 dark:text-green-100",
  bad: "border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-900/20 dark:text-red-100",
  neutral: "border-gray-200 bg-gray-50 text-gray-900 dark:border-gray-700 dark:bg-gray-800/50 dark:text-gray-100",
} as const;

/** One line: "2 of 3 interviewers say hire · average rating 3.4/5 · AI screening 7.0/10". */
export function verdictLine(s: HiringSignal): string {
  const parts: string[] = [];
  const said = s.hire + s.noHire;
  if (said) parts.push(`${s.hire} of ${said} interviewer${said === 1 ? "" : "s"} say${said === 1 ? "s" : ""} hire`);
  if (s.avgRating != null) parts.push(`average rating ${s.avgRating.toFixed(1)}/5`);
  if (s.ai) parts.push(`AI screening ${s.ai.score.toFixed(1)}/10`);
  if (s.hidden && said) parts.push("from the scorecards you can see");
  return parts.join(" · ");
}

export function HowToRead() {
  const [open, setOpen] = useState(false);
  return (
    <div className="text-xs text-gray-600 dark:text-gray-300">
      <button onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1 font-medium text-primary-blue hover:underline" aria-expanded={open}>
        <Info className="h-3.5 w-3.5" /> How to read these scores
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul className="mt-1.5 list-disc space-y-1 pl-5">
          <li>
            After each interview, every interviewer fills in a <b>scorecard</b>: they rate the candidate from 1 (poor) to 5 (excellent) on each
            skill, and give an overall call: <b>Strong hire</b>, <b>Hire</b>, <b>Don&apos;t hire</b> or <b>Strong no-hire</b>.
          </li>
          <li>
            &ldquo;Rated 3.4/5&rdquo; is the average of that interviewer&apos;s skill ratings. The call is their own judgement, so it can differ from
            the ratings. When the two don&apos;t match we flag it so you read their notes.
          </li>
          <li>The <b>team verdict</b> weighs every interviewer&apos;s call across all rounds. Strong calls count double.</li>
          <li>The <b>AI screening</b> score is out of 10 and comes from the AI interview. Use it as one input, not the decision.</li>
        </ul>
      )}
    </div>
  );
}

interface Props {
  interviews: Interview[];
  onOpenScorecards?: (iv: Interview) => void;
  onOpenAiReport?: (iv: Interview) => void;
  /** Short form for the candidate panel: banner, checks, no per-round list. */
  compact?: boolean;
}

/** What the whole interview panel thinks of one candidate, across every round. */
export default function TeamVerdict({ interviews, onOpenScorecards, onOpenAiReport, compact = false }: Props) {
  const signal = useMemo(() => hiringSignal(interviews), [interviews]);
  const v = VERDICT_TEXT[signal.verdict];
  const line = verdictLine(signal);
  const rounds = interviews.filter((iv) => iv.status !== "cancelled" && (iv.kind === "ai_screening" ? iv.ai?.overall_score != null : iv.feedback));
  if (signal.verdict === "none" && !signal.ai && !signal.pending && compact) return null;

  return (
    <div className="space-y-3">
      <div className={`rounded-lg border px-3 py-2.5 ${TONE_BANNER[v.tone]}`}>
        <p className="text-sm font-semibold">{v.title}</p>
        {line && <p className="mt-0.5 text-xs opacity-90">{line}</p>}
      </div>

      {signal.checks.length > 0 && (
        <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-900/20 dark:text-amber-100">
          <p className="flex items-center gap-1 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5" /> Before you decide
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {signal.checks.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      {!compact && rounds.length > 0 && (
        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 dark:divide-gray-700 dark:border-gray-700">
          {rounds.map((iv) => {
            const when = apiDate(iv.ai?.started_at ?? iv.scheduled_at).toLocaleDateString(undefined, { day: "numeric", month: "short" });
            if (iv.kind === "ai_screening") {
              return (
                <li key={iv.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
                  <Bot className="h-3.5 w-3.5 text-primary-blue" />
                  <span className="font-medium text-gray-800 dark:text-gray-100">{iv.round_name}</span>
                  <span className="text-gray-500">{when}</span>
                  <span className={`rounded-md px-1.5 py-0.5 ${TONE_CHIP.neutral}`}>AI score {iv.ai!.overall_score!.toFixed(1)}/10</span>
                  {onOpenAiReport && (
                    <button onClick={() => onOpenAiReport(iv)} className="ml-auto inline-flex items-center gap-1 font-medium text-primary-blue hover:underline">
                      <FileText className="h-3.5 w-3.5" /> AI report
                    </button>
                  )}
                </li>
              );
            }
            const fb = iv.feedback!;
            return (
              <li key={iv.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
                <ClipboardCheck className="h-3.5 w-3.5 text-gray-500" />
                <span className="font-medium text-gray-800 dark:text-gray-100">{iv.round_name}</span>
                <span className="text-gray-500">{when}</span>
                {fb.items.map((f, i) => (
                  <span key={`${f.name}-${i}`} className={`rounded-md px-1.5 py-0.5 ${TONE_CHIP[recTone(f.recommendation)]}`}>
                    <span className="font-medium">{f.name}</span>: {recWords(f.recommendation)}
                    {f.average != null ? ` · rated ${f.average.toFixed(1)}/5` : ""}
                  </span>
                ))}
                {fb.hidden > 0 && <span className="text-gray-500">{fb.hidden} hidden from you</span>}
                {iv.status === "scheduled" || iv.status === "in_progress" ? (
                  <span className="text-gray-500">{iv.status === "in_progress" ? "Happening now" : "Not held yet"}</span>
                ) : iv.status === "no_show" && fb.items.length === 0 ? (
                  <span className="text-gray-500">Candidate didn&apos;t show</span>
                ) : fb.submitted < fb.interviewers && (
                  <span className="text-gray-500">
                    {fb.interviewers - fb.submitted} of {fb.interviewers} not in yet
                  </span>
                )}
                {onOpenScorecards && (
                  <button onClick={() => onOpenScorecards(iv)} className="ml-auto font-medium text-primary-blue hover:underline">
                    Scorecards
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <HowToRead />
    </div>
  );
}
