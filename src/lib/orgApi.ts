import { api } from "@/lib/api";

/** Organisation (divisions > departments > teams), approval chains, and job requests. */

export type UnitKind = "division" | "department" | "team";

export interface OrgUnit {
  id: number;
  kind: UnitKind;
  name: string;
  parent_id: number | null;
  code: string | null;
  description: string | null;
  head_member_id: number | null;
  head_name: string | null;
  member_ids: number[];
  archived: boolean;
}

export interface OrgPerson {
  member_id: number;
  name: string;
  email: string;
  role: string;
  job_scope: "all" | "department" | "assigned";
  status: string;
}

export interface OrgTree {
  units: OrgUnit[];
  people: OrgPerson[];
  can_manage?: boolean;
  /** Approval chains and finance limits: may see them, change the chains, change the limits. */
  can_see_approvals?: boolean;
  can_edit_approvals?: boolean;
  can_edit_finance?: boolean;
  my_unit_ids?: number[];
  my_department_ids?: number[];
}

export interface UnitInput {
  kind?: UnitKind;
  name?: string;
  parent_id?: number | null;
  head_member_id?: number | null;
  code?: string | null;
  description?: string | null;
}

export type ApproverRef = { type: "member"; id: number } | { type: "role"; key: "department_head" | "hiring_manager" | "owner" | "admin" };
export interface ApprovalStep {
  mode: "any" | "all";
  approvers: ApproverRef[];
}
export interface ApprovalChains {
  chains: { department_id: number | null; steps: ApprovalStep[]; updated_by_name: string | null; updated_at: string | null }[];
  default_steps: ApprovalStep[];
  roles: { key: string; label: string }[];
}

/** Job types and experience levels as the Create job form has them. */
export type JobType = "full_time" | "part_time" | "contract" | "internship" | "temporary" | "freelance" | "other";
export type ExperienceLevel = "entry" | "junior" | "mid" | "senior" | "lead" | "director" | "executive";

/** The job part of a request, in the Create job form's shape (names and codes from the same pickers). */
export interface JobDetails {
  job_title_id?: number | null;
  country?: string | null;
  country_code?: string | null;
  state?: string | null;
  state_code?: string | null;
  city?: string | null;
  postal_code?: string | null;
  street_address?: string | null;
  job_type?: JobType | null;
  experience_level?: ExperienceLevel | null;
  is_remote?: boolean;
  is_confidential?: boolean;
  /** HTML, cleaned by the server. */
  description?: string | null;
  responsibilities?: string | null;
  requirements?: string | null;
  required_skills?: string[];
  preferred_skills?: string[];
  categories?: string[];
}

export type RequisitionStatus =
  | "draft" | "submitted" | "changes_requested" | "approved" | "rejected" | "on_hold" | "cancelled" | "converted" | "filled";

export interface Requisition {
  id: number;
  number: string;
  title: string;
  status: RequisitionStatus;
  department_id: number | null;
  department: string | null;
  team_id: number | null;
  team: string | null;
  openings: number;
  location: string | null;
  work_mode: "onsite" | "hybrid" | "remote" | null;
  employment_type: "full_time" | "part_time" | "contract" | "internship" | "temporary" | null;
  experience_min: number | null;
  experience_max: number | null;
  salary_min: number | null;
  salary_max: number | null;
  currency: string | null;
  salary_period: "year" | "month" | "hour" | null;
  salary: string;
  reason: "new" | "replacement";
  replacing: string | null;
  target_start_date: string | null;
  priority: "low" | "normal" | "high" | "urgent";
  skills: string[];
  hiring_manager_member_id: number | null;
  hiring_manager: string | null;
  recruiter_member_id: number | null;
  recruiter: string | null;
  requested_by_member_id: number | null;
  requested_by: string;
  job_posting_id: number | null;
  submitted_at: string | null;
  decided_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  /** Names of the approvers the current step still waits for. */
  awaiting: string[];
  awaiting_me: boolean;
  can_edit: boolean;
  /** Openings filled by accepted hires on the request's job (older backends: absent). */
  filled_count?: number;
  filled_at?: string | null;
  time_to_fill_days?: number | null;
  backfill_of_id?: number | null;
  can_backfill?: boolean;
  /** A finance approval step was added (salary above the company's threshold). */
  needs_finance?: boolean;
  // Detail only:
  justification?: string | null;
  jd_html?: string | null;
  job_details?: JobDetails | null;
  approval_plan?: { mode: "any" | "all"; finance?: boolean; approvers: { key: string; name: string }[] }[] | null;
  current_step?: number | null;
  round?: number;
  approvals?: { round: number; step: number; approver: string; approver_key?: string; decision: "approved" | "rejected" | "changes_requested"; comment: string | null; at: string }[];
  events?: { kind: string; by: string; detail: Record<string, unknown> | null; at: string }[];
  can_submit?: boolean;
  can_recall?: boolean;
  can_manage?: boolean;
  can_convert?: boolean;
  can_cancel?: boolean;
}

export interface RequisitionInput {
  title: string;
  department_id: number | null;
  team_id?: number | null;
  openings: number;
  location?: string | null;
  work_mode?: Requisition["work_mode"];
  employment_type?: Requisition["employment_type"];
  experience_min?: number | null;
  experience_max?: number | null;
  salary_min?: number | null;
  salary_max?: number | null;
  currency?: string | null;
  salary_period?: Requisition["salary_period"];
  reason: "new" | "replacement";
  replacing?: string | null;
  target_start_date?: string | null;
  priority: Requisition["priority"];
  justification?: string | null;
  skills: string[];
  jd_html?: string | null;
  hiring_manager_member_id?: number | null;
  job_details?: JobDetails | null;
}

