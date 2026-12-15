"use client";

import type { ScreeningQuestionView } from "@/lib/candidateAtsApi";

const FIELD =
  "w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500";

/** The company's screening questions as form fields. */
export default function ScreeningForm({
  questions,
  value,
  onChange,
}: {
  questions: ScreeningQuestionView[];
  value: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
}) {
  const set = (id: string, v: string) => onChange({ ...value, [id]: v });
  return (
    <div className="space-y-3">
      {questions.map((q, i) => {
        const id = `screening-${q.id}`;
        const label = (
          <span className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
            {i + 1}. {q.text}
            {!q.required && <span className="ml-1 font-normal text-gray-400">(optional)</span>}
          </span>
        );
        if (q.type === "yes_no" || q.type === "choice") {
          const opts = q.type === "yes_no" ? [["yes", "Yes"], ["no", "No"]] : q.options.map((o) => [o, o]);
          return (
            <fieldset key={q.id}>
              <legend className="contents">{label}</legend>
              <div className="flex flex-wrap gap-1.5">
                {opts.map(([v, text]) => (
                  <label
                    key={v}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm ${
                      value[q.id] === v
                        ? "border-blue-600 bg-blue-50 font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-200"
                        : "border-gray-200 dark:border-gray-700"
                    }`}
                  >
                    <input type="radio" name={id} value={v} checked={value[q.id] === v} onChange={() => set(q.id, v)} className="sr-only" />
                    {text}
                  </label>
                ))}
              </div>
            </fieldset>
          );
        }
        return (
          <label key={q.id} htmlFor={id} className="block">
            {label}
            {q.type === "number" ? (
              <input id={id} type="number" inputMode="decimal" step="any" className={FIELD} value={value[q.id] ?? ""} onChange={(e) => set(q.id, e.target.value)} />
            ) : (
              <textarea id={id} rows={2} maxLength={1000} className={FIELD} value={value[q.id] ?? ""} onChange={(e) => set(q.id, e.target.value)} />
            )}
          </label>
        );
      })}
    </div>
  );
}
