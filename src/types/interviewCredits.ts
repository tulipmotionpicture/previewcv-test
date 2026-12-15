// Interview credits: the company balance that pays for AI screenings and live 1:1 and panel
// interviews (separate from CV credits). Backend: /api/v1/recruiters/interview-credits.

export type InterviewCreditItem = "ai_screening" | "one_to_one" | "panel" | "ai_notes";

export interface InterviewCreditRate {
  base?: number;
  per_block?: number;
  block_minutes?: number;
  per_extra_interviewer?: number;
}

export interface InterviewCreditLot {
  id: number;
  source: "purchase" | "grant" | "plan" | string;
  credits_granted: number;
  credits_remaining: number;
  status: string;
  expires_at: string | null;
  note: string | null;
  created_at: string | null;
}

export interface InterviewCreditSummary {
  /** False: interviews aren't charged for this company right now (charging off, or free of charge). */
  charging: boolean;
  free_of_charge: boolean;
  balance: number;
  /** Set aside for interviews that aren't over yet. */
  held: number;
  rates: Record<InterviewCreditItem, InterviewCreditRate>;
  own_rates: boolean;
  ai_screening_allowed: boolean;
  live_interviews_allowed: boolean;
  lots: InterviewCreditLot[];
}

export interface InterviewCreditTransaction {
  id: number;
  kind: string;
  credits: number;
  balance_after: number;
  interview_id: number | null;
  actor: string | null;
  note: string | null;
  created_at: string | null;
}

export interface InterviewCreditQuote {
  kind: "ai_screening" | "one_to_one" | "panel";
  credits: number;
  balance: number;
  enough: boolean;
  charging: boolean;
}

export interface InterviewCreditPack {
  id: number;
  name: string;
  slug: string;
  credits: number;
  price_usd: number;
  price_inr: number;
  validity_days: number;
  paddle_price_id: string | null;
  description: string | null;
}

/** One line per interview: what it cost (the call and AI notes), instead of every step. */
export type InterviewCreditUsageState = "set_aside" | "charged" | "given_back";
export interface InterviewCreditUsageRow {
  interview_id: number | null;
  key: string | null;
  kind: string | null;
  kind_label: string;
  round: string | null;
  candidate: string | null;
  when: string;
  status: string | null;
  minutes: number | null;
  items: { item: string; label: string; state: InterviewCreditUsageState; credits: number; set_aside: number }[];
  credits: number;
  set_aside: number;
  state: InterviewCreditUsageState;
}
export interface InterviewCreditUsage {
  total: number;
  interviews: InterviewCreditUsageRow[];
  other: { kind: string; label: string; credits: number; note: string | null; when: string | null }[];
  this_month: { credits: number; interviews: number };
  last_month: { credits: number; interviews: number };
}