export interface RequisitionList {
  requisitions: Requisition[];
  counts: Record<string, number>;
  awaiting_me: number;
  /** From the company's country (INR, AED, ...). */
  default_currency?: string;
  can_create: boolean;
  can_manage: boolean;
}

/** Prefill for the Create job form; send requisition_id when saving the job to link them. */
export interface JobDraftFromRequest {
  requisition_id: number;
  /** e.g. REQ-0007 */
  number?: string;
  title: string;
  department_id: number | null;
  team_id: number | null;
  hiring_manager_member_id: number | null;
  vacancies: number;
  location: string | null;
  work_mode: Requisition["work_mode"];
  employment_type: Requisition["employment_type"];
  experience_min: number | null;
  experience_max: number | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_type: "yearly" | "monthly" | "hourly" | null;
  skills: string[];
  description_html: string | null;
  job_details?: JobDetails | null;
}

const O = "/api/v1/recruiters/org";
const R = "/api/v1/recruiters/requisitions";
const body = (method: string, data?: unknown): RequestInit => ({ method, body: data === undefined ? undefined : JSON.stringify(data) });
const get = <T,>(path: string) => api.request<T>(path, {}, true, true);
const send = <T,>(method: string, path: string, data?: unknown) => api.request<T>(path, body(method, data), true, true);

export const orgApi = {
  tree: () => get<OrgTree>(O),
  createUnit: (u: UnitInput) => send<OrgTree>("POST", `${O}/units`, u),
  updateUnit: (id: number, u: UnitInput) => send<OrgTree>("PUT", `${O}/units/${id}`, u),
  archiveUnit: (id: number) => send<OrgTree>("DELETE", `${O}/units/${id}`),
  setMembers: (id: number, memberIds: number[]) => send<OrgTree>("PUT", `${O}/units/${id}/members`, { member_ids: memberIds }),
  chains: () => get<ApprovalChains>(`${O}/approval-chains`),
  /** department_id null = the company default. Empty steps on a department = use the default. */
  saveChain: (departmentId: number | null, steps: ApprovalStep[]) =>
    send<ApprovalChains>("PUT", `${O}/approval-chains`, { department_id: departmentId, steps }),
  finance: () => get<FinanceApproval>(`${O}/finance-approval`),
  saveFinance: (approvers: FinanceApprover[], thresholds: FinanceThreshold[]) =>
    send<FinanceApproval>("PUT", `${O}/finance-approval`, { approvers, thresholds }),
};

export type FinanceApprover = { type: "member"; id: number } | { type: "role"; key: "owner" };
export interface FinanceThreshold {
  currency: string;
  period: "year" | "month" | "hour";
  amount: number;
}
export interface FinanceApproval {
  approvers: FinanceApprover[];
  thresholds: FinanceThreshold[];
  updated_by_name: string | null;
  updated_at: string | null;
}

export const requestsApi = {
  list: (opts: { view?: "all" | "mine" | "awaiting"; status?: string; department_id?: number } = {}) => {
    const q = new URLSearchParams();
    Object.entries(opts).forEach(([k, v]) => v !== undefined && v !== "" && q.append(k, String(v)));
    const s = q.toString();
    return get<RequisitionList>(`${R}${s ? `?${s}` : ""}`);
  },
  get: (id: number) => get<Requisition>(`${R}/${id}`),
  create: (input: RequisitionInput) => send<Requisition>("POST", R, input),
  update: (id: number, input: RequisitionInput) => send<Requisition>("PUT", `${R}/${id}`, input),
  submit: (id: number) => send<Requisition>("POST", `${R}/${id}/submit`),
  recall: (id: number) => send<Requisition>("POST", `${R}/${id}/recall`),
  decide: (id: number, decision: "approve" | "reject" | "request_changes", comment?: string) =>
    send<Requisition>("POST", `${R}/${id}/decide`, { decision, comment: comment || null }),
  hold: (id: number, reason?: string) => send<Requisition>("POST", `${R}/${id}/hold`, { reason: reason || null }),
  resume: (id: number) => send<Requisition>("POST", `${R}/${id}/resume`),
  cancel: (id: number, reason?: string) => send<Requisition>("POST", `${R}/${id}/cancel`, { reason: reason || null }),
  assign: (id: number, recruiterMemberId: number | null) =>
    send<Requisition>("PUT", `${R}/${id}/assign`, { recruiter_member_id: recruiterMemberId }),
  jobDraft: (id: number) => get<JobDraftFromRequest>(`${R}/${id}/job-draft`),
  /** Someone hired through this request left: a draft replacement request with the same details. */
  backfill: (id: number, openings: number, replacing?: string) =>
    send<Requisition>("POST", `${R}/${id}/backfill`, { openings, replacing: replacing || null }),
};

export const REQUEST_STATUS: Record<RequisitionStatus, { label: string; pill: string }> = {
  draft: { label: "Draft", pill: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200" },
  submitted: { label: "Waiting for approval", pill: "bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200" },
  changes_requested: { label: "Changes requested", pill: "bg-amber-50 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200" },
  approved: { label: "Approved", pill: "bg-green-50 text-green-700 dark:bg-green-900/40 dark:text-green-200" },
  rejected: { label: "Rejected", pill: "bg-red-50 text-red-700 dark:bg-red-900/40 dark:text-red-200" },
  on_hold: { label: "On hold", pill: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300" },
  cancelled: { label: "Cancelled", pill: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400" },
  converted: { label: "Job created", pill: "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-200" },
  filled: { label: "Filled", pill: "bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-100" },
};
