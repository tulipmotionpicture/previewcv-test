"use client";

import { useEffect, useState } from "react";
import { ClipboardList } from "lucide-react";
import type { QuestionKit } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import QuestionKitsManager from "./QuestionKitsManager";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";

interface Props {
  jobId: number;
  jobTitle: string;
  onClose: () => void;
}

/** Pick the interview question kit this job's interviews start with. */
export default function JobQuestionKitDialog({ jobId, jobTitle, onClose }: Props) {
  const toast = useToast();
  const [kits, setKits] = useState<QuestionKit[] | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [kitId, setKitId] = useState<number | "">("");
  const [managingKits, setManagingKits] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = (keepChoice: boolean) =>
    atsApi
      .questionKits({ jobId })
      .then((r) => {
        const def = r.default_question_kit_id ?? null;
        setKits(r.kits);
        setSaved(def);
        setKitId((cur) => {
          if (!keepChoice) return def ?? "";
          return cur && r.kits.some((k) => k.id === cur) ? cur : "";
        });
      })
      .catch((e) => {
        setKits([]);
        toast.error(errorMessage(e, "Couldn't load the question kits"));
      });

  useEffect(() => {
    load(false);
  }, [jobId]);

  const save = async () => {
    setSaving(true);
    try {
      const r = await atsApi.saveJobQuestionKit(jobId, kitId || null);
      toast.success(
        r.default_question_kit
          ? `New interviews for this job will start with "${r.default_question_kit.name}".`
          : "This job no longer has a default question kit.",
      );
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the default kit"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="job-kit-title">
      <div className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 text-sm shadow-xl dark:bg-[#282727]">
        <div>
          <h2 id="job-kit-title" className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
            <ClipboardList className="h-5 w-5 text-primary-blue" /> Default interview kit
          </h2>
          {jobTitle && <p className="mt-0.5 truncate text-xs text-gray-500">{jobTitle}</p>}
        </div>
        <p className="text-gray-600 dark:text-gray-300">
          The question kit picked for you when you schedule an interview for this job. You can still choose another
          kit, or none, for each interview.
        </p>
        <div>
          <div className="flex items-center justify-between">
            <span className="font-medium text-gray-700 dark:text-gray-200">Question kit</span>
            <button type="button" className="text-xs font-medium text-primary-blue" onClick={() => setManagingKits(true)}>
              {kits?.length ? "Manage kits" : "Create a kit"}
            </button>
          </div>
          <select
            aria-label="Default question kit"
            className={`${INPUT} mt-1 w-full`}
            value={kitId}
            disabled={kits === null}
            onChange={(e) => setKitId(e.target.value ? Number(e.target.value) : "")}
          >
            <option value="">{kits === null ? "Loading…" : "No default kit"}</option>
            {(kits || []).map((k) => (
              <option key={k.id} value={k.id}>
                {k.name} · {k.questions.length} question{k.questions.length === 1 ? "" : "s"}
                {k.minutes ? ` · ~${k.minutes} min` : ""}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-gray-500">Interviews already scheduled keep their questions.</span>
        </div>
        <div className="flex justify-end gap-2">
          <button className={BTN_SECONDARY} onClick={onClose}>
            Cancel
          </button>
          <button
            className={BTN_PRIMARY}
            disabled={saving || kits === null || (kitId || null) === saved}
            onClick={save}
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
      {managingKits && (
        <QuestionKitsManager
          onClose={() => {
            setManagingKits(false);
            load(true);
          }}
        />
      )}
    </div>
  );
}
