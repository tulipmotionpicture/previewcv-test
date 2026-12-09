import { Clock, IndianRupee, MailPlus } from "lucide-react";

interface Facts {
  notice_period?: string | null;
  current_salary_lpa?: number | null;
  expected_salary_lpa?: number | null;
  invited?: boolean;
}

const lpa = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} LPA`;

/** Notice period, salary and "invited": what the candidate shared, as small chips. */
export default function CandidateFacts({ f, compact = false }: { f: Facts; compact?: boolean }) {
  const cur = f.current_salary_lpa, exp = f.expected_salary_lpa;
  const salary =
    cur != null && exp != null ? `${lpa(cur)} → ${lpa(exp)}` : exp != null ? `Expects ${lpa(exp)}` : cur != null ? `Now ${lpa(cur)}` : null;
  if (!f.notice_period && !salary && !f.invited) return null;
  const chip = "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]";
  return (
    <span className={`flex flex-wrap items-center gap-1.5 ${compact ? "" : "mt-1"}`}>
      {f.invited && (
        <span className={`${chip} bg-violet-50 text-violet-700 dark:bg-violet-900/30 dark:text-violet-200`} title="Applied after you invited them">
          <MailPlus className="h-3 w-3" /> Invited
        </span>
      )}
      {f.notice_period && (
        <span className={`${chip} bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300`} title="Notice period">
          <Clock className="h-3 w-3" /> {f.notice_period === "Immediately Available" ? "Immediate" : f.notice_period}
        </span>
      )}
      {salary && (
        <span className={`${chip} bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300`} title="Current → expected salary">
          <IndianRupee className="h-3 w-3" /> {salary}
        </span>
      )}
    </span>
  );
}
