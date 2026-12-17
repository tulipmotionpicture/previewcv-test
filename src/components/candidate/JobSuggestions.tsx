"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRightLeft } from "lucide-react";
import { candidateAtsApi, type JobSuggestion } from "@/lib/candidateAtsApi";
import { useToast } from "@/context/ToastContext";

const CLOSED = ["withdrawn", "rejected", "accepted"];

/** "No thanks" for a suggested job. Nothing else changes; the company sees the answer. */
function useDecline(onDone: (id: number) => void) {
  const toast = useToast();
  const [busy, setBusy] = useState<number | null>(null);
  const decline = async (s: JobSuggestion) => {
    setBusy(s.id);
    try {
      await candidateAtsApi.declineSuggestion(s.id);
      toast.success(`Thanks, ${s.company} will see your answer.`);
      onDone(s.id);
    } catch (e) {
      toast.error((e as { message?: string })?.message || "Couldn't send your answer. Please try again.");
    } finally {
      setBusy(null);
    }
  };
  return { decline, busy };
}

function Note({ s }: { s: JobSuggestion }) {
  return (
    <>
      <p className="text-gray-600 dark:text-gray-300">
        {s.company} suggests this instead of your application for{" "}
        <span className="font-medium text-gray-800 dark:text-gray-100">{s.from_application.job_title}</span>. Your
        application stays as it is unless you choose otherwise.
      </p>
      {s.message && (
        <p className="mt-1.5 border-l-2 border-blue-200 pl-2 italic text-gray-600 dark:border-blue-800 dark:text-gray-300">
          {s.message}
        </p>
      )}
    </>
  );
}

/** Jobs a company suggested instead of one the candidate applied for, above their applications. */
export function JobSuggestionsBanner() {
  const [items, setItems] = useState<JobSuggestion[]>([]);
  useEffect(() => {
    candidateAtsApi.jobSuggestions().then(setItems);
  }, []);
  const { decline, busy } = useDecline((id) => setItems((xs) => xs.filter((x) => x.id !== id)));
  if (!items.length) return null;
  return (
    <div className="mb-4 space-y-2">
      {items.map((s) => (
        <div
          key={s.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-900/20"
        >
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <ArrowRightLeft className="mt-0.5 h-5 w-5 shrink-0 text-primary-blue" />
            <div className="min-w-0 text-sm">
              <p className="font-medium text-gray-900 dark:text-gray-100">
                {s.company} suggested another job: {s.job.title}
              </p>
              <Note s={s} />
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              className="rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-600 dark:bg-transparent dark:text-gray-200"
              disabled={busy === s.id}
              onClick={() => decline(s)}
            >
              No thanks
            </button>
            {s.job.slug && (
              <Link
                href={`/job/${s.job.slug}#application-card`}
                className="rounded-lg bg-primary-blue px-3.5 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                View job
              </Link>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/** On the suggested job's page, above the apply form. */
export function JobSuggestionNotice({ suggestion, onDeclined }: { suggestion: JobSuggestion; onDeclined: () => void }) {
  const { decline, busy } = useDecline(onDeclined);
  return (
    <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs dark:border-blue-900 dark:bg-blue-900/20">
      <p className="mb-1 text-sm font-semibold text-gray-900 dark:text-gray-100">Suggested for you</p>
      <Note s={suggestion} />
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-gray-500 dark:text-gray-400">Interested? Apply below.</span>
        <button
          type="button"
          className="rounded-md border border-gray-300 bg-white px-2.5 py-1 font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-600 dark:bg-transparent dark:text-gray-200"
          disabled={busy === suggestion.id}
          onClick={() => decline(suggestion)}
        >
          No thanks
        </button>
      </div>
    </div>
  );
}

/** After applying to a suggested job: keep or withdraw the original application. Their call. */
export function AfterSuggestedApply({ suggestion }: { suggestion: JobSuggestion }) {
  const toast = useToast();
  const [state, setState] = useState<"ask" | "busy" | "withdrawn" | "kept">(
    CLOSED.includes(suggestion.from_application.status) ? "kept" : "ask",
  );
  if (state === "kept") return null;
  if (state === "withdrawn") {
    return (
      <p className="mt-3 text-xs">Your application for {suggestion.from_application.job_title} has been withdrawn.</p>
    );
  }
  const withdraw = async () => {
    setState("busy");
    try {
      await candidateAtsApi.withdraw(suggestion.from_application.id, "Applied to the suggested job instead");
      setState("withdrawn");
    } catch (e) {
      toast.error((e as { message?: string })?.message || "Couldn't withdraw it. You can do it from My Applications.");
      setState("ask");
    }
  };
  return (
    <div className="mt-3 rounded-lg border border-green-200 bg-white p-3 text-left text-xs text-gray-700 dark:border-green-800 dark:bg-transparent dark:text-gray-200">
      <p>
        Your application for <span className="font-medium">{suggestion.from_application.job_title}</span> is still open.
        Keep both, or withdraw that one?
      </p>
      <div className="mt-2 flex justify-end gap-2">
        <button
          className="rounded-md border border-gray-300 px-2.5 py-1 font-medium hover:bg-gray-50 dark:border-gray-600 dark:hover:bg-white/5"
          onClick={() => setState("kept")}
        >
          Keep both
        </button>
        <button
          className="rounded-md border border-red-200 px-2.5 py-1 font-medium text-red-700 hover:bg-red-50 disabled:opacity-60 dark:border-red-800 dark:text-red-300"
          disabled={state === "busy"}
          onClick={withdraw}
        >
          Withdraw it
        </button>
      </div>
    </div>
  );
}
