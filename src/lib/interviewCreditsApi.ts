import { api } from "@/lib/api";
import type { CheckoutContextRequest, CheckoutContextResponse } from "@/types/api";
import type {
  InterviewCreditPack,
  InterviewCreditQuote,
  InterviewCreditSummary,
  InterviewCreditTransaction,
  InterviewCreditUsage,
} from "@/types/interviewCredits";

const BASE = "/api/v1/recruiters/interview-credits";
const get = <T,>(path: string) => api.request<T>(`${BASE}${path}`, {}, true, true);

/** Interview credits (AI screening, live 1:1 and panel interviews). Never touches CV credits. */
export const interviewCreditsApi = {
  summary: () => get<InterviewCreditSummary>(""),
  history: (limit = 20, offset = 0) =>
    get<{ total: number; items: InterviewCreditTransaction[] }>(`/history?limit=${limit}&offset=${offset}`),
  /** What each interview cost, credits added, and this and last month's use (billing.view). */
  usage: (limit = 10, offset = 0) => get<InterviewCreditUsage>(`/usage?limit=${limit}&offset=${offset}`),
  quote: (kind: InterviewCreditQuote["kind"], minutes: number, interviewers = 1) =>
    get<InterviewCreditQuote>(`/quote?kind=${kind}&minutes=${minutes}&interviewers=${interviewers}`),
  packs: () => get<InterviewCreditPack[]>("/packs"),
  /** Paddle checkout context for a pack (`plan_config_id` is the pack id). Website only. */
  checkout: (data: CheckoutContextRequest) =>
    api.request<CheckoutContextResponse>(
      "/api/v1/payments/paddle/checkout/interview",
      { method: "POST", body: JSON.stringify(data) },
      true,
      true,
    ),
};

export const KIND_LABEL: Record<string, string> = {
  purchase: "Bought",
  grant: "Added by PreviewCV",
  plan: "Included in your plan",
  deduct: "Removed by PreviewCV",
  hold: "Set aside",
  release: "Given back",
  charge: "Charged",
  expire: "Expired",
  refund: "Refunded",
  revoke: "Removed by PreviewCV",
};

export const SOURCE_LABEL: Record<string, string> = {
  purchase: "Bought",
  grant: "From PreviewCV",
  plan: "Included in your plan",
};

/** Element id of the Interview Credits card on the Subscriptions tab. */
export const CREDITS_ANCHOR = "interview-credits";

/** Where recruiters see their interview credits and buy more (website only): the Subscriptions
 * tab, scrolled to the Interview Credits card. */
export const CREDITS_PAGE = `/recruiter/dashboard?tab=subscriptions#${CREDITS_ANCHOR}`;
