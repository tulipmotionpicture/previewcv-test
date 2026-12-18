"use client";

import type { StageOwner, StageOwnerMode } from "@/types/ats";
import { INPUT, stageColor } from "./atsUi";

/** One stage's owner setting while it's edited. */
export interface OwnerDraft {
  mode: StageOwnerMode;
  people: string[];
}

export const toOwnerDrafts = (stages: StageOwner[]): Record<number, OwnerDraft> =>
  Object.fromEntries(
    stages.filter((s) => s.can_set).map((s) => [
      s.stage_id,
      // People who left are dropped on load (the server names them in the warning).
      { mode: s.mode, people: s.mode === "people" ? s.people.filter((p) => p.name !== "Former member").map((p) => p.key) : [] },
    ]),
  );

interface Props {
  stages: StageOwner[];
  drafts: Record<number, OwnerDraft>;
  saved: Record<number, OwnerDraft>;
  members: { key: string; name: string }[];
  /** The hiring manager's name, if the job has one. */
  hiringManager: string | null;
  canEdit: boolean;
  chip: (active: boolean, disabled: boolean) => string;
  onChange: (stageId: number, draft: OwnerDraft) => void;
}

/** Who becomes a candidate's owner when they arrive at each stage. */
export default function StageOwnersTab({ stages, drafts, saved, members, hiringManager, canEdit, chip, onChange }: Props) {
  return (
    <>
      <p className="text-gray-600 dark:text-gray-400">
        When someone arrives at a stage, this person becomes the candidate&apos;s owner: they&apos;re told, and reminded if
        nothing happens. With several people, whoever has the fewest candidates gets the next one. At Applied, new
        applicants are shared among the recruiters on the Team tab.
      </p>
      <ul className="space-y-2">
        {stages.filter((s) => s.can_set).map((s) => {
          const d = drafts[s.stage_id];
          if (!d) return null;
          const edited = JSON.stringify(d) !== JSON.stringify(saved[s.stage_id]);
          return (
            <li key={s.stage_id} className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`h-3 w-3 shrink-0 rounded-full ${stageColor(s.color).dot}`} />
                <span className="min-w-[130px] flex-1 font-medium text-gray-900 dark:text-gray-100">{s.name}</span>
                <select
                  aria-label={`Owner at ${s.name}`}
                  className={`${INPUT} min-w-[240px]`}
                  value={d.mode}
                  disabled={!canEdit}
                  onChange={(e) => onChange(s.stage_id, { mode: e.target.value as StageOwnerMode, people: d.people })}
                >
                  <option value="keep">Keep the current owner</option>
                  <option value="hiring_manager">
                    The hiring manager{hiringManager ? ` (${hiringManager})` : ""}
                  </option>
                  <option value="people" disabled={!members.length}>People I choose</option>
                </select>
              </div>
              {d.mode === "people" && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {members.map((p) => {
                    const on = d.people.includes(p.key);
                    return (
                      <button
                        key={p.key}
                        type="button"
                        disabled={!canEdit}
                        aria-pressed={on}
                        className={chip(on, !canEdit)}
                        onClick={() =>
                          onChange(s.stage_id, { mode: "people", people: on ? d.people.filter((k) => k !== p.key) : [...d.people, p.key] })
                        }
                      >
                        {p.name}
                      </button>
                    );
                  })}
                  {!d.people.length && <span className="text-xs text-amber-700 dark:text-amber-300">Choose at least one person.</span>}
                </div>
              )}
              {!edited && s.warning && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{s.warning}</p>}
              {!edited && s.next && s.people.length > 1 && (
                <p className="mt-2 text-xs text-gray-500">Next candidate: {s.next.name}</p>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
