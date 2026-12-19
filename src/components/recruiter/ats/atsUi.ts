import { apiDate } from "@/lib/postedDate";

const ACTION = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors";

/** Things to open on an interview (AI report, AI notes, recording, scorecards). Use h-5 w-5 icons inside. */
export const ACTION_BUTTON = `${ACTION} border-blue-200 bg-blue-50 text-blue-700 hover:border-blue-400 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-200 dark:hover:bg-blue-900/50`;

/** The same size, for what the viewer has to do now (join, fill in a scorecard). */
export const ACTION_BUTTON_MAIN = `${ACTION} border-transparent bg-primary-blue text-white hover:bg-primary-blue-hover`;

/** Stage colours the backend stores by name; full class strings so Tailwind keeps them.
 *  column: the soft tint behind that stage's column on the board. */
const COLORS: Record<string, { dot: string; pill: string; column: string }> = {
  slate: { dot: "bg-slate-400", pill: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200", column: "bg-slate-100/80 dark:bg-slate-400/10" },
  blue: { dot: "bg-blue-500", pill: "bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200", column: "bg-blue-50 dark:bg-blue-500/10" },
  indigo: { dot: "bg-indigo-500", pill: "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-200", column: "bg-indigo-50 dark:bg-indigo-500/10" },
  violet: { dot: "bg-violet-500", pill: "bg-violet-50 text-violet-700 dark:bg-violet-900/40 dark:text-violet-200", column: "bg-violet-50 dark:bg-violet-500/10" },
  purple: { dot: "bg-purple-500", pill: "bg-purple-50 text-purple-700 dark:bg-purple-900/40 dark:text-purple-200", column: "bg-purple-50 dark:bg-purple-500/10" },
  amber: { dot: "bg-amber-500", pill: "bg-amber-50 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200", column: "bg-amber-50 dark:bg-amber-500/10" },
  green: { dot: "bg-green-500", pill: "bg-green-50 text-green-700 dark:bg-green-900/40 dark:text-green-200", column: "bg-green-50 dark:bg-green-500/10" },
  red: { dot: "bg-red-500", pill: "bg-red-50 text-red-700 dark:bg-red-900/40 dark:text-red-200", column: "bg-red-50 dark:bg-red-500/10" },
  gray: { dot: "bg-gray-400", pill: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300", column: "bg-gray-100 dark:bg-gray-400/10" },
};

export const STAGE_COLORS = Object.keys(COLORS);

export const stageColor = (color?: string | null) => COLORS[color || ""] || COLORS.slate;

/** Rejected and withdrawn stages sit apart on the board: they end the process. */
export const isClosedStatus = (status: string) => status === "rejected" || status === "withdrawn";

export const initials = (name?: string | null) =>
  (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "?";

export function shortDate(value?: string | null): string {
  if (!value) return "";
  return apiDate(value).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function dateTime(value?: string | null): string {
  if (!value) return "";
  return apiDate(value).toLocaleString(undefined, {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
  });
}

export const errorMessage = (e: unknown, fallback = "Something went wrong") =>
  e instanceof Error && e.message ? e.message : fallback;

export const CARD = "bg-white dark:bg-[#282727] rounded-xl border border-[#E1E8F1] dark:border-gray-700";
export const INPUT =
  "rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-[#1f1e1e] px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-blue/30";
export const BTN_PRIMARY =
  "inline-flex items-center gap-2 rounded-lg bg-primary-blue px-3.5 py-2 text-sm font-medium text-white hover:bg-primary-blue-hover disabled:opacity-50 disabled:cursor-not-allowed";
export const BTN_SECONDARY =
  "inline-flex items-center gap-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-transparent px-3.5 py-2 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50 disabled:opacity-50";
