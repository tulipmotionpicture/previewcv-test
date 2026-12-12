import { api } from "@/lib/api";

/** Offer letters: templates and offers (recruiters), and the candidate's offer page. */

export type OfferStatus =
  | "draft" | "sent" | "viewed" | "accepted" | "declined" | "expired" | "withdrawn" | "replaced" | "reneged";
export type SalaryPeriod = "year" | "month" | "hour";

export interface OfferTemplate {
  id: number;
  name: string;
  body: string;
  currency: string;
  expiry_days: number;
  created_by_name?: string | null;
  updated_at?: string | null;
}

export interface OfferField {
  name: string;
  label: string;
}

export interface OfferTemplatesResponse {
  templates: OfferTemplate[];
  fields: OfferField[];
  starter: string;
  default_currency: string;
  can_edit: boolean;
}

export interface OfferTerms {
  salary_amount?: number | null;
  currency: string;
  salary_period: SalaryPeriod;
  start_date?: string | null;
  location?: string | null;
  employment_type?: string | null;
  reporting_to?: string | null;
  joining_bonus?: string | null;
  benefits?: string | null;
  signatory_name?: string | null;
  signatory_title?: string | null;
  expiry_days: number;
}

export interface Offer {
  id: number;
  application_id: number;
  job_id: number;
  job_title?: string | null;
  candidate_name?: string | null;
  candidate_email?: string | null;
  status: OfferStatus;
  revision: number;
  replaces_offer_id?: number | null;
  template_id?: number | null;
  fields: Partial<OfferTerms>;
  summary: { salary: string; start_date: string; location: string; employment_type: string };
  timezone?: string | null;
  expires_at?: string | null;
  expiry: string;
  sent_at?: string | null;
  viewed_at?: string | null;
  responded_at?: string | null;
  decline_reason?: string | null;
  accepted_name?: string | null;
  withdrawn_reason?: string | null;
  created_by_name?: string | null;
  sent_by_name?: string | null;
  created_at?: string | null;
  body?: string | null;
  letter_html?: string | null;
}

export interface ApplicationOffers {
  offers: Offer[];
  can_make: boolean;
  blocked_reason: string | null;
  candidate_name: string | null;
  job_title: string;
  default_currency: string;
  default_signatory: { name: string; title: string };
  /** After a declined or expired offer with nothing new sent: when the application closes itself. */
  auto_close_at?: string | null;
}

export interface OfferInput {
  template_id?: number | null;
  body?: string | null;
  fields: OfferTerms;
  timezone?: string | null;
}

export interface CandidateOffer {
  key: string;
  status: OfferStatus;
  revision: number;
  job_title: string;
  company_name: string;
  company_logo_url?: string | null;
  application_id: number;
  summary: { salary: string; start_date: string; location: string; employment_type: string };
  expires_at?: string | null;
  expiry: string;
  sent_at?: string | null;
  responded_at?: string | null;
  can_respond: boolean;
  letter_html?: string;
  accepted_name?: string | null;
  decline_reason?: string | null;
  withdrawn_reason?: string | null;
  newer_key?: string | null;
  /** Why a withdrawn offer closed: "you" (they withdrew their application) or "company". */
  closed_by?: "you" | "company" | null;
}

const R = "/api/v1/recruiters/offers";
const C = "/api/v1/candidate/offers";

const body = (method: string, data?: unknown): RequestInit => ({
  method,
  body: data === undefined ? undefined : JSON.stringify(data),
});
// Recruiter calls (recruiter token), candidate calls (candidate token).
const rget = <T,>(path: string) => api.request<T>(`${R}${path}`, {}, true, true);
const rsend = <T,>(method: string, path: string, data?: unknown) =>
  api.request<T>(`${R}${path}`, body(method, data), true, true);
const cget = <T,>(path: string) => api.request<T>(`${C}${path}`, {}, true);
const csend = <T,>(method: string, path: string, data?: unknown) =>
  api.request<T>(`${C}${path}`, body(method, data), true);

export const offersApi = {
  templates: () => rget<OfferTemplatesResponse>("/templates"),
  saveTemplate: (t: { name: string; body: string; currency: string; expiry_days: number }, id?: number) =>
    id ? rsend<OfferTemplate>("PUT", `/templates/${id}`, t) : rsend<OfferTemplate>("POST", "/templates", t),
  deleteTemplate: (id: number) => rsend<{ ok: boolean }>("DELETE", `/templates/${id}`),
  previewTemplate: (t: { body: string; currency: string; expiry_days: number }) =>
    rsend<{ html: string; unknown_fields: string[] }>("POST", "/templates/preview", t),

  list: (status?: string) =>
    rget<{ offers: Offer[]; counts: Record<string, number> }>(status ? `?status=${encodeURIComponent(status)}` : ""),
  forApplication: (applicationId: number) => rget<ApplicationOffers>(`/applications/${applicationId}`),
  create: (applicationId: number, input: OfferInput) => rsend<Offer>("POST", `/applications/${applicationId}`, input),
  get: (id: number) => rget<Offer>(`/${id}`),
  update: (id: number, input: OfferInput) => rsend<Offer>("PUT", `/${id}`, input),
  remove: (id: number) => rsend<{ ok: boolean }>("DELETE", `/${id}`),
  preview: (id: number) => rsend<{ html: string; expiry: string }>("POST", `/${id}/preview`),
  send: (id: number, message?: string) => rsend<Offer>("POST", `/${id}/send`, { message: message || null }),
  withdraw: (id: number, reason?: string) => rsend<Offer>("POST", `/${id}/withdraw`, { reason: reason || null }),
  revise: (id: number) => rsend<Offer>("POST", `/${id}/revise`),
  /** The candidate accepted, then backed out: closes the application as withdrawn. */
  backedOut: (id: number, reason?: string) => rsend<Offer>("POST", `/${id}/backed-out`, { reason: reason || null }),

  mine: () => cget<{ offers: CandidateOffer[] }>(""),
  mineOne: (key: string) => cget<CandidateOffer>(`/${encodeURIComponent(key)}`),
  accept: (key: string, fullName: string) =>
    csend<CandidateOffer>("POST", `/${encodeURIComponent(key)}/accept`, { full_name: fullName, agree: true }),
  decline: (key: string, reason?: string) =>
    csend<CandidateOffer>("POST", `/${encodeURIComponent(key)}/decline`, { reason: reason || null }),
};

export const OFFER_STATUS: Record<OfferStatus, { label: string; pill: string }> = {
  draft: { label: "Draft", pill: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200" },
  sent: { label: "Sent", pill: "bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200" },
  viewed: { label: "Viewed", pill: "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-200" },
  accepted: { label: "Accepted", pill: "bg-green-50 text-green-700 dark:bg-green-900/40 dark:text-green-200" },
  declined: { label: "Declined", pill: "bg-red-50 text-red-700 dark:bg-red-900/40 dark:text-red-200" },
  expired: { label: "Expired", pill: "bg-amber-50 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200" },
  withdrawn: { label: "Withdrawn", pill: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300" },
  replaced: { label: "Replaced", pill: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400" },
  reneged: { label: "Backed out", pill: "bg-red-50 text-red-700 dark:bg-red-900/40 dark:text-red-200" },
};

export const CURRENCIES = ["INR", "AED", "SAR", "QAR", "KWD", "BHD", "OMR", "USD", "EUR", "GBP", "SGD", "AUD",
  "CAD", "EGP", "PKR", "BDT", "LKR", "NPR", "MYR", "PHP"];
