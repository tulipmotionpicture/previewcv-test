"use client";

import { useEffect, useState } from "react";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { CURRENCIES, offersApi, type OfferTemplate, type OfferTemplatesResponse } from "@/lib/offersApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, CARD, INPUT, errorMessage, shortDate } from "../ats/atsUi";
import LetterEditor, { LetterPaper } from "./LetterEditor";

type Draft = Partial<OfferTemplate> & { name: string; body: string; currency: string; expiry_days: number };

/** The company's named offer letter templates: list, edit with a live example, duplicate, delete. */
export default function OfferTemplatesPanel() {
  const toast = useToast();
  const [data, setData] = useState<OfferTemplatesResponse | null>(null);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [preview, setPreview] = useState("");
  const [saving, setSaving] = useState(false);

  const load = () =>
    offersApi.templates().then(setData).catch((e) => toast.error(errorMessage(e, "Couldn't load templates")));
  useEffect(() => {
    load();
     
  }, []);

  // Live example: the letter filled in for a sample candidate.
  useEffect(() => {
    if (!editing) return;
    const t = setTimeout(() => {
      offersApi
        .previewTemplate({ body: editing.body, currency: editing.currency, expiry_days: editing.expiry_days })
        .then((r) => setPreview(r.html))
        .catch(() => undefined);
    }, 500);
    return () => clearTimeout(t);
  }, [editing]);

  if (!data) return <p className="p-6 text-sm text-gray-500">Loading templates...</p>;

  const save = async () => {
    if (!editing || !editing.name.trim()) return toast.error("Give the template a name.");
    setSaving(true);
    try {
      await offersApi.saveTemplate(
        { name: editing.name.trim(), body: editing.body, currency: editing.currency, expiry_days: editing.expiry_days },
        editing.id,
      );
      toast.success("Template saved");
      setEditing(null);
      load();
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the template"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (t: OfferTemplate) => {
    if (!window.confirm(`Delete the template "${t.name}"? Offers already made from it keep their letters.`)) return;
    try {
      await offersApi.deleteTemplate(t.id);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (editing) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-[240px] flex-1 text-sm">
            <span className="text-gray-600 dark:text-gray-300">Template name</span>
            <input
              className={`${INPUT} mt-1 w-full`}
              maxLength={100}
              placeholder="e.g. Engineering - India, Sales - UAE"
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            />
          </label>
          <label className="text-sm">
            <span className="text-gray-600 dark:text-gray-300">Currency</span>
            <select
              className={`${INPUT} mt-1 block`}
              value={editing.currency}
              onChange={(e) => setEditing({ ...editing, currency: e.target.value })}
            >
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="text-gray-600 dark:text-gray-300">Days to reply</span>
            <input
              type="number"
              min={1}
              max={60}
              className={`${INPUT} mt-1 block w-24`}
              value={editing.expiry_days}
              onChange={(e) => setEditing({ ...editing, expiry_days: Math.max(1, Math.min(60, Number(e.target.value) || 7)) })}
            />
          </label>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <LetterEditor value={editing.body} onChange={(body) => setEditing({ ...editing, body })} fields={data.fields} />
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">Example (sample candidate)</p>
            <LetterPaper html={preview} className="max-h-[640px] overflow-y-auto" />
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button className={BTN_SECONDARY} onClick={() => setEditing(null)}>
            Cancel
          </button>
          <button className={BTN_PRIMARY} disabled={saving} onClick={save}>
            {saving ? "Saving..." : "Save template"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Named letters your team picks from when making an offer. Each offer can still be adjusted before it&apos;s sent.
          {!data.can_edit && " Only people with the Hiring settings permission can change these letters."}
        </p>
        {data.can_edit && (
          <button
            className={BTN_PRIMARY}
            onClick={() =>
              setEditing({ name: "", body: data.starter, currency: data.default_currency, expiry_days: 7 })
            }
          >
            <Plus className="h-4 w-4" /> New template
          </button>
        )}
      </div>
      <ul className="space-y-2">
        {data.templates.map((t) => (
          <li key={t.id} className={`${CARD} flex items-center justify-between gap-3 p-4`}>
            <div className="min-w-0">
              <p className="font-medium text-gray-900 dark:text-gray-100">{t.name}</p>
              <p className="text-xs text-gray-500">
                {t.currency} · {t.expiry_days} days to reply
                {t.updated_at ? ` · updated ${shortDate(t.updated_at)}` : ""}
              </p>
            </div>
            {data.can_edit && (
              <div className="flex shrink-0 gap-1">
                <button className={BTN_SECONDARY} onClick={() => setEditing({ ...t })}>
                  <Pencil className="h-4 w-4" /> Edit
                </button>
                <button
                  className={BTN_SECONDARY}
                  title="Duplicate"
                  aria-label={`Duplicate ${t.name}`}
                  onClick={() => setEditing({ ...t, id: undefined, name: `${t.name} (copy)` })}
                >
                  <Copy className="h-4 w-4" />
                </button>
                <button className={BTN_SECONDARY} title="Delete" aria-label={`Delete ${t.name}`} onClick={() => remove(t)}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
