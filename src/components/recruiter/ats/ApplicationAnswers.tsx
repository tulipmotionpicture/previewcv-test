import type { ScreeningAnswer, ScreeningStatus } from "@/types/ats";

/** What the candidate answered to the job's application questions, with knockout misses marked.
 *  Shown in the candidate side panel and in the interview room, so interviewers can follow up. */
export default function ApplicationAnswers({
  screening,
  compact = false,
}: {
  screening: { status: ScreeningStatus; answers: ScreeningAnswer[] };
  compact?: boolean;
}) {
  return (
    <div>
      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">
        Application answers
        {screening.status === "failed" && <span className="ml-2 normal-case text-orange-600">failed a knockout</span>}
      </h3>
      {screening.status === "pending" ? (
        <p className="text-gray-500">They applied without answering yet (from an older app version) and have been asked to.</p>
      ) : (
        <dl className={compact ? "space-y-1" : "space-y-1.5"}>
          {screening.answers.map((a) => (
            <div key={a.id} className={`rounded-lg bg-gray-50 dark:bg-gray-800/60 ${compact ? "px-2.5 py-1.5" : "px-3 py-2"}`}>
              <dt className="text-xs text-gray-500">{a.question}</dt>
              <dd
                className={`${compact ? "text-xs" : ""} font-medium ${
                  a.passed === false ? "text-orange-700 dark:text-orange-300" : "text-gray-800 dark:text-gray-100"
                }`}
              >
                {a.answer === null ? "No answer" : a.type === "yes_no" ? (a.answer === "yes" ? "Yes" : "No") : String(a.answer)}
                {a.passed === false && " · doesn't meet the requirement"}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
