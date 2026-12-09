"use client";

import { useState } from "react";
import type { Job } from "@/types/api";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { STATUS_PERMISSION } from "@/lib/applicationStatus";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";

interface Props {
  applicationId: number;
  candidateName: string;
  currentJob: { id: number; title: string };
  jobs: Job[];
  onClose: () => void;
  onMoved: (job: { id: number; title: string }) => void;
}

/** Put the candidate into another job with the same CV; they get one message about it. */
export default function MoveJobDialog({ applicationId, candidateName, currentJob, jobs, onClose, onMoved }: Props) {
  const toast = useToast();
  const { can } = useRecruiterAuth();
  // Closing the original is a rejection, and a custom note is a message: only offer them
  // to people who may do those.
  const canClose = can(STATUS_PERMISSION.rejected);
  const canMessage = can("applicants.message");
  const options = jobs.filter((j) => j.id !== currentJob.id && (!j.status || j.status === "published"));
  const [jobId, setJobId] = useState<number | "">(options[0]?.id ?? "");
  const [closeOriginal, setCloseOriginal] = useState(canClose);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const target = options.find((j) => j.id === jobId);

  const submit = async () => {
    if (!jobId) return;
    setBusy(true);
    try {
      const r = await atsApi.moveToJob(applicationId, {
        job_id: jobId,
        close_original: canClose && closeOriginal,
        message: canMessage ? message.trim() || undefined : undefined,
      });
      toast.success(`${candidateName} moved to ${r.job.title}`);
      onMoved(r.job);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't move them"));
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="movejob-title">
      <div className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl dark:bg-[#282727]">
        <h2 id="movejob-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">
          Move {candidateName} to another job
        </h2>
        {options.length === 0 ? (
          <p className="text-sm text-gray-600 dark:text-gray-300">You have no other jobs to move them to.</p>
        ) : (
          <>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Job</span>
              <select className={`${INPUT} w-full`} value={jobId} onChange={(e) => setJobId(Number(e.target.value))}>
                {options.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title}
                  </option>
                ))}
              </select>
            </label>
            {canClose ? (
            <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-200">
              <input type="checkbox" className="mt-0.5" checked={closeOriginal} onChange={(e) => setCloseOriginal(e.target.checked)} />
              <span>
                Close their application for {currentJob.title}
                <span className="block text-xs text-gray-500">They won&apos;t get a rejection notice; they&apos;re told about the move instead.</span>
              </span>
            </label>
            ) : (
              <p className="text-xs text-gray-500">Their application for {currentJob.title} stays open.</p>
            )}
            {canMessage && (
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Message to the candidate (optional)</span>
              <textarea
                className={`${INPUT} min-h-[80px] w-full`}
                maxLength={4000}
                placeholder={`We've moved your application from ${currentJob.title} to ${target?.title ?? "…"}, which we think suits your profile better.`}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
              <span className="mt-1 block text-xs text-gray-500">Sent by email and as a notification on LetsMakeCV.</span>
            </label>
            )}
          </>
        )}
        <div className="flex justify-end gap-2">
          <button className={BTN_SECONDARY} onClick={onClose}>
            Cancel
          </button>
          {options.length > 0 && (
            <button className={BTN_PRIMARY} disabled={busy || !jobId} onClick={submit}>
              {busy ? "Moving…" : "Move"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
