"use client";

import { useEffect, useState } from "react";
import { NOTICE_PERIODS, type AtsFilters } from "@/types/ats";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT } from "./atsUi";

/** The profile and CV filters: everything beyond name, tag, assignee and match. */
export type ProfileFilters = Pick<
  AtsFilters,
  | "location"
  | "skills"
  | "education"
  | "notice_period"
  | "keyword"
  | "current_salary_min"
  | "current_salary_max"
  | "expected_salary_min"
  | "expected_salary_max"
  | "screening"
>;

export const profileFilterCount = (f: ProfileFilters) =>
  Object.values(f).filter((v) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== "")).length;

const num = (v: string): number | undefined => {
  const n = parseFloat(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

interface Props {
  /** Show the screening filter (a job's pipeline; the Candidates page has no single job). */
  withScreening?: boolean;
  value: ProfileFilters;
  onApply: (next: ProfileFilters) => void;
  onClose: () => void;
}

/** Edits a draft and applies it in one go, so typing doesn't reload the board on every key. */
export default function MoreFilters({ value, onApply, onClose, withScreening = false }: Props) {
  const [draft, setDraft] = useState<ProfileFilters>(value);
  const [skillsText, setSkillsText] = useState((value.skills || []).join(", "));
  useEffect(() => {
    setDraft(value);
    setSkillsText((value.skills || []).join(", "));
  }, [value]);

  const set = <K extends keyof ProfileFilters>(k: K, v: ProfileFilters[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const notice = new Set(draft.notice_period || []);

  const apply = () => {
    const skills = skillsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);
    onApply({
      ...draft,
      skills: skills.length ? skills : undefined,
      location: draft.location?.trim() || undefined,
      education: draft.education?.trim() || undefined,
      keyword: draft.keyword?.trim() || undefined,
    });
  };

  const salary = (label: string, min: keyof ProfileFilters, max: keyof ProfileFilters) => (
    <div>
      <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">{label} (LPA)</span>
      <div className="flex items-center gap-2">
        <input
          className={`${INPUT} w-24`}
          inputMode="decimal"
          placeholder="Min"
          aria-label={`${label} minimum`}
          value={(draft[min] as number | undefined) ?? ""}
          onChange={(e) => set(min, num(e.target.value) as never)}
        />
        <span className="text-gray-400">–</span>
        <input
          className={`${INPUT} w-24`}
          inputMode="decimal"
          placeholder="Max"
          aria-label={`${label} maximum`}
          value={(draft[max] as number | undefined) ?? ""}
          onChange={(e) => set(max, num(e.target.value) as never)}
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-4 rounded-xl border border-[#E1E8F1] bg-white p-4 dark:border-gray-700 dark:bg-[#282727]">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Location</span>
          <input
            className={`${INPUT} w-full`}
            placeholder="City, state or country"
            value={draft.location || ""}
            onChange={(e) => set("location", e.target.value)}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Skills (all of them)</span>
          <input
            className={`${INPUT} w-full`}
            placeholder="Python, FastAPI, PostgreSQL"
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Education</span>
          <input
            className={`${INPUT} w-full`}
            placeholder="B.Tech, MBA, university…"
            value={draft.education || ""}
            onChange={(e) => set("education", e.target.value)}
          />
        </label>
        <label className="block sm:col-span-2 lg:col-span-3">
          <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Anywhere in the CV</span>
          <input
            className={`${INPUT} w-full`}
            placeholder="e.g. Celery, payments, team lead"
            value={draft.keyword || ""}
            onChange={(e) => set("keyword", e.target.value)}
          />
        </label>
        {salary("Current salary", "current_salary_min", "current_salary_max")}
        {salary("Expected salary", "expected_salary_min", "expected_salary_max")}
        {withScreening && (
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-300">
            Screening questions
            <select
              className={`${INPUT} mt-1 w-full`}
              value={draft.screening || ""}
              onChange={(e) => set("screening", (e.target.value || undefined) as ProfileFilters["screening"])}
            >
              <option value="">Any</option>
              <option value="passed">Passed</option>
              <option value="failed">Failed a knockout</option>
              <option value="pending">Not answered yet</option>
            </select>
          </label>
        )}
        <fieldset>
          <legend className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Notice period</legend>
          <div className="flex flex-wrap gap-1.5">
            {NOTICE_PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={notice.has(p)}
                onClick={() => {
                  const next = new Set(notice);
                  if (next.has(p)) next.delete(p);
                  else next.add(p);
                  set("notice_period", next.size ? [...next] : undefined);
                }}
                className={`rounded-full px-2.5 py-1 text-xs ${
                  notice.has(p)
                    ? "bg-primary-blue text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300"
                }`}
              >
                {p === "Immediately Available" ? "Immediate" : p}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Salary and notice period come from what candidates share on LetsMakeCV; people who haven&apos;t shared them
        don&apos;t match those filters.
      </p>
      <div className="flex justify-end gap-2">
        <button className={BTN_SECONDARY} onClick={onClose}>
          Close
        </button>
        <button className={BTN_PRIMARY} onClick={apply}>
          Apply filters
        </button>
      </div>
    </div>
  );
}
