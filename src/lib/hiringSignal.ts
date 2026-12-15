// Turns every interview round of one application into a team verdict a recruiter can act on:
// who said hire, the average rating, the AI screening, and what to double-check first.

import type { Interview, Recommendation } from "@/types/ats";

/** Plain words for an interviewer's recommendation. */
export const REC_WORDS: Record<Recommendation, string> = {
  strong_yes: "Strong hire",
  yes: "Hire",
  no: "Don't hire",
  strong_no: "Strong no-hire",
};

export const recWords = (r: string | null | undefined) => (r && r in REC_WORDS ? REC_WORDS[r as Recommendation] : "No recommendation");

export const recTone = (r: string | null | undefined): "good" | "bad" | "neutral" =>
  r === "strong_yes" || r === "yes" ? "good" : r === "no" || r === "strong_no" ? "bad" : "neutral";

const WEIGHT: Record<Recommendation, number> = { strong_yes: 2, yes: 1, no: -1, strong_no: -2 };

/** A rating this low or high doesn't fit the recommendation given with it. */
const LOW_RATING = 2.5;
const HIGH_RATING = 3.5;

export type Verdict = "strong_hire" | "lean_hire" | "split" | "lean_no" | "strong_no" | "none";

export const VERDICT_TEXT: Record<Verdict, { title: string; tone: "good" | "bad" | "neutral" }> = {
  strong_hire: { title: "Team strongly favours hiring", tone: "good" },
  lean_hire: { title: "Team leans towards hiring", tone: "good" },
  split: { title: "Team is split", tone: "neutral" },
  lean_no: { title: "Team leans against hiring", tone: "bad" },
  strong_no: { title: "Team is strongly against hiring", tone: "bad" },
  none: { title: "No scorecards yet", tone: "neutral" },
};

export interface ScorecardRow {
  interviewId: number;
  round: string;
  name: string;
  recommendation: string | null;
  average: number | null;
}

export interface HiringSignal {
  verdict: Verdict;
  rows: ScorecardRow[];
  /** Interviewers who said hire / don't hire, among the scorecards you can see. */
  hire: number;
  noHire: number;
  /** Average of the visible scorecards' ratings, 1–5. */
  avgRating: number | null;
  /** Scorecards still owed on finished interviews. */
  pending: number;
  /** Submitted, but hidden from you until you submit your own. */
  hidden: number;
  /** Interviews still to happen. */
  upcoming: number;
  /** The latest scored AI screening, out of 10. */
  ai: { score: number; interviewId: number } | null;
  /** Things to look at before deciding. */
  checks: string[];
}

export function hiringSignal(interviews: Interview[]): HiringSignal {
  const live = interviews.filter((iv) => iv.status !== "cancelled");
  const human = live.filter((iv) => iv.kind !== "ai_screening");

  const rows: ScorecardRow[] = human.flatMap((iv) =>
    (iv.feedback?.items ?? []).map((f) => ({
      interviewId: iv.id,
      round: iv.round_name,
      name: f.name,
      recommendation: f.recommendation,
      average: f.average,
    })),
  );

  let pending = 0;
  let hidden = 0;
  for (const iv of human) {
    if (!iv.feedback) continue;
    hidden += iv.feedback.hidden;
    if (iv.status === "completed") pending += Math.max(0, iv.feedback.interviewers - iv.feedback.submitted);
  }
  const upcoming = human.filter((iv) => iv.status === "scheduled" || iv.status === "in_progress").length;

  const scored = live
    .filter((iv) => iv.kind === "ai_screening" && iv.ai?.overall_score != null)
    .sort((a, b) => (b.ai?.ended_at ?? b.scheduled_at).localeCompare(a.ai?.ended_at ?? a.scheduled_at));
  const ai = scored[0] ? { score: scored[0].ai!.overall_score!, interviewId: scored[0].id } : null;

  const recs = rows.map((r) => r.recommendation).filter((r): r is Recommendation => !!r && r in WEIGHT);
  const hire = recs.filter((r) => WEIGHT[r] > 0).length;
  const noHire = recs.length - hire;
  const ratings = rows.map((r) => r.average).filter((a): a is number => a != null);
  const avgRating = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;

  let verdict: Verdict = "none";
  if (recs.length) {
    const mean = recs.reduce((a, r) => a + WEIGHT[r], 0) / recs.length;
    verdict = mean >= 1.5 ? "strong_hire" : mean >= 0.5 ? "lean_hire" : mean > -0.5 ? "split" : mean > -1.5 ? "lean_no" : "strong_no";
  }

  const checks: string[] = [];
  if (pending) checks.push(`${pending} scorecard${pending === 1 ? " is" : "s are"} still missing. Wait for them, or ask the interviewer${pending === 1 ? "" : "s"} to submit.`);
  if (hidden)
    checks.push(
      `${hidden} scorecard${hidden === 1 ? " isn't" : "s aren't"} visible to you, so this verdict is partial. You see teammates' scorecards after submitting your own; people who make hiring decisions see them all.`,
    );
  if (upcoming) checks.push(`${upcoming} more interview${upcoming === 1 ? " is" : "s are"} still scheduled.`);
  for (const r of rows) {
    if (r.average == null) continue;
    const tone = recTone(r.recommendation);
    if (tone === "good" && r.average < LOW_RATING)
      checks.push(`${r.name} said "${recWords(r.recommendation)}" in ${r.round} but rated only ${r.average.toFixed(1)}/5. Read their notes.`);
    if (tone === "bad" && r.average >= HIGH_RATING)
      checks.push(`${r.name} said "${recWords(r.recommendation)}" in ${r.round} despite rating ${r.average.toFixed(1)}/5. Read their notes.`);
  }
  const strongNo = rows.filter((r) => r.recommendation === "strong_no");
  if (VERDICT_TEXT[verdict].tone === "good" && strongNo.length)
    checks.push(`${strongNo.map((r) => r.name).join(", ")} strongly opposed hiring. Read why before moving on.`);
  if (ai && VERDICT_TEXT[verdict].tone === "good" && ai.score < 4)
    checks.push(`The AI screening scored low (${ai.score.toFixed(1)}/10) while interviewers lean towards hiring.`);
  if (ai && VERDICT_TEXT[verdict].tone === "bad" && ai.score >= 7)
    checks.push(`The AI screening scored high (${ai.score.toFixed(1)}/10) while interviewers lean against hiring.`);

  return { verdict, rows, hire, noHire, avgRating, pending, hidden, upcoming, ai, checks };
}

/** The status a team's verdict points to next, given where the candidate is now. */
export function suggestedStatus(signal: HiringSignal, currentStatus: string): string | null {
  const tone = VERDICT_TEXT[signal.verdict].tone;
  if (tone === "bad") return currentStatus === "rejected" ? null : "rejected";
  if (tone !== "good" || signal.pending || signal.upcoming) return null;
  const forward = ["interviewed", "offered", "accepted"];
  const at = forward.indexOf(currentStatus);
  if (at === -1) return ["applied", "under_review", "shortlisted", "interview_scheduled"].includes(currentStatus) ? "interviewed" : null;
  return forward[at + 1] ?? null;
}
