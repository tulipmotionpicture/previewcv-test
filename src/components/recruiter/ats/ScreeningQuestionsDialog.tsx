"use client";

import { useEffect, useState } from "react";
import { ClipboardList, Plus, Trash2 } from "lucide-react";
import type { ScreeningQuestion, ScreeningStatus } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";

type QType = ScreeningQuestion["type"];

interface Draft {
  id?: string;
  text: string;
  type: QType;
  optionsText: string; // one per line
  required: boolean;
  koAnswer: "" | "yes" | "no";
  koMin: string;
  koMax: string;
  koAccepted: string[];
}

const TYPES: { value: QType; label: string }[] = [
  { value: "yes_no", label: "Yes / No" },
  { value: "number", label: "Number" },
  { value: "choice", label: "Multiple choice" },
  { value: "text", label: "Short answer" },
];

const MAX = 10;

const blank = (): Draft => ({ text: "", type: "yes_no", optionsText: "", required: true, koAnswer: "", koMin: "", koMax: "", koAccepted: [] });

const fromStored = (q: ScreeningQuestion): Draft => ({
  id: q.id,
  text: q.text,
  type: q.type,
  optionsText: (q.options || []).join("\n"),
  required: q.required,
  koAnswer: q.knockout?.answer ?? "",
  koMin: q.knockout?.min != null ? String(q.knockout.min) : "",
  koMax: q.knockout?.max != null ? String(q.knockout.max) : "",
  koAccepted: q.knockout?.accepted ?? [],
});

const options = (d: Draft) => [...new Set(d.optionsText.split("\n").map((o) => o.trim()).filter(Boolean))];
const num = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v)) ? null : Number(v));

function toInput(d: Draft) {
  const opts = d.type === "choice" ? options(d) : [];
  return {
    id: d.id,
    text: d.text.trim(),
    type: d.type,
    options: opts,
    required: d.required,
    knockout_answer: d.type === "yes_no" && d.koAnswer ? d.koAnswer : null,
    knockout_min: d.type === "number" ? num(d.koMin) : null,
    knockout_max: d.type === "number" ? num(d.koMax) : null,
    knockout_accepted: d.type === "choice" ? d.koAccepted.filter((a) => opts.includes(a)) : [],
  };
}

function problemOf(d: Draft): string | null {
  if (d.text.trim().length < 3) return "Write the question.";
  if (d.type === "choice" && options(d).length < 2) return "Give at least two options, one per line.";
  const lo = num(d.koMin), hi = num(d.koMax);
  if (d.type === "number" && lo != null && hi != null && lo > hi) return "The minimum is above the maximum.";
  return null;
}

