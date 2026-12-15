"use client";

import { Fragment, useState } from "react";
import { ChevronDown, ChevronUp, FileText } from "lucide-react";
import type { AtsCard, AtsStage } from "@/types/ats";
import { CARD, initials, shortDate, stageColor } from "./atsUi";
import { InsightPanel, RecommendationBadge, ScoreRing, SkillsSummary, TierBadge } from "./ScoreParts";
import CandidateFacts from "./CandidateFacts";

interface Props {
  rows: AtsCard[];
  stages: AtsStage[];
  loading: boolean;
  selected: Set<number>;
  onToggle: (id: number) => void;
  onToggleAll: (ids: number[], on: boolean) => void;
  onOpen: (id: number) => void;
  onOpenResume: (id: number) => void;
  onMove: (card: AtsCard, stage: AtsStage) => void;
  canMoveTo: (card: AtsCard, stage: AtsStage) => boolean;
  page: number;
  totalPages: number;
  total: number;
  onPage: (page: number) => void;
}

/** The shortlisting table: score, match, AI insight on expand, stage, owner. */
export default function ApplicantTable({
  rows, stages, loading, selected, onToggle, onToggleAll, onOpen, onOpenResume, onMove, canMoveTo,
  page, totalPages, total, onPage,
}: Props) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const ids = rows.map((r) => r.id);
  const allOn = ids.length > 0 && ids.every((id) => selected.has(id));
  const stageById = new Map(stages.map((s) => [s.id, s]));

  return (
    <div className={`${CARD} overflow-hidden`}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-[#2F4269] text-left text-xs font-semibold uppercase tracking-wide text-white">
            <tr>
              <th className="w-10 px-3 py-3">
                <input
                  type="checkbox"
                  aria-label="Select all on this page"
                  checked={allOn}
                  onChange={(e) => onToggleAll(ids, e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300"
                />
              </th>
              <th className="px-3 py-3">Score</th>
              <th className="px-3 py-3">Candidate</th>
              <th className="px-3 py-3">Match</th>
              <th className="px-3 py-3">Stage</th>
              <th className="px-3 py-3">Owner</th>
              <th className="px-3 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className={`divide-y divide-gray-100 dark:divide-gray-700 ${loading ? "opacity-60" : ""}`}>
            {rows.map((r) => {
              const stage = r.stage_id ? stageById.get(r.stage_id) : undefined;
              const name = r.applicant.full_name || "Unnamed candidate";
              const targets = stages.filter((s) => s.id === r.stage_id || canMoveTo(r, s));
              const open = expanded === r.id;
              return (
                <Fragment key={r.id}>
                  <tr className={selected.has(r.id) ? "bg-blue-50/50 dark:bg-blue-900/10" : "hover:bg-gray-50/60 dark:hover:bg-gray-800/30"}>
                    <td className="px-3 py-3 align-top">
                      <input
                        type="checkbox"
                        aria-label={`Select ${name}`}
                        checked={selected.has(r.id)}
                        onChange={() => onToggle(r.id)}
                        className="mt-2.5 h-4 w-4 rounded border-gray-300"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <ScoreRing s={r} />
                        <TierBadge tier={r.relevance_tier} insufficient={r.insufficient_data} />
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <button onClick={() => onOpen(r.id)} className="text-left">
                        <span className="flex items-center gap-1.5 font-semibold text-gray-900 hover:text-primary-blue dark:text-gray-100">
                          {name}
                          {!r.viewed && <span className="h-2 w-2 rounded-full bg-primary-blue" title="Not opened yet" />}
                        </span>
                        <span className="block max-w-[260px] truncate text-xs text-[#60768D] dark:text-gray-400">
                          {r.applicant.email}
                        </span>
                        <span className="block text-[11px] text-gray-400">
                          {shortDate(r.applied_at)}
                          {r.applicant.current_title ? ` · ${r.applicant.current_title}` : ""}
                        </span>
                        <CandidateFacts f={{ ...r.applicant, rejection: r.rejection_reason?.label, screening: r.screening_status }} />
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      <SkillsSummary s={r} />
                      <div className="mt-1 flex flex-wrap gap-1">
                        <RecommendationBadge rec={r.team_recommendation} />
                        {r.tags.map((t) => (
                          <span key={t.id} className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                            {t.name}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <select
                        aria-label={`Stage for ${name}`}
                        value={r.stage_id ?? ""}
                        disabled={targets.length <= 1}
                        onChange={(e) => {
                          const s = stageById.get(Number(e.target.value));
                          if (s) onMove(r, s);
                        }}
                        className={`rounded-md border-0 px-2 py-1 text-xs font-medium ${stageColor(stage?.color).pill}`}
                      >
                        {targets.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-3 text-gray-600 dark:text-gray-300">{r.assigned_member?.name || "—"}</td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => onOpenResume(r.id)}
                          aria-label={`View ${name}'s resume`}
                          className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                        >
                          <FileText className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setExpanded(open ? null : r.id)}
                          aria-expanded={open}
                          aria-label={open ? "Hide insights" : "Show insights"}
                          className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                        >
                          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                  {open && (
                    <tr className="bg-gray-50/60 dark:bg-gray-800/30">
                      <td />
                      <td colSpan={6} className="px-3 pb-4 pt-1">
                        <InsightPanel s={r} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-12 text-center text-sm text-gray-500">
                  No candidates match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-sm dark:border-gray-700">
          <span className="text-gray-500">{total} candidates</span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => onPage(page - 1)}
              className="rounded-md border border-gray-200 px-3 py-1 disabled:opacity-40 dark:border-gray-600"
            >
              Previous
            </button>
            <span className="text-gray-600 dark:text-gray-300">
              Page {page} of {totalPages}
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => onPage(page + 1)}
              className="rounded-md border border-gray-200 px-3 py-1 disabled:opacity-40 dark:border-gray-600"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
