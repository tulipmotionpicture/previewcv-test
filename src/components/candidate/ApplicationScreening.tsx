"use client";

import { useEffect, useState } from "react";
import { ListChecks } from "lucide-react";
import { screeningApi, unanswered, type MyScreening } from "@/lib/candidateAtsApi";
import ScreeningForm from "./ScreeningForm";

/** Questions the company asks every applicant: answer them here if you applied without (e.g. from the app). */
export default function ApplicationScreening({ applicationId }: { applicationId: number }) {
  const [data, setData] = useState<MyScreening | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    screeningApi.mine(applicationId).then(setData).catch(() => setData(null));
  }, [applicationId]);

  if (!data || !data.status) return null;

  if (data.status === "answered") {
    return (
      <details className="rounded-xl border border-gray-100 bg-white p-4 text-sm dark:border-gray-800 dark:bg-gray-900">
        <summary className="cursor-pointer font-bold text-gray-900 dark:text-white">Your answers to the company&apos;s questions</summary>
        <dl className="mt-3 space-y-2">
          {data.answers.map((a, i) => (
            <div key={i}>
              <dt className="text-xs text-gray-500">{a.question}</dt>
              <dd className="text-gray-800 dark:text-gray-200">{a.answer === null ? "—" : a.answer === "yes" ? "Yes" : a.answer === "no" ? "No" : String(a.answer)}</dd>
            </div>
          ))}
        </dl>
      </details>
    );
  }

  const submit = async () => {
    const missing = unanswered(data.questions, answers);
    if (missing) {
      setError(`Please answer "${missing.text}".`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setData(await screeningApi.answer(applicationId, answers));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send your answers");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-800 dark:bg-amber-900/10">
      <div className="mb-3 flex items-center gap-2">
        <ListChecks className="h-4 w-4 text-amber-700" />
        <h3 className="text-sm font-bold text-gray-900 dark:text-white">Answer the company&apos;s questions</h3>
      </div>
      <p className="mb-3 text-xs text-gray-600 dark:text-gray-400">They ask everyone who applies. You can answer once.</p>
      <ScreeningForm questions={data.questions} value={answers} onChange={setAnswers} />
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      <button onClick={submit} disabled={busy} className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
        {busy ? "Sending…" : "Send answers"}
      </button>
    </div>
  );
}
