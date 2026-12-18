"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Lock, Plus, Trash2, X } from "lucide-react";
import type { AtsStage, AtsTemplate, StageGap, StageList } from "@/types/ats";
import { applicationStatusLabel } from "@/lib/applicationStatus";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, STAGE_COLORS, errorMessage, stageColor } from "./atsUi";
import { useEscape } from "./useEscape";
import { GAPS, GAP_STATUS, STANDARD_EMAIL_STATUSES, effectiveEmail, emailOptions, emailValue, parseEmailValue } from "./stageRules";
import StageListsManager from "./StageListsManager";

interface Props {
  jobId: number;
  jobTitle: string;
  stages: AtsStage[];
  templates: AtsTemplate[];
  /** Can create, change and delete the company's stage lists. */
  canManageLists: boolean;
  onClose: () => void;
  onSaved: (stages: AtsStage[]) => void;
}

interface Row {
  key: string;
  id?: number;
  name: string;
  color: string | null;
  standard: boolean;
  /** Standard stages: their status. Own stages: the status they had when the window opened. */
  status: string;
  email: string;
  count: number;
}

const toRows = (stages: AtsStage[]): Row[] =>
  stages.map((s) => ({
    key: String(s.id),
    id: s.id,
    name: s.name,
    color: s.color,
    standard: !!s.standard,
    status: s.maps_to_status,
    email: emailValue(s.email_mode, s.email_template_id),
    count: s.count ?? 0,
  }));

/** For each row, the gap it's in (the standard stage before it) and what its candidates see. */
function placeRows(rows: Row[]): { gap: string | null; status: string }[] {
  let gap: string | null = null;
  return rows.map((r) => {
    if (r.standard) {
      gap = r.status;
      return { gap: null, status: r.status };
    }
    return { gap, status: gap && gap in GAP_STATUS ? GAP_STATUS[gap as StageGap] : r.status };
  });
}

/** A job's stages: the nine standard ones (only their colour changes) and the company's own
 * stages from Applied to Hired, each with an optional email. Also applies stage lists. */
