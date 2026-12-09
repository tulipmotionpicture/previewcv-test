"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import type { AtsStage, StageSpec } from "@/types/ats";
import { applicationStatusLabel } from "@/lib/applicationStatus";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, STAGE_COLORS, errorMessage, stageColor } from "./atsUi";

const STATUSES = ["applied", "under_review", "shortlisted", "interview_scheduled", "interviewed", "offered", "accepted", "rejected", "withdrawn"];

interface Props {
  jobId: number;
  jobTitle: string;
  stages: AtsStage[];
  onClose: () => void;
  onSaved: (stages: AtsStage[]) => void;
}

type Row = StageSpec & { key: string; count: number };

/** Rename, reorder, add and remove one job's stages. */
export default function StageEditor({ jobId, jobTitle, stages, onClose, onSaved }: Props) {
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>(() =>
    stages.map((s) => ({ key: String(s.id), id: s.id, name: s.name, maps_to_status: s.maps_to_status, color: s.color, count: s.count ?? 0 })),
  );
  const [saving, setSaving] = useState(false);

  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const swap = (i: number, j: number) =>
    setRows((r) => {
      if (j < 0 || j >= r.length) return r;
      const next = [...r];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const save = async () => {
    setSaving(true);
    try {
      const saved = await atsApi.saveStages(
        jobId,
        rows.map(({ id, name, maps_to_status, color }) => ({ id, name: name.trim(), maps_to_status, color })),
      );
      toast.success("Stages saved");
      onSaved(saved);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the stages"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="stages-title">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727]">
        <div className="flex items-start justify-between border-b border-gray-100 p-5 dark:border-gray-700">
          <div>
            <h2 id="stages-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">Stages for {jobTitle}</h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
              Each stage tells the candidate one status. A stage with candidates in it can be renamed but not removed.
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 space-y-2 overflow-y-auto p-5">
          {rows.map((r, i) => (
            <div key={r.key} className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 p-2 dark:border-gray-700">
              <span className={`h-3 w-3 shrink-0 rounded-full ${stageColor(r.color).dot}`} />
              <input
                aria-label="Stage name"
                className={`${INPUT} min-w-[140px] flex-1`}
                value={r.name}
                maxLength={60}
                onChange={(e) => update(i, { name: e.target.value })}
              />
              <select
                aria-label="Candidate sees"
                className={INPUT}
                value={r.maps_to_status}
                disabled={!!r.id && r.count > 0}
                title={r.id && r.count > 0 ? "Move its candidates out first to change this" : "What the candidate sees"}
                onChange={(e) => update(i, { maps_to_status: e.target.value })}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    Candidate sees: {applicationStatusLabel(s)}
                  </option>
                ))}
              </select>
              <select aria-label="Colour" className={INPUT} value={r.color || "slate"} onChange={(e) => update(i, { color: e.target.value })}>
                {STAGE_COLORS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <span className="w-16 text-right text-xs text-gray-500">{r.count} in it</span>
              <div className="flex">
                <button aria-label="Move up" onClick={() => swap(i, i - 1)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700">
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button aria-label="Move down" onClick={() => swap(i, i + 1)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700">
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  aria-label="Remove stage"
                  disabled={r.count > 0}
                  onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                  className="rounded p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
          <button
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-blue"
            onClick={() =>
              setRows((r) => {
                const at = Math.max(1, r.findIndex((x) => x.maps_to_status === "rejected"));
                const next = [...r];
                next.splice(at, 0, { key: `new-${Date.now()}`, name: "New stage", maps_to_status: "under_review", color: "blue", count: 0 });
                return next;
              })
            }
          >
            <Plus className="h-4 w-4" /> Add stage
          </button>
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-100 p-4 dark:border-gray-700">
          <button className={BTN_SECONDARY} onClick={onClose}>
            Cancel
          </button>
          <button className={BTN_PRIMARY} onClick={save} disabled={saving || rows.some((r) => !r.name.trim())}>
            {saving ? "Saving…" : "Save stages"}
          </button>
        </div>
      </div>
    </div>
  );
}
