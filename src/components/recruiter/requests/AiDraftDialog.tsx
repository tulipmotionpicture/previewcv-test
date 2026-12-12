"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import type { JobContentVariant } from "@/types/api";
import { useToast } from "@/context/ToastContext";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "../ats/atsUi";
import { textToHtml } from "./requestsUi";

export interface AiDraftInput {
  title: string;
  jobType: string;
  experienceLevel: string;
  isRemote: boolean;
  currency: string;
  /** Starting text for the "describe the role" note. */
  justification: string;
  requiredSkills: string[];
}

interface Props {
  input: AiDraftInput;
  onClose: () => void;
  onPick: (variant: JobContentVariant) => void;
}

const NOTES = [
  { key: "description", label: "Describe the role", placeholder: "e.g. Leads a team of 4 and works with the finance team" },
  { key: "responsibilities", label: "Key responsibilities", placeholder: "e.g. Monthly close, audits, vendor payments" },
  { key: "requirements", label: "Must-have requirements", placeholder: "e.g. CA or CPA, 5+ years in the region" },
  { key: "skills", label: "Important skills and tools", placeholder: "e.g. SAP, IFRS, Excel" },
] as const;

type NoteKey = (typeof NOTES)[number]["key"];

const PERIOD: Record<string, string> = { yearly: "a year", monthly: "a month", weekly: "a week", hourly: "an hour" };

function variantSalary(v: JobContentVariant): string {
  if (v.salary_min == null && v.salary_max == null) return "";
  const n = (x: number) => x.toLocaleString();
  const range = v.salary_min != null && v.salary_max != null
    ? `${n(v.salary_min)} - ${n(v.salary_max)}`
    : n((v.salary_min ?? v.salary_max) as number);
  return `${v.salary_currency || ""} ${range}${v.salary_type && PERIOD[v.salary_type] ? ` ${PERIOD[v.salary_type]}` : ""}`.trim();
}

/** Asks the job writer (the same one the Create job form uses) for a few drafts and lets the user pick one. */
export default function AiDraftDialog({ input, onClose, onPick }: Props) {
  const toast = useToast();
  const { recruiter } = useRecruiterAuth();
  const [notes, setNotes] = useState<Record<NoteKey, string>>({
    description: input.justification,
    responsibilities: "",
    requirements: "",
    skills: input.requiredSkills.join(", "),
  });
  const [busy, setBusy] = useState(false);
  const [variants, setVariants] = useState<JobContentVariant[] | null>(null);
  const [pick, setPick] = useState(0);

  const generate = async () => {
    setBusy(true);
    try {
      const company = recruiter?.recruiter_type === "individual"
        ? recruiter?.full_name
        : recruiter?.company_name || recruiter?.full_name;
      const res = await api.generateJobContent({
        job_title: input.title.trim(),
        company_name: company || undefined,
        job_type: input.jobType,
        experience_level: input.experienceLevel,
        is_remote: input.isRemote,
        salary_currency: input.currency,
        description_context: notes.description.trim(),
        responsibilities_context: notes.responsibilities.trim(),
        requirements_context: notes.requirements.trim(),
        skills_context: notes.skills.trim(),
      });
      const list = res?.variants || [];
      if (!list.length) toast.error("No draft came back. Try again.");
      setVariants(list.length ? list : null);
      setPick(0);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't write the drafts"));
    } finally {
      setBusy(false);
    }
  };

  const chosen = variants?.[pick];

  const block = (title: string, text?: string | null) =>
    text?.trim() ? (
      <div>
        <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</h4>
        <div className="prose prose-sm max-w-none dark:prose-invert" dangerouslySetInnerHTML={{ __html: textToHtml(text) }} />
      </div>
    ) : null;

  const list = (title: string, items?: string[]) =>
    items?.length ? (
      <div>
        <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</h4>
        <div className="flex flex-wrap gap-1.5">
          {items.map((s) => (
            <span key={s} className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">{s}</span>
          ))}
        </div>
      </div>
    ) : null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-2 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="ai-draft-title">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727]">
        <div className="flex items-start justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-700">
          <div>
            <h2 id="ai-draft-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">Draft the job with AI</h2>
            <p className="text-sm text-gray-500">{input.title}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!variants && (
            <>
              <p className="text-sm text-gray-500">
                All optional. A few words on each helps the drafts fit the role. Salary drafts are in {input.currency}.
              </p>
              {NOTES.map((n) => (
                <label key={n.key} className="block text-sm">
                  <span className="text-gray-600 dark:text-gray-300">{n.label}</span>
                  <textarea rows={2} maxLength={2000} className={`${INPUT} mt-1 w-full`} value={notes[n.key]}
                    placeholder={n.placeholder} disabled={busy}
                    onChange={(e) => setNotes((x) => ({ ...x, [n.key]: e.target.value }))} />
                </label>
              ))}
            </>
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
                <div className="space-y-4 rounded-lg border border-gray-100 p-4 dark:border-gray-700">
                  {block("Description", chosen.description)}
                  {block("Responsibilities", chosen.responsibilities)}
                  {block("Requirements", chosen.requirements)}
                  {list("Required skills", chosen.required_skills)}
                  {list("Preferred skills", chosen.preferred_skills)}
                  {list("Categories", chosen.categories)}
                  {variantSalary(chosen) && (
                    <p className="text-sm text-gray-700 dark:text-gray-300">
                      Suggested salary: {variantSalary(chosen)}
                      <span className="text-gray-500"> (used only if the request has no salary yet)</span>
                    </p>
                  )}
                </div>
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
            <button className={BTN_PRIMARY} disabled={busy} onClick={() => onPick(chosen)}>Use this draft</button>
          ) : (
            <button className={BTN_PRIMARY} disabled={busy} onClick={generate}>{busy ? "Writing..." : "Write drafts"}</button>
          )}
        </div>
      </div>
    </div>
  );
}
