"use client";

import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";

/** How long the company keeps closed applications (rejected, withdrawn, declined). */
export default function RetentionDialog({ canEdit, onClose }: { canEdit: boolean; onClose: () => void }) {
  const toast = useToast();
  const [data, setData] = useState<{ months: number | null; options: number[]; due_now: number } | null>(null);
  const [months, setMonths] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    atsApi
      .retention()
      .then((r) => {
        setData(r);
        setMonths(r.months ? String(r.months) : "");
      })
      .catch((e) => toast.error(errorMessage(e, "Couldn't load the setting")));
  }, [toast]);

  const save = async () => {
    const next = months ? Number(months) : null;
    if (next && !window.confirm(
      `Delete your data about closed applications ${next} months after their last update? This runs every night and can't be undone.`,
    )) return;
    setSaving(true);
    try {
      const r = await atsApi.saveRetention(next);
      setData(r);
      toast.success(next ? `Saved. Closed applications are cleared after ${next} months.` : "Saved. Closed applications are kept.");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save"));
    } finally {
      setSaving(false);
    }
  };

  const preview = data && months && Number(months) === data.months ? data.due_now : null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="retention-title">
      <div className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 text-sm shadow-xl dark:bg-[#282727]">
        <h2 id="retention-title" className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
          <ShieldCheck className="h-5 w-5 text-primary-blue" /> Applicant data retention
        </h2>
        <p className="text-gray-600 dark:text-gray-300">
          Data protection law (DPDP) expects you to keep applicants&apos; data only as long as you need it. Choose how long to keep
          applications that are <span className="font-medium">rejected, withdrawn or declined</span>. After that, your notes, tags,
          messages, scorecards, interview recordings and screening answers for them are deleted, and they disappear from your
          lists. Hired and in-progress applicants are never affected.
        </p>
        <label className="block font-medium text-gray-700 dark:text-gray-200">
          Keep closed applications for
          <select className={`${INPUT} mt-1 w-full`} value={months} disabled={!canEdit || !data} onChange={(e) => setMonths(e.target.value)}>
            <option value="">Until we delete them</option>
            {(data?.options || []).map((m) => (
              <option key={m} value={m}>
                {m} months after their last update
              </option>
            ))}
          </select>
        </label>
        {preview != null && preview > 0 && (
          <p className="text-xs text-amber-700 dark:text-amber-300">{preview} closed application{preview === 1 ? " is" : "s are"} already past this and will be cleared tonight.</p>
        )}
        {!canEdit && <p className="text-xs text-gray-500">Only people with the Hiring settings permission can change this.</p>}
        <div className="flex justify-end gap-2">
          <button className={BTN_SECONDARY} onClick={onClose}>
            {canEdit ? "Cancel" : "Close"}
          </button>
          {canEdit && (
            <button className={BTN_PRIMARY} disabled={saving || !data} onClick={save}>
              {saving ? "Saving…" : "Save"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