export default function StageEditor({ jobId, jobTitle, stages, templates, canManageLists, onClose, onSaved }: Props) {
  const toast = useToast();
  const initial = useMemo(() => toRows(stages), [stages]);
  const [rows, setRows] = useState<Row[]>(initial);
  const [saving, setSaving] = useState(false);
  const [lists, setLists] = useState<StageList[]>([]);
  const [applying, setApplying] = useState(false);
  const [savingAs, setSavingAs] = useState<{ name: string; isDefault: boolean } | null>(null);
  const [managing, setManaging] = useState(false);

  useEffect(() => {
    atsApi.stageLists().then(setLists).catch(() => {});
  }, []);

  const placed = placeRows(rows);
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);
  const close = () => {
    if (dirty && !window.confirm("Close without saving your changes?")) return;
    onClose();
  };
  useEscape(close, !managing);
  const ownCount = rows.filter((r) => !r.standard).length;

  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  /** Whether an own stage can move one place up (-1) or down (+1). */
  const canShift = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= rows.length) return false;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    const p = placeRows(next)[j];
    if (!p.gap || !(p.gap in GAP_STATUS)) return false; // own stages stay between Applied and Rejected
    return rows[i].count === 0 || p.status === rows[i].status; // candidates keep what they see
  };

  const shift = (i: number, dir: -1 | 1) =>
    setRows((r) => {
      const next = [...r];
      [next[i], next[i + dir]] = [next[i + dir], next[i]];
      // A standard email the new place doesn't have falls back to none.
      const p = placeRows(next)[i + dir];
      if (next[i + dir].email === "standard" && !STANDARD_EMAIL_STATUSES.has(p.status)) {
        next[i + dir] = { ...next[i + dir], email: "off" };
      }
      return next;
    });

  const addAfter = (gap: string) =>
    setRows((r) => {
      const at = r.findIndex((x) => x.standard && x.status === gap);
      let end = at + 1;
      while (end < r.length && !r[end].standard) end++;
      const taken = new Set(r.map((x) => x.name.trim().toLowerCase()));
      let name = "New stage";
      for (let n = 2; taken.has(name.toLowerCase()); n++) name = `New stage ${n}`;
      const next = [...r];
      next.splice(end, 0, { key: `new-${Date.now()}`, name, color: "blue", standard: false, status: "", email: "off", count: 0 });
      return next;
    });

  const save = async () => {
    setSaving(true);
    try {
      const saved = await atsApi.saveStages(
        jobId,
        rows.map((r) =>
          r.standard
            ? { id: r.id, name: r.name, color: r.color }
            : { id: r.id, name: r.name.trim(), color: r.color, ...parseEmailValue(r.email) },
        ),
      );
      toast.success("Stages saved");
      onSaved(saved);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the stages"));
    } finally {
      setSaving(false);
    }
  };

  const apply = async (list: StageList) => {
    const names = list.stages.map((x) => x.name).join(", ") || "no stages of its own";
    if (!window.confirm(`Use "${list.name}" (${names}) for this job? Its own stages replace this job's own stages; any that still have candidates are kept.`)) return;
    setApplying(true);
    try {
      const res = await atsApi.applyStageList(jobId, list.id);
      toast.success(
        res.kept.length
          ? `Used "${list.name}". Kept ${res.kept.join(", ")}: candidates are still in ${res.kept.length === 1 ? "it" : "them"}.`
          : `Used "${list.name}" for this job`,
      );
      onSaved(res.stages);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't use that stage list"));
    } finally {
      setApplying(false);
    }
  };

  const saveAsList = async () => {
    if (!savingAs) return;
    try {
      const created = await atsApi.saveStageList({ name: savingAs.name.trim(), is_default: savingAs.isDefault, from_job_id: jobId });
      setLists((l) => [...l.map((x) => (created.is_default ? { ...x, is_default: false } : x)), created]);
      setSavingAs(null);
      toast.success(`Saved as "${created.name}"`);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the stage list"));
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="stages-title">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727]">
        <div className="flex items-start justify-between border-b border-gray-100 p-5 dark:border-gray-700">
          <div>
            <h2 id="stages-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">Stages for {jobTitle}</h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
              Every job has the nine standard stages; you can change only their colour. Add your own stages anywhere between
              Applied and Rejected (for example a background check after Offer, or joining after Hired). Candidates in
              your own stage see the status of the standard stage before it. For each of your own stages, choose what the
              candidate is told when they&apos;re moved there.
            </p>
          </div>
          <button onClick={close} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-5 py-3 text-sm dark:border-gray-700">
          <select
            aria-label="Use a stage list"
            className={INPUT}
            value=""
            disabled={applying || dirty || !lists.length}
            title={dirty ? "Save or cancel your changes first" : !lists.length ? "No stage lists yet" : undefined}
            onChange={(e) => {
              const list = lists.find((l) => l.id === Number(e.target.value));
              if (list) void apply(list);
            }}
          >
            <option value="">{lists.length ? "Use a stage list…" : "No stage lists yet"}</option>
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
                {l.is_default ? " (default)" : ""}
              </option>
            ))}
          </select>
          {canManageLists && (
            <>
              <button
                className={BTN_SECONDARY}
                disabled={dirty || !ownCount}
                title={dirty ? "Save your changes first" : !ownCount ? "Add your own stages first" : undefined}
                onClick={() => setSavingAs({ name: "", isDefault: false })}
              >
                Save as a stage list
              </button>
              <button className="text-sm font-medium text-primary-blue" onClick={() => setManaging(true)}>
                Manage stage lists
              </button>
            </>
          )}
          {savingAs && (
            <div className="flex w-full flex-wrap items-center gap-2 pt-1">
              <input
                aria-label="Stage list name"
                className={`${INPUT} min-w-[200px] flex-1`}
                placeholder="Name, for example Engineering"
                maxLength={100}
                value={savingAs.name}
                onChange={(e) => setSavingAs({ ...savingAs, name: e.target.value })}
              />
              <label className="flex items-center gap-1.5 text-gray-700 dark:text-gray-300">
                <input type="checkbox" checked={savingAs.isDefault} onChange={(e) => setSavingAs({ ...savingAs, isDefault: e.target.checked })} />
                Default for new jobs
              </label>
              <button className={BTN_PRIMARY} disabled={!savingAs.name.trim()} onClick={saveAsList}>
                Save
              </button>
              <button className={BTN_SECONDARY} onClick={() => setSavingAs(null)}>
                Cancel
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-5">
          {rows.map((r, i) => {
            const p = placed[i];
            // "Add a stage here" closes each gap an own stage can go in.
            const gapKey = r.standard ? r.status : p.gap;
            const endsGap = (GAPS as string[]).includes(gapKey || "") && (i + 1 >= rows.length || rows[i + 1].standard);
            return (
              <div key={r.key}>
                {r.standard ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 p-2 dark:border-gray-700 dark:bg-[#1f1f1f]">
                    <span className={`h-3 w-3 shrink-0 rounded-full ${stageColor(r.color).dot}`} />
                    <span className="flex min-w-[140px] flex-1 items-center gap-1.5 text-sm font-medium text-gray-900 dark:text-gray-100">
                      {r.name}
                      <Lock className="h-3.5 w-3.5 text-gray-400" aria-label="Standard stage" />
                    </span>
                    <span className="text-xs text-gray-500">Candidate sees: {applicationStatusLabel(r.status)}</span>
                    <select aria-label={`Colour of ${r.name}`} className={INPUT} value={r.color || "slate"} onChange={(e) => update(i, { color: e.target.value })}>
                      {STAGE_COLORS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <span className="w-16 text-right text-xs text-gray-500">{r.count} in it</span>
                  </div>
                ) : (
                  <div className="ml-6 flex flex-wrap items-center gap-2 rounded-lg border border-blue-200 p-2 dark:border-blue-900">
                    <span className={`h-3 w-3 shrink-0 rounded-full ${stageColor(r.color).dot}`} />
                    <input
                      aria-label="Stage name"
                      className={`${INPUT} min-w-[140px] flex-1`}
                      value={r.name}
                      maxLength={60}
                      onChange={(e) => update(i, { name: e.target.value })}
                    />
                    <span className="text-xs text-gray-500">Candidate sees: {applicationStatusLabel(p.status)}</span>
                    <select aria-label={`Colour of ${r.name}`} className={INPUT} value={r.color || "slate"} onChange={(e) => update(i, { color: e.target.value })}>
                      {STAGE_COLORS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={`What ${r.name} tells candidates`}
                      className={`${INPUT} max-w-[290px]`}
                      value={effectiveEmail(r.email, p.status)}
                      title="What the candidate gets (email and app notification) when moved into this stage. You can change it for each move."
                      onChange={(e) => update(i, { email: e.target.value })}
                    >
                      {emailOptions(p.status, templates).map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                      {r.email.startsWith("template:") && !templates.some((t) => `template:${t.id}` === r.email) && (
                        <option value={r.email}>Template (no longer available)</option>
                      )}
                    </select>
                    <span className="w-16 text-right text-xs text-gray-500">{r.count} in it</span>
                    <div className="flex">
                      <button aria-label="Move up" disabled={!canShift(i, -1)} onClick={() => shift(i, -1)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30 dark:hover:bg-gray-700">
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button aria-label="Move down" disabled={!canShift(i, 1)} onClick={() => shift(i, 1)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30 dark:hover:bg-gray-700">
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        aria-label="Remove stage"
                        disabled={r.count > 0}
                        title={r.count > 0 ? "Move its candidates out first" : undefined}
                        onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                        className="rounded p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
                {endsGap ? (
                  <button
                    className="ml-6 mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary-blue"
                    onClick={() => addAfter(gapKey as string)}
                  >
                    <Plus className="h-3.5 w-3.5" /> Add a stage here
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-gray-100 p-4 dark:border-gray-700">
          <p className="text-xs text-gray-500">
            {templates.length ? "" : "To email your own wording from a stage, create a message template first (Templates)."}
          </p>
          <div className="flex gap-2">
            <button className={BTN_SECONDARY} onClick={close}>
              Cancel
            </button>
            <button className={BTN_PRIMARY} onClick={save} disabled={saving || !dirty || rows.some((r) => !r.name.trim())}>
              {saving ? "Saving…" : "Save stages"}
            </button>
          </div>
        </div>
      </div>
      {managing && (
        <StageListsManager
          lists={lists}
          templates={templates}
          onClose={() => setManaging(false)}
          onChanged={setLists}
        />
      )}
    </div>
  );
}
