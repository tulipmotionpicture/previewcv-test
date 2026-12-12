"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import type { JobContentVariant } from "@/types/api";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "../ats/atsUi";
import { textToHtml } from "./requestsUi";

export interface AiDraftInput {
  title: string;
  employmentType: string | null;
  experienceMin: number | null;
  workMode: string | null;
  currency: string;
  skills: string[];
  justification: string;
}

interface Props {
  input: AiDraftInput;
  onClose: () => void;
  onPick: (html: string, skills: string[]) => void;
}

const levelFor = (years: number | null) =>
  years == null ? "mid" : years < 1 ? "entry" : years < 3 ? "junior" : years < 5 ? "mid" : years < 10 ? "senior" : "lead";

/** The job description as HTML: summary, then responsibilities and requirements. */
export function variantHtml(v: JobContentVariant): string {
  let html = textToHtml(v.description);
  if (v.responsibilities?.trim()) html += `<h3>Responsibilities</h3>${textToHtml(v.responsibilities)}`;
  if (v.requirements?.trim()) html += `<h3>Requirements</h3>${textToHtml(v.requirements)}`;
  return html;
}

/** Asks the job writer for a few drafts of the description and lets the user pick one. */
export default function AiDraftDialog({ input, onClose, onPick }: Props) {
  const toast = useToast();
  const [notes, setNotes] = useState(input.justification);
  const [busy, setBusy] = useState(false);
  const [variants, setVariants] = useState<JobContentVariant[] | null>(null);
  const [pick, setPick] = useState(0);

  const generate = async () => {
    setBusy(true);
    try {
      const res = await api.generateJobContent({
        job_title: input.title.trim(),
        job_type: input.employmentType || "full_time",
        experience_level: levelFor(input.experienceMin),
        is_remote: input.workMode === "remote",
        salary_currency: input.currency,
        description_context: notes.trim(),
        skills_context: input.skills.join(", "),
      });
      const list = res?.variants || [];
      if (!list.length) toast.error("No draft came back. Try again.");
      setVariants(list.length ? list : null);
      setPick(0);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't draft the description"));
    } finally {
      setBusy(false);
    }
  };

  const chosen = variants?.[pick];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-2 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="ai-draft-title">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727]">
        <div className="flex items-start justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-700">
          <div>
            <h2 id="ai-draft-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">Draft the description with AI</h2>
            <p className="text-sm text-gray-500">{input.title}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!variants && (
            <label className="block text-sm">
              <span className="text-gray-600 dark:text-gray-300">Anything the description should mention (optional)</span>
              <textarea rows={4} maxLength={2000} className={`${INPUT} mt-1 w-full`} value={notes}
                placeholder="e.g. Leads a team of 4, works with the finance team, travel to Riyadh twice a month"
                onChange={(e) => setNotes(e.target.value)} />
            </label>
          )}
          {busy && <p className="text-sm text-gray-500">Writing drafts. This can take up to a minute...</p>}
          {variants && (
            <>
              <div className="flex flex-wrap gap-1.5">
                {variants.map((v, i) => (
                  <button key={i} onClick={() => setPick(i)}
                    className={`rounded-full border px-3 py-1 text-xs ${pick === i
                      ? "border-primary-blue bg-primary-blue/10 text-primary-blue"
                      : "border-gray-200 text-gray-600 dark:border-gray-700 dark:text-gray-300"}`}>
                    {v.label || `Draft ${i + 1}`}
                  </button>
                ))}
              </div>
              {chosen && (
                <div className="prose prose-sm max-w-none rounded-lg border border-gray-100 p-4 dark:prose-invert dark:border-gray-700"
                  dangerouslySetInnerHTML={{ __html: variantHtml(chosen) }} />
              )}
            </>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 px-5 py-3 dark:border-gray-700">
          <button className={BTN_SECONDARY} onClick={onClose}>Cancel</button>
          {variants && (
            <button className={BTN_SECONDARY} disabled={busy} onClick={generate}>Try again</button>
          )}
          {variants && chosen ? (
            <button className={BTN_PRIMARY} onClick={() => onPick(variantHtml(chosen), chosen.required_skills || [])}>
              Use this draft
            </button>
          ) : (
            <button className={BTN_PRIMARY} disabled={busy} onClick={generate}>{busy ? "Writing..." : "Write drafts"}</button>
          )}
        </div>
      </div>
    </div>
  );
}
