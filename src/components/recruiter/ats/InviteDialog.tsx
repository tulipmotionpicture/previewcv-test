"use client";

import { useEffect, useState } from "react";
import { MailPlus } from "lucide-react";
import type { Job } from "@/types/api";
import { api } from "@/lib/api";
import { atsApi } from "@/lib/atsApi";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";

/** Whether to offer "Invite to apply": the ATS is on (checked once per page) and their role allows it. */
export function useCanInvite(): boolean {
  const { can } = useRecruiterAuth();
  const [on, setOn] = useState(false);
  useEffect(() => {
    atsApi.isEnabled().then(setOn);
  }, []);
  return on && can("applicants.invite");
}

export interface InviteTarget {
  name: string;
  user_id?: number;
  resume_id?: number;
}

const SKIP_REASON: Record<string, string> = {
  already_applied: "has already applied",
  already_invited: "was already invited",
  not_available: "isn't available to invite (unlock their CV first)",
};

/** Invite people from CV Search or a bucket to apply for one of your live jobs. They're emailed
 *  and notified on LetsMakeCV, and join the pipeline only if they apply. */
export default function InviteDialog({ people, onClose }: { people: InviteTarget[]; onClose: () => void }) {
  const toast = useToast();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [jobId, setJobId] = useState<number | "">("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .getMyJobPostings(new URLSearchParams({ status: "published", limit: "100" }))
      .then((r) => {
        const list = (r.data?.jobs || []) as Job[];
        setJobs(list);
        if (list[0]) setJobId(list[0].id);
      })
      .catch(() => setJobs([]));
  }, []);

  const who = people.length === 1 ? people[0].name : `${people.length} candidates`;

  const send = async () => {
    if (!jobId) return;
    setBusy(true);
    try {
      const r = await atsApi.invite(jobId, {
        user_ids: people.flatMap((p) => (p.user_id ? [p.user_id] : [])),
        resume_ids: people.flatMap((p) => (!p.user_id && p.resume_id ? [p.resume_id] : [])),
        message: message.trim() || undefined,
      });
      if (r.invited.length) toast.success(`Invited ${r.invited.length === 1 && people.length === 1 ? who : `${r.invited.length} candidate${r.invited.length === 1 ? "" : "s"}`}`);
      if (r.skipped.length) {
        const first = r.skipped[0];
        const name = (people.length === 1 ? people[0].name : people.find((p) => p.user_id === first.user_id)?.name) || "Someone";
        toast.error(
          r.skipped.length === 1 && people.length === 1
            ? `${name} ${SKIP_REASON[first.reason] ?? "couldn't be invited"}.`
            : `${r.skipped.length} not invited (already applied, already invited, or not unlocked).`,
        );
      }
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't send the invitation"));
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="invite-title">
      <div className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl dark:bg-[#282727]">
        <h2 id="invite-title" className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
          <MailPlus className="h-5 w-5 text-primary-blue" /> Invite {who} to apply
        </h2>
        {jobs === null ? (
          <p className="text-sm text-gray-500">Loading your jobs…</p>
        ) : jobs.length === 0 ? (
          <p className="text-sm text-gray-600 dark:text-gray-300">You have no live jobs to invite them to.</p>
        ) : (
          <>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Job</span>
              <select className={`${INPUT} w-full`} value={jobId} onChange={(e) => setJobId(Number(e.target.value))}>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">Note (optional)</span>
              <textarea
                className={`${INPUT} min-h-[80px] w-full`}
                maxLength={1000}
                placeholder="Why you think the job suits them"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            <p className="text-xs text-gray-500">
              They get an email and a notification on LetsMakeCV with a link to the job. They join your pipeline only if
              they apply, marked as invited.
            </p>
          </>
        )}
        <div className="flex justify-end gap-2">
          <button className={BTN_SECONDARY} onClick={onClose}>
            Cancel
          </button>
          {jobs && jobs.length > 0 && (
            <button className={BTN_PRIMARY} disabled={busy || !jobId} onClick={send}>
              {busy ? "Sending…" : "Send invitation"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
