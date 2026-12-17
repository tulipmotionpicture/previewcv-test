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
  /** Jobs they already have an application for: nothing to suggest there. */
  excludeJobIds?: number[];
  onClose: () => void;
  onMoved: (job: { id: number; title: string }) => void;
}

/**
 * Suggest another of the company's jobs: the candidate decides. Nothing changes until they
 * apply to it themselves (answering its application questions) or say no thanks.
 *
 * People who may reject can instead move them directly, to fix a candidate filed under the
 * wrong job. The candidate isn't asked then, so it's kept out of the way.
 */
export default function MoveJobDialog({
  applicationId, candidateName, currentJob, jobs, excludeJobIds = [], onClose, onMoved,
}: Props) {
  const toast = useToast();
  const { can } = useRecruiterAuth();
  // Closing the original is a rejection, and a custom note is a message: only offer them
  // to people who may do those. A direct move is only for people who may reject.
  const canClose = can(STATUS_PERMISSION.rejected);
  const canMessage = can("applicants.message");
  const options = jobs.filter(
    (j) => j.id !== currentJob.id && !excludeJobIds.includes(j.id) && (!j.status || j.status === "published"),
  );
  const [mode, setMode] = useState<"suggest" | "move">("suggest");
  const [jobId, setJobId] = useState<number | "">(options[0]?.id ?? "");
  const [closeOriginal, setCloseOriginal] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const target = options.find((j) => j.id === jobId);
  const note = canMessage ? message.trim() || undefined : undefined;

  const submit = async () => {
    if (!jobId) return;
    setBusy(true);
    try {
      if (mode === "suggest") {
        const r = await atsApi.suggestJob(applicationId, { job_id: jobId, message: note });
        toast.success(`Suggested ${r.job.title} to ${candidateName}`);
        onMoved(r.job);
      } else {
        const r = await atsApi.moveToJob(applicationId, {
          job_id: jobId,
          close_original: canClose && closeOriginal,
          message: note,
        });
        toast.success(`${candidateName} moved to ${r.job.title}`);
        onMoved(r.job);
      }
    } catch (e) {
      toast.error(errorMessage(e, mode === "suggest" ? "Couldn't send the suggestion" : "Couldn't move them"));
      setBusy(false);
    }
  };

  const suggest = mode === "suggest";
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="movejob-title">
      <div className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl dark:bg-[#282727]">
        <div>
          <h2 id="movejob-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">
            {suggest ? `Suggest another job to ${candidateName}` : `Move ${candidateName} to the right job`}
          </h2>
          {!suggest && (
            <p className="mt-1 text-xs text-gray-500">
              Only to fix a candidate filed under the wrong job. They aren&apos;t asked first; they&apos;re told about the
              move.
            </p>
          )}
        </div>
        {options.length === 0 ? (
          <p className="text-sm text-gray-600 dark:text-gray-300">
            You have no other live jobs they haven&apos;t already applied to.
          </p>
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
            {suggest ? (
              <p className="rounded-lg bg-[#F3F6FA] px-3 py-2 text-xs leading-5 text-gray-600 dark:bg-white/5 dark:text-gray-300">
                They decide. Nothing changes until they answer: their application for {currentJob.title} stays as it is.
                If they&apos;re interested they apply to {target?.title ?? "the job"} themselves and answer its
                application questions; if not, they can say no thanks.
              </p>
            ) : canClose ? (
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
                <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                  {suggest ? "Why this job (optional)" : "Message to the candidate (optional)"}
                </span>
                <textarea
                  className={`${INPUT} min-h-[80px] w-full`}
                  maxLength={suggest ? 1000 : 4000}
                  placeholder={
                    suggest
                      ? `Your experience looks like a strong fit for ${target?.title ?? "this role"}.`
                      : `We've moved your application from ${currentJob.title} to ${target?.title ?? "…"}, which we think suits your profile better.`
                  }
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
                <span className="mt-1 block text-xs text-gray-500">Sent by email and as a notification on LetsMakeCV.</span>
              </label>
            )}
          </>
        )}
        <div className="flex flex-wrap-reverse items-center justify-between gap-x-3 gap-y-2">
          {canClose && options.length > 0 ? (
            <button
              className="text-xs text-gray-500 underline-offset-2 hover:text-gray-700 hover:underline dark:hover:text-gray-200"
              onClick={() => setMode(suggest ? "move" : "suggest")}
            >
              {suggest ? "Wrong job? Move directly" : "Back to suggesting"}
            </button>
          ) : (
            <span />
          )}
          <div className="ml-auto flex gap-2 whitespace-nowrap">
            <button className={BTN_SECONDARY} onClick={onClose}>
              Cancel
            </button>
            {options.length > 0 && (
              <button className={BTN_PRIMARY} disabled={busy || !jobId} onClick={submit}>
                {busy ? (suggest ? "Sending…" : "Moving…") : suggest ? "Send suggestion" : "Move"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
