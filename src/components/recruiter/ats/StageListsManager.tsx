"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from "lucide-react";
import type { StandardEmails, AtsTemplate, StageGap, StageList, StageListStage } from "@/types/ats";
import { applicationStatusLabel } from "@/lib/applicationStatus";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, STAGE_COLORS, errorMessage, stageColor } from "./atsUi";
import { useEscape } from "./useEscape";
import { GAPS, GAP_STATUS, STANDARD_EMAIL_STATUSES, STANDARD_TOLD, emailValue, gapLabel, parseEmailValue } from "./stageRules";
import ToldSelect from "./ToldSelect";

interface Props {
  lists: StageList[];
  templates: AtsTemplate[];
  onClose: () => void;
  onChanged: (lists: StageList[]) => void;
}

interface Draft {
  id?: number;
  name: string;
  isDefault: boolean;
  told: StandardEmails;
  stages: (StageListStage & { key: string })[];
}

const gapRank = (g: StageGap) => GAPS.indexOf(g);

/** The company's stage lists: sets of its own stages to reuse across jobs. Changing a list
 * never changes jobs that already use it. */
export default function StageListsManager({ lists, templates, onClose, onChanged }: Props) {
  const toast = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  useEscape(() => (draft ? setDraft(null) : onClose()));

  const edit = (l?: StageList) =>
    setDraft(
      l
        ? {
            id: l.id,
            name: l.name,
            isDefault: l.is_default,
            told: l.standard_emails ?? {},
            stages: l.stages.map((s, i) => ({ ...s, ...parseEmailValue(emailValue(s.email_mode, s.email_template_id)), key: `${l.id}-${i}` })),
          }
        : { name: "", isDefault: lists.length === 0, told: {}, stages: [] },
    );

  const setStage = (i: number, patch: Partial<StageListStage>) =>
    setDraft((d) => d && { ...d, stages: d.stages.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  // Shown (and saved) grouped by gap, in the order within each gap.
  const sorted = (stages: Draft["stages"]) =>
    stages.map((s, i) => ({ s, i })).sort((a, b) => gapRank(a.s.after) - gapRank(b.s.after) || a.i - b.i).map((x) => x.s);

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const saved = await atsApi.saveStageList(
        {
          name: draft.name.trim(),
          is_default: draft.isDefault,
          standard_emails: draft.told,
          stages: sorted(draft.stages).map(({ name, after, color, email_mode, email_template_id }) => ({
            name: name.trim(), after, color, email_mode, email_template_id,
          })),
        },
        draft.id,
      );
      const rest = lists.filter((l) => l.id !== saved.id).map((l) => (saved.is_default ? { ...l, is_default: false } : l));
      onChanged(draft.id ? lists.map((l) => (l.id === saved.id ? saved : rest.find((x) => x.id === l.id) || l)) : [...rest, saved]);
      setDraft(null);
      toast.success("Stage list saved");
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the stage list"));
    } finally {
      setSaving(false);
    }
  };

  const toggleDefault = async (l: StageList) => {
    try {
      const saved = await atsApi.saveStageList(
        {
          name: l.name,
          is_default: !l.is_default,
          stages: l.stages.map(({ name, after, color, email_mode, email_template_id }) => ({
            name, after, color, ...parseEmailValue(emailValue(email_mode, email_template_id)),
          })),
        },
        l.id,
      );
      onChanged(lists.map((x) => (x.id === saved.id ? saved : saved.is_default ? { ...x, is_default: false } : x)));
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const remove = async (l: StageList) => {
    if (!window.confirm(`Delete the stage list "${l.name}"? Jobs that use its stages keep them.`)) return;
    try {
      await atsApi.deleteStageList(l.id);
      onChanged(lists.filter((x) => x.id !== l.id));
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const view = draft ? sorted(draft.stages) : [];

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="lists-title">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727]">
        <div className="flex items-start justify-between border-b border-gray-100 p-5 dark:border-gray-700">
          <div>
            <h2 id="lists-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">Stage lists</h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
              Sets of your own stages to use on any job, at any time. Every job always has the nine standard stages as
              well. The default list is added to new jobs. Changing a list doesn&apos;t change jobs already using it.
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {draft ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  aria-label="Stage list name"
                  className={`${INPUT} min-w-[220px] flex-1`}
                  placeholder="Name, for example Engineering"
                  maxLength={100}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
                <label className="flex items-center gap-1.5 text-sm text-gray-700 dark:text-gray-300">
                  <input type="checkbox" checked={draft.isDefault} onChange={(e) => setDraft({ ...draft, isDefault: e.target.checked })} />
                  Default for new jobs
                </label>
              </div>
              {view.length === 0 && <p className="text-sm text-gray-500">No stages yet.</p>}
              {view.map((s) => {
                const i = draft.stages.indexOf(s);
                const status = GAP_STATUS[s.after];
                const sameGap = view.filter((x) => x.after === s.after);
                const at = sameGap.indexOf(s);
                const swapWith = (dir: -1 | 1) => {
                  const other = sameGap[at + dir];
                  const j = draft.stages.indexOf(other);
                  setDraft((d) => {
                    if (!d) return d;
                    const next = [...d.stages];
                    [next[i], next[j]] = [next[j], next[i]];
                    return { ...d, stages: next };
                  });
                };
                return (
                  <div key={s.key} className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 p-2 dark:border-gray-700">
                    <span className={`h-3 w-3 shrink-0 rounded-full ${stageColor(s.color ?? null).dot}`} />
                    <input
                      aria-label="Stage name"
                      className={`${INPUT} min-w-[140px] flex-1`}
                      value={s.name}
                      maxLength={60}
                      onChange={(e) => setStage(i, { name: e.target.value })}
                    />
                    <select
                      aria-label={`Where ${s.name} goes`}
                      className={INPUT}
                      value={s.after}
                      onChange={(e) => {
                        const after = e.target.value as StageGap;
                        const keepStandard = s.email_mode !== "standard" || STANDARD_EMAIL_STATUSES.has(GAP_STATUS[after]);
                        setStage(i, { after, ...(keepStandard ? {} : { email_mode: "off" }) });
                      }}
                    >
                      {GAPS.map((g) => (
                        <option key={g} value={g}>
                          {gapLabel(g)} (candidate sees {applicationStatusLabel(GAP_STATUS[g])})
                        </option>
                      ))}
                    </select>
                    <select aria-label={`Colour of ${s.name}`} className={INPUT} value={s.color || "slate"} onChange={(e) => setStage(i, { color: e.target.value })}>
                      {STAGE_COLORS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <ToldSelect
                      stageName={s.name}
                      status={status}
                      value={emailValue(s.email_mode, s.email_template_id)}
                      templates={templates}
                      onChange={(v) => setStage(i, parseEmailValue(v))}
                    />
                    <div className="flex">
                      <button aria-label="Move up" disabled={at <= 0} onClick={() => swapWith(-1)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30 dark:hover:bg-gray-700">
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button aria-label="Move down" disabled={at >= sameGap.length - 1} onClick={() => swapWith(1)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30 dark:hover:bg-gray-700">
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        aria-label="Remove stage"
                        onClick={() => setDraft((d) => d && { ...d, stages: d.stages.filter((_, j) => j !== i) })}
                        className="rounded p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
              <button
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-blue"
                onClick={() =>
                  setDraft((d) => d && { ...d, stages: [...d.stages, { key: `new-${Date.now()}`, name: "", after: "applied", color: "blue", email_mode: "off" }] })
                }
              >
                <Plus className="h-4 w-4" /> Add stage
              </button>
              <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                <p className="text-sm font-medium text-gray-900 dark:text-gray-100">What candidates are told at the standard stages</p>
                <p className="mt-0.5 text-xs text-gray-500">Set on new jobs (for the default list) and when you use this list on a job.</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {STANDARD_TOLD.map((st) => {
                    const cur = draft.told[st.key];
                    return (
                      <div key={st.key} className="flex flex-col items-start gap-1 text-sm text-gray-700 dark:text-gray-300">
                        {st.name}
                        <ToldSelect
                          stageName={st.name}
                          status={st.key}
                          value={cur ? emailValue(cur.email_mode, cur.email_template_id) : ""}
                          templates={templates}
                          unset="As each job has it"
                          onChange={(v) =>
                            setDraft((d) => {
                              if (!d) return d;
                              const told = { ...d.told };
                              if (v) told[st.key] = parseEmailValue(v);
                              else delete told[st.key];
                              return { ...d, told };
                            })
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {lists.length === 0 && <p className="text-sm text-gray-500">No stage lists yet.</p>}
              {lists.map((l) => (
                <div key={l.id} className="flex items-start justify-between gap-3 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                      {l.name}
                      {l.is_default && <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-xs font-medium text-primary-blue dark:bg-blue-900/40">Default</span>}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-gray-500">{l.stages.length ? l.stages.map((s) => s.name).join(", ") : "No stages"}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button className="rounded px-2 py-1 text-xs font-medium text-primary-blue hover:bg-blue-50 dark:hover:bg-blue-900/30" onClick={() => toggleDefault(l)}>
                      {l.is_default ? "Remove default" : "Make default"}
                    </button>
                    <button aria-label={`Edit ${l.name}`} onClick={() => edit(l)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button aria-label={`Delete ${l.name}`} onClick={() => remove(l)} className="rounded p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              <button className="inline-flex items-center gap-1.5 pt-1 text-sm font-medium text-primary-blue" onClick={() => edit()}>
                <Plus className="h-4 w-4" /> New stage list
              </button>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-gray-100 p-4 dark:border-gray-700">
          {draft ? (
            <>
              <button className={BTN_SECONDARY} onClick={() => setDraft(null)}>
                Back
              </button>
              <button className={BTN_PRIMARY} onClick={save} disabled={saving || !draft.name.trim() || draft.stages.some((s) => !s.name.trim())}>
                {saving ? "Saving…" : "Save stage list"}
              </button>
            </>
          ) : (
            <button className={BTN_SECONDARY} onClick={onClose}>
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
