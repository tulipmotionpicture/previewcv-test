"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import type { AtsTemplate, TemplateKind } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";

const KINDS: { value: TemplateKind; label: string }[] = [
  { value: "general", label: "General" },
  { value: "shortlisted", label: "Shortlisted" },
  { value: "invite", label: "Interview invite" },
  { value: "offer", label: "Offer" },
  { value: "rejection", label: "Rejection" },
];

const PLACEHOLDERS = ["first_name", "candidate_name", "job_title", "company_name", "stage"];

interface Props {
  templates: AtsTemplate[];
  /** Has the Hiring settings permission: can add, change and delete templates. */
  canEdit: boolean;
  onClose: () => void;
  onChanged: (templates: AtsTemplate[]) => void;
}

/** The company's reusable candidate messages. */
export default function TemplatesManager({ templates, canEdit, onClose, onChanged }: Props) {
  const toast = useToast();
  const [editing, setEditing] = useState<Partial<AtsTemplate> | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!editing?.name?.trim() || !editing.body?.trim()) return;
    setSaving(true);
    try {
      const saved = await atsApi.saveTemplate(
        { name: editing.name.trim(), kind: (editing.kind || "general") as TemplateKind, body: editing.body.trim() },
        editing.id,
      );
      onChanged(editing.id ? templates.map((t) => (t.id === saved.id ? saved : t)) : [...templates, saved]);
      setEditing(null);
      toast.success("Template saved");
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the template"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (t: AtsTemplate) => {
    if (!window.confirm(`Delete the template "${t.name}"?`)) return;
    try {
      await atsApi.deleteTemplate(t.id);
      onChanged(templates.filter((x) => x.id !== t.id));
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="tpl-title">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727]">
        <div className="flex items-start justify-between border-b border-gray-100 p-5 dark:border-gray-700">
          <div>
            <h2 id="tpl-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">Message templates</h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
              Reusable messages to candidates, shared by your whole team.
              {!canEdit && " Only people with the Hiring settings permission can change them."}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {editing ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <input
                  aria-label="Template name"
                  className={`${INPUT} min-w-[200px] flex-1`}
                  placeholder="Name, e.g. Shortlisted – engineering"
                  maxLength={100}
                  value={editing.name || ""}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
                <select
                  aria-label="Kind"
                  className={INPUT}
                  value={editing.kind || "general"}
                  onChange={(e) => setEditing({ ...editing, kind: e.target.value as TemplateKind })}
                >
                  {KINDS.map((k) => (
                    <option key={k.value} value={k.value}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                aria-label="Message"
                className={`${INPUT} w-full`}
                rows={8}
                maxLength={2000}
                placeholder="Hello {{first_name}}, …"
                value={editing.body || ""}
                onChange={(e) => setEditing({ ...editing, body: e.target.value })}
              />
              <p className="text-xs text-gray-500">
                Filled in for each candidate:{" "}
                {PLACEHOLDERS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="mr-1.5 rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] dark:bg-gray-800"
                    onClick={() => setEditing({ ...editing, body: `${editing.body || ""}{{${p}}}` })}
                  >
                    {`{{${p}}}`}
                  </button>
                ))}
              </p>
              <div className="flex justify-end gap-2">
                <button className={BTN_SECONDARY} onClick={() => setEditing(null)}>
                  Cancel
                </button>
                <button className={BTN_PRIMARY} disabled={saving || !editing.name?.trim() || !editing.body?.trim()} onClick={save}>
                  {saving ? "Saving…" : "Save template"}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {templates.length === 0 && <p className="text-sm text-gray-500">No templates yet.</p>}
              {templates.map((t) => (
                <div key={t.id} className="flex items-start gap-3 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                      {t.name}{" "}
                      <span className="ml-1 rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-normal text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                        {KINDS.find((k) => k.value === t.kind)?.label}
                      </span>
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs text-gray-600 dark:text-gray-400">{t.body}</p>
                  </div>
                  {canEdit && (
                    <>
                      <button aria-label={`Edit ${t.name}`} onClick={() => setEditing(t)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button aria-label={`Delete ${t.name}`} onClick={() => remove(t)} className="rounded p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              ))}
              {canEdit && (
                <button className="inline-flex items-center gap-1.5 pt-1 text-sm font-medium text-primary-blue" onClick={() => setEditing({ kind: "general" })}>
                  <Plus className="h-4 w-4" /> New template
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
