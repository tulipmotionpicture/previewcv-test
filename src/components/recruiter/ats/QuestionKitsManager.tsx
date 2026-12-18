"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ListChecks, Pencil, Plus, Trash2, X } from "lucide-react";
import type { KitQuestion, QuestionKit } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";

type Draft = { id?: number; name: string; description: string; questions: KitQuestion[] };

const blankQuestion = (): KitQuestion => ({ question: "", guidance: "", criterion: "", minutes: null });

/** The company's question kits: prepared questions interviewers follow and tick off. */
export default function QuestionKitsManager({ onClose, onChanged }: { onClose: () => void; onChanged?: () => void }) {
  const toast = useToast();
  const { can } = useRecruiterAuth();
  const canEdit = can("settings.manage"); // kits are shared by every job: a hiring setting
  const [kits, setKits] = useState<QuestionKit[] | null>(null);
  const [criteria, setCriteria] = useState<{ key: string; label: string }[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  const load = () =>
    atsApi
      .questionKits()
      .then((r) => {
        setKits(r.kits);
        setCriteria(r.criteria);
      })
      .catch((e) => {
        toast.error(errorMessage(e, "Couldn't load question kits"));
        setKits([]);
      });
  useEffect(() => {
    load();
  }, []);

  const setQ = (i: number, patch: Partial<KitQuestion>) =>
    setDraft((d) => d && { ...d, questions: d.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) });
  const move = (i: number, by: number) =>
    setDraft((d) => {
      if (!d) return d;
      const qs = [...d.questions];
      const j = i + by;
      if (j < 0 || j >= qs.length) return d;
      [qs[i], qs[j]] = [qs[j], qs[i]];
      return { ...d, questions: qs };
    });

  const filled = draft?.questions.filter((q) => q.question.trim().length >= 3) ?? [];
  const problem = !draft
    ? null
    : !draft.name.trim()
      ? "Give the kit a name."
      : filled.length === 0
        ? "Add at least one question (3 characters or more)."
        : null;

  const save = async () => {
    if (!draft || problem) return;
    setSaving(true);
    try {
      await atsApi.saveKit(
        {
          name: draft.name.trim(),
          description: draft.description.trim() || undefined,
          questions: filled.map((q) => ({
            question: q.question.trim(),
            guidance: q.guidance?.trim() || null,
            criterion: q.criterion || null,
            minutes: q.minutes || null,
          })),
        },
        draft.id,
      );
      toast.success(draft.id ? "Kit updated" : "Kit created");
      setDraft(null);
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the kit"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="kits-title">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727]">
        <div className="flex items-start justify-between border-b border-gray-100 p-5 dark:border-gray-700">
          <div>
            <h2 id="kits-title" className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
              <ListChecks className="h-5 w-5 text-primary-blue" /> Question kits
            </h2>
            <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
              Prepared questions for a round. Pick a kit when scheduling; interviewers follow it and tick each question off, so
              every candidate is asked the same things.
              {!canEdit && " Only people with the Hiring settings permission can change kits."}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-sm">
          {draft ? (
            <div className="space-y-4">
              <label className="block font-medium text-gray-700 dark:text-gray-200">
                Kit name
                <input
                  className={`${INPUT} mt-1 w-full`}
                  maxLength={100}
                  placeholder="e.g. Backend: technical round"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </label>
              <label className="block font-medium text-gray-700 dark:text-gray-200">
                Notes for interviewers (optional)
                <input
                  className={`${INPUT} mt-1 w-full`}
                  maxLength={1000}
                  placeholder="e.g. Spend most time on the system design question"
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </label>
              <ol className="space-y-3">
                {draft.questions.map((q, i) => (
                  <li key={i} className="rounded-lg border border-gray-200 p-3 dark:border-gray-600">
                    <div className="flex items-start gap-2">
                      <span className="mt-2 w-5 shrink-0 text-xs font-semibold text-gray-400">{i + 1}.</span>
                      <div className="min-w-0 flex-1 space-y-2">
                        <textarea
                          className={`${INPUT} min-h-[56px] w-full`}
                          maxLength={1000}
                          placeholder="The question"
                          aria-label={`Question ${i + 1}`}
                          value={q.question}
                          onChange={(e) => setQ(i, { question: e.target.value })}
                        />
                        <input
                          className={`${INPUT} w-full`}
                          maxLength={2000}
                          placeholder="What a good answer looks like (optional)"
                          aria-label={`Guidance for question ${i + 1}`}
                          value={q.guidance ?? ""}
                          onChange={(e) => setQ(i, { guidance: e.target.value })}
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            className={INPUT}
                            aria-label={`Scorecard area for question ${i + 1}`}
                            value={q.criterion ?? ""}
                            onChange={(e) => setQ(i, { criterion: e.target.value })}
                          >
                            <option value="">Scorecard area: none</option>
                            {criteria.map((c) => (
                              <option key={c.key} value={c.key}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          <input
                            className={`${INPUT} w-24`}
                            inputMode="numeric"
                            placeholder="Minutes"
                            aria-label={`Minutes for question ${i + 1}`}
                            value={q.minutes ?? ""}
                            onChange={(e) => {
                              const n = parseInt(e.target.value, 10);
                              setQ(i, { minutes: Number.isFinite(n) && n > 0 ? Math.min(n, 60) : null });
                            }}
                          />
                        </div>
                      </div>
                      <div className="flex flex-col gap-1">
                        <button aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 text-gray-400 hover:text-gray-700 disabled:opacity-30">
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button aria-label="Move down" disabled={i === draft.questions.length - 1} onClick={() => move(i, 1)} className="rounded p-1 text-gray-400 hover:text-gray-700 disabled:opacity-30">
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          aria-label="Remove question"
                          onClick={() => setDraft({ ...draft, questions: draft.questions.filter((_, j) => j !== i) })}
                          className="rounded p-1 text-gray-400 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
              {draft.questions.length < 40 && (
                <button
                  className="inline-flex items-center gap-1 text-sm font-medium text-primary-blue"
                  onClick={() => setDraft({ ...draft, questions: [...draft.questions, blankQuestion()] })}
                >
                  <Plus className="h-4 w-4" /> Add question
                </button>
              )}
            </div>
          ) : kits === null ? (
            <p className="text-gray-500">Loading…</p>
          ) : kits.length === 0 ? (
            <p className="text-gray-500">No kits yet. Create one for each kind of round you run, e.g. HR screening or a technical round.</p>
          ) : (
            <ul className="space-y-2">
              {kits.map((k) => (
                <li key={k.id} className="flex items-start justify-between gap-3 rounded-lg border border-gray-200 p-3 dark:border-gray-600">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 dark:text-gray-100">{k.name}</p>
                    <p className="text-xs text-gray-500">
                      {k.questions.length} question{k.questions.length === 1 ? "" : "s"}
                      {k.minutes ? ` · about ${k.minutes} min` : ""} · by {k.created_by}
                    </p>
                    {k.description && <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">{k.description}</p>}
                  </div>
                  {canEdit && (
                    <div className="flex shrink-0 gap-1">
                      <button
                        aria-label={`Edit ${k.name}`}
                        className="rounded p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                        onClick={() =>
                          setDraft({
                            id: k.id,
                            name: k.name,
                            description: k.description ?? "",
                            questions: k.questions.map((q) => ({ ...q, guidance: q.guidance ?? "", criterion: q.criterion ?? "" })),
                          })
                        }
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        aria-label={`Archive ${k.name}`}
                        className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-red-600 dark:hover:bg-gray-700"
                        onClick={async () => {
                          if (!window.confirm(`Archive “${k.name}”? Interviews that used it keep their questions.`)) return;
                          try {
                            await atsApi.archiveKit(k.id);
                            await load();
                            onChanged?.();
                          } catch (e) {
                            toast.error(errorMessage(e, "Couldn't archive it"));
                          }
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-gray-100 p-4 dark:border-gray-700">
          <span className="text-xs text-red-600">{draft ? problem : ""}</span>
          <div className="flex gap-2">
            {draft ? (
              <>
                <button className={BTN_SECONDARY} onClick={() => setDraft(null)}>
                  Cancel
                </button>
                <button className={BTN_PRIMARY} disabled={saving || !!problem} onClick={save}>
                  {saving ? "Saving…" : "Save kit"}
                </button>
              </>
            ) : (
              canEdit && (
                <button
                  className={BTN_PRIMARY}
                  onClick={() => setDraft({ name: "", description: "", questions: [blankQuestion(), blankQuestion(), blankQuestion()] })}
                >
                  <Plus className="h-4 w-4" /> New kit
                </button>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