/** A job's screening questions. Answers that miss a knockout flag the applicant; nobody is rejected automatically. */
export default function ScreeningQuestionsDialog({ jobId, jobTitle, onClose }: { jobId: number; jobTitle: string; onClose: () => void }) {
  const toast = useToast();
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [counts, setCounts] = useState<Record<ScreeningStatus, number> | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    atsApi
      .screeningQuestions(jobId)
      .then((r) => {
        setDrafts(r.questions.map(fromStored));
        setCounts(r.counts);
      })
      .catch((e) => {
        toast.error(errorMessage(e, "Couldn't load the questions"));
        setDrafts([]);
      });
  }, [jobId, toast]);

  const update = (i: number, patch: Partial<Draft>) => setDrafts((cur) => cur && cur.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const firstProblem = drafts?.map(problemOf).find(Boolean) ?? null;

  const save = async () => {
    if (!drafts || firstProblem) return;
    setSaving(true);
    try {
      const r = await atsApi.saveScreeningQuestions(jobId, drafts.map(toInput));
      setDrafts(r.questions.map(fromStored));
      setCounts(r.counts);
      toast.success(r.questions.length ? "Questions saved. New applicants will be asked them." : "Questions removed.");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the questions"));
    } finally {
      setSaving(false);
    }
  };

  const answered = counts ? counts.passed + counts.failed : 0;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="screening-title">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727]">
        <div className="border-b border-gray-100 p-5 dark:border-gray-700">
          <h2 id="screening-title" className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
            <ClipboardList className="h-5 w-5 text-primary-blue" /> Application questions · {jobTitle}
          </h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            Asked when people apply. Set a <span className="font-medium">knockout</span> answer to flag applicants who don&apos;t meet a
            must-have (e.g. work permit); they&apos;re marked &quot;Failed knockout&quot; so you can filter them, never rejected automatically.
            Applicants don&apos;t see which answers you expect.
          </p>
          {answered > 0 && counts && (
            <p className="mt-2 text-xs text-gray-500">
              {counts.passed} passed · {counts.failed} failed a knockout{counts.pending ? ` · ${counts.pending} still to answer` : ""}. Changing
              the questions keeps the answers already given.
            </p>
          )}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5 text-sm">
          {drafts === null ? (
            <div className="h-24 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
          ) : drafts.length === 0 ? (
            <p className="text-gray-500">No questions yet. Applicants just send their CV.</p>
          ) : (
            drafts.map((d, i) => {
              const opts = options(d);
              return (
                <div key={i} className="space-y-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                  <div className="flex gap-2">
                    <input
                      className={`${INPUT} min-w-0 flex-1`}
                      aria-label={`Question ${i + 1}`}
                      placeholder="e.g. Are you legally allowed to work in India?"
                      maxLength={300}
                      value={d.text}
                      onChange={(e) => update(i, { text: e.target.value })}
                    />
                    <select
                      className={INPUT}
                      aria-label={`Answer type for question ${i + 1}`}
                      value={d.type}
                      onChange={(e) => update(i, { type: e.target.value as QType, koAnswer: "", koMin: "", koMax: "", koAccepted: [] })}
                    >
                      {TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                    <button
                      aria-label={`Remove question ${i + 1}`}
                      className="px-1 text-gray-400 hover:text-red-600"
                      onClick={() => setDrafts((cur) => cur && cur.filter((_, j) => j !== i))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {d.type === "choice" && (
                    <textarea
                      className={`${INPUT} w-full`}
                      rows={3}
                      aria-label={`Options for question ${i + 1}`}
                      placeholder={"Options, one per line"}
                      value={d.optionsText}
                      onChange={(e) => update(i, { optionsText: e.target.value })}
                    />
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-gray-700 dark:text-gray-300">
                    <label className="inline-flex items-center gap-1.5">
                      <input type="checkbox" checked={d.required} onChange={(e) => update(i, { required: e.target.checked })} /> Required
                    </label>
                    {d.type === "yes_no" && (
                      <label className="inline-flex items-center gap-1.5">
                        Knockout: must answer
                        <select className={`${INPUT} py-0.5 text-xs`} value={d.koAnswer} onChange={(e) => update(i, { koAnswer: e.target.value as Draft["koAnswer"] })}>
                          <option value="">(no knockout)</option>
                          <option value="yes">Yes</option>
                          <option value="no">No</option>
                        </select>
                      </label>
                    )}
                    {d.type === "number" && (
                      <span className="inline-flex items-center gap-1.5">
                        Knockout: between
                        <input className={`${INPUT} w-20 py-0.5 text-xs`} inputMode="decimal" aria-label="Minimum" placeholder="min" value={d.koMin} onChange={(e) => update(i, { koMin: e.target.value })} />
                        and
                        <input className={`${INPUT} w-20 py-0.5 text-xs`} inputMode="decimal" aria-label="Maximum" placeholder="max" value={d.koMax} onChange={(e) => update(i, { koMax: e.target.value })} />
                      </span>
                    )}
                    {d.type === "choice" && opts.length >= 2 && (
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        Knockout: accept only
                        {opts.map((o) => (
                          <label key={o} className="inline-flex items-center gap-1 rounded bg-gray-100 px-1.5 py-0.5 dark:bg-gray-800">
                            <input
                              type="checkbox"
                              checked={d.koAccepted.includes(o)}
                              onChange={(e) =>
                                update(i, { koAccepted: e.target.checked ? [...d.koAccepted, o] : d.koAccepted.filter((a) => a !== o) })
                              }
                            />
                            {o}
                          </label>
                        ))}
                        {d.koAccepted.length === 0 && <span className="text-gray-400">(none ticked: no knockout)</span>}
                      </span>
                    )}
                  </div>
                  {problemOf(d) && d.text && <p className="text-xs text-red-600">{problemOf(d)}</p>}
                </div>
              );
            })
          )}
          {drafts && drafts.length < MAX && (
            <button className="inline-flex items-center gap-1 text-sm text-primary-blue hover:underline" onClick={() => setDrafts((cur) => [...(cur || []), blank()])}>
              <Plus className="h-4 w-4" /> Add a question
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-gray-100 p-4 dark:border-gray-700">
          <p className="text-xs text-red-600">{firstProblem}</p>
          <div className="flex gap-2">
            <button className={BTN_SECONDARY} onClick={onClose}>
              Cancel
            </button>
            <button className={BTN_PRIMARY} disabled={saving || drafts === null || !!firstProblem} onClick={save}>
              {saving ? "Saving…" : "Save questions"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
