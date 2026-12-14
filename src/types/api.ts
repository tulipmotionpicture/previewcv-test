export interface User {
  id: number;
  email: string;
  full_name: string;
  phone?: string;
  created_at?: string;
  location?: string;
  current_position?: string;
  bio?: string;
  profile_image_url?: string;
  is_active?: boolean;
  is_verified?: boolean;
  is_email_verified?: boolean;
}

export interface Recruiter {
  id: number;
  email: string;
  username: string;
  recruiter_type?: string;
  display_name?: string;
  full_name?: string;
  company_name?: string;
  company_website?: string;
  company_size?: string;
  industry?: string;
  bio?: string;
  kyc_status: string;
  location?: string;
  country?: string | null;
  linkedin_url?: string;
  phone?: string;
  is_verified?: boolean;
  is_email_verified?: boolean;
  profile_url?: string;
  company_logo_url?: string;
  specialization?: string;
  years_experience?: number;
  created_at?: string;
  last_login?: string;
  // Who is signed in: the owner or a team member (recruiter teams).
  actor?: import("./team").RecruiterActor;
}

export interface PdfResume {
  id: number;
  user_id?: number;
  resume_name: string;
  description?: string;
  original_filename: string;
  stored_filename?: string;
  file_size_bytes?: number;
  file_size_mb: number;
  file_hash?: string;
  bunny_cdn_url?: string;
  is_active: boolean;
  is_public: boolean;
  permanent_link?: {
    token: string;
    share_url: string;
    qr_code_base64: string;
    view_count: number;
    access_count: number;
  } | null;
  created_at: string;
  updated_at: string;
}

export interface Resume {
  id: number;
  name: string;
  template_id: number;
  language: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  template_name?: string | null;
  has_permanent_link?: boolean;
  permanent_token?: string;
  share_url?: string;
  qr_code_base64?: string;
  view_count?: number;
  access_count?: number;
}

export type JobStatus =
  | "pending_approval"
  | "approved"
  | "rejected"
  | "published"
  | "deactivated"
  | "expired";

export interface Job {
  id: number;
  slug: string;
  recruiter_id: number;
  title: string;
  company_name: string;
  company_logo_url?: string;
  location: string;
  country?: string;
  state?: string;
  city?: string;
  // Optional, set by the recruiter. Emitted in the JobPosting address (Google for Jobs
  // flags their absence). street_address is null for confidential jobs.
  street_address?: string | null;
  postal_code?: string | null;
  // Number of open positions; null when the recruiter didn't say.
  vacancies?: number | null;
  job_type: "full_time" | "part_time" | "contract" | "freelance" | "internship";
  description: string;
  requirements?: string;
  responsibilities?: string;
  // null when the recruiter chose not to show the salary.
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string;
  salary_type?: "hourly" | "weekly" | "monthly" | "yearly";
  is_remote: boolean;
  is_confidential?: boolean;
  categories: string[];
  required_skills: string[];
  preferred_skills?: string[];
  experience_level: "entry" | "mid" | "senior" | "executive";
  posted_date: string;
  application_count: number;
  view_count: number;
  status: JobStatus;
  created_at: string;
  is_active: boolean;
  updated_at: string;
  // Lifecycle fields (public detail endpoints): drive the candidate apply UI off these.
  is_expired?: boolean;
  accepting_applications?: boolean;
  expires_at?: string;
  application_deadline?: string | null;
  // Extended fields for UI
  recruiter_username?: string;
  recruiter_profile_url?: string;
  industry?: string;
  is_bookmarked?: boolean;
  is_applied: boolean;
  // Organisation (recruiter side only); null when not set.
  department_id?: number | null;
  team_id?: number | null;
  hiring_manager_member_id?: number | null;
  /** The job request this job was created from. */
  requisition_id?: number | null;
}

// One AI-generated content variant returned by
// POST /api/v1/recruiters/jobs/generate-content. The text fields are PLAIN TEXT
// (newlines + "- " bullets), not HTML.
export interface JobContentVariant {
  label: string;
  description: string;
  responsibilities?: string | null;
  requirements?: string | null;
  salary_currency?: string;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_type?: "hourly" | "weekly" | "monthly" | "yearly" | string;
  required_skills?: string[];
  preferred_skills?: string[];
  categories?: string[];
}

export interface JobContentGenerateResponse {
  variants: JobContentVariant[];
  status?: string;
}

export interface ApplicationApplicant {
  id: number;
  email: string;
  full_name: string;
  role?: string;
  created_at?: string;
  first_name?: string;
  last_name?: string;
  country_code?: string;
  phone_code?: string;
  phone?: string;
  date_of_birth?: string;
  gender?: string;
  nationality?: string;
  country?: string;
  state?: string;
  city?: string;
  street_number?: string;
  address?: string;
  postal_zip_code?: string;
  profile_image_url?: string;
}

export interface ApplicationResumeDetail {
  id: number;
  name: string;
  current_title?: string;
  pdf_url?: string | null;
  created_at?: string;
}

export interface ApplicationResume {
  id: number;
  name: string;
  current_title?: string | null;
  pdf_url?: string | null;
  created_at?: string;
}

export interface ScoreBreakdown {
  skills_match: number;
  experience_match: number;
  location_match: number;
  job_type_match: number;
  category_match: number;
  salary_match: number;
}

export interface ApplicationUploadedResume {
  id: number;
  name?: string;
  resume_name?: string;
  pdf_url?: string | null;
  created_at?: string;
}

/**
 * How well the resume submitted with an application matches the job, scored exactly as
 * the recruiter's ATS ranks applicants (candidate's own applications only).
 */
export interface ApplicationMatch {
  score: number; // 0-100
  tier: "excellent" | "good" | "fair" | "weak";
  /** The resume had too little detail (skills, experience) to score; score is 0. */
  insufficient_data: boolean;
  required_skills_total: number;
  required_skills_matched: number;
  /** Required skills not found on the resume, in the employer's wording. */
  missing_required_skills: string[];
}

export interface Application {
  id: number;
  job_id: number;
  candidate_id: number;
  user_id: number;
  candidate_name: string;
  candidate_email: string;
  resume_id: number;
  uploaded_resume_id?: number | null;
  cover_letter_id?: number | null;
  status:
    | "applied"
    | "under_review"
    | "shortlisted"
    | "interview_scheduled"
    | "interviewed"
    | "offered"
    | "accepted"
    | "rejected"
    | "withdrawn"
    | "declined";
  applied_at: string;
  updated_at: string;
  created_at?: string;
  custom_message?: string | null;
  cover_letter?: string;
  notes?: string;
  applicant?: ApplicationApplicant;
  resume?: ApplicationResume;
  uploaded_resume?: ApplicationUploadedResume | null;
  // Job details (if populated by API)
  job?: Job;
  job_title?: string;
  company_name?: string;
  job_slug?: string;
  company_logo_url?: string;
  location?: string;
  is_remote?: boolean;
  job_type?: string;
  experience_level?: string;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string;
  salary_type?: "hourly" | "weekly" | "monthly" | "yearly";
  is_job_active?: boolean;
  match?: ApplicationMatch | null;
  posted_date?: string;
  application_deadline?: string | null;
  total_applicants?: number;
  recruiter_viewed?: boolean;
  recruiter_viewed_at?: string | null;
  recruiter_view_count?: number;
  recruiter_message?: string | null;
  recruiter_message_at?: string | null;
  interview?: any | null;
  // Relevance scoring (returned by /jobs/posting/{job_id}/applications). All optional so other
  // endpoints that omit them still type-check.
  relevance_score?: number;
  relevance_tier?: string; // "excellent" | "good" | "fair" | "weak" | ...
  score_breakdown?: ScoreBreakdown;
  matched_required_skills?: string[];
  missing_required_skills?: string[];
  matched_preferred_skills?: string[];
  missing_preferred_skills?: string[];
  top_skills?: string[];
  years_experience?: number;
  highlights?: string[];
  ai_insight?: string | null;
  insufficient_data?: boolean;
  // Recruiter teams: latest teammate recommendation (null when none or teams are off).
  team_recommendation?: TeamRecommendation | null;
}

/** Latest team recommendation on an application (recruiter teams). */
export interface TeamRecommendation {
  status: string; // shortlisted | interview_scheduled | offered | rejected
  author_name?: string | null;
  author_key: string; // "owner" | "m:<member id>"
  created_at?: string | null;
  count: number;
  mine: boolean; // the signed-in person recommended on it
}

export interface JobApplicationsResponse {
  success: boolean;
  job_id: number;
  job_title: string;
  total_applications: number;
  applications: Application[];
  sort?: string;
  min_score?: number;
  // Plan-cap metadata (drive the "upgrade to see more" UI). Paid/unlimited: is_capped=false,
  // locked_applicants=0, applicants_per_job=null.
  total_applicants?: number;
  accessible_applicants?: number;
  locked_applicants?: number;
  applicants_per_job?: number | null;
  is_capped?: boolean;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
    has_next: boolean;
    has_prev: boolean;
  };
}

export interface MyApplicationsResponse {
  success: boolean;
  total: number;
  pagination: {
    total: number;
    limit: number;
    offset: number;
    page: number;
    total_pages: number;
    has_more: boolean;
    has_previous: boolean;
  };
  applications: Application[];
}

export interface ApplicationStatsResponse {
  success: boolean;
  total_applications: {
    total: number;
    weekly_change: number;
    percentage_change?: number;
  };
  interview_invites: {
    total: number;
    weekly_change: number;
    percentage_change?: number;
  };
  offers_received: {
    total: number;
    weekly_change: number;
    percentage_change?: number;
  };
}

export interface ApplicationDetailResponse {
  success: boolean;
  application: {
    id: number;
    status: Application["status"];
    applied_at: string;
    custom_message?: string | null;
    portfolio_items: string[];
    created_at: string;
    updated_at: string;
  };
  candidate: ApplicationApplicant;
  job: {
    id: number;
    title: string;
    slug: string;
    company_name: string;
    location: string;
  };
  resume: ApplicationResumeDetail | null;
  uploaded_resume: ApplicationUploadedResume | null;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user?: User; // returned for candidate login
  recruiter?: Recruiter; // returned for recruiter login if any
}

export interface PaginatedResponse<T> {
  items?: T[];
  jobs?: T[];
  total: number;
  data?: T[];
  page: number;
  size: number;
  pages: number;
}

export interface MyJobPostingResponse<T> {
  success: boolean;
  data: {
    jobs: T[];
    pagination: {
      total: number;
      page: number;
      per_page: number;
      total_pages: number;
      has_next: boolean;
      has_previous: boolean;
      offset: number;
      limit: number;
    };
  };
}

export interface ApiResponse {
  success?: boolean;
  message?: string;
  [key: string]: unknown;
}

export interface RecruiterProfileResponse {
  success: boolean;
  recruiter: Recruiter;
}

export interface TopHiringPartner {
  id: number;
  username: string;
  company_name: string;
  company_logo_url?: string;
  industry?: string;
  active_jobs_count: number;
}

export interface TopHiringPartnersResponse {
  success: boolean;
  total: number;
  hiring_partners: TopHiringPartner[];
}

export interface TopEmployersResponse {
  success: boolean;
  total: number;
  top_employers: TopEmployer[];
}

export interface TopEmployer {
  recruiter_slug: string;
  company_name: string;
  // Nullable in practice: the API returns null for employers that never uploaded a logo.
  company_logo_url?: string | null;
}

// KYC Types
export interface KycDocument {
  id: number;
  recruiter_id: number;
  document_type: string;
  original_filename: string;
  file_size_bytes: number;
  file_size_mb: number;
  status: string;
  document_number?: string;
  issuing_authority?: string;
  issue_date?: string;
  expiry_date?: string;
  is_expired: boolean;
  days_until_expiry?: number;
  needs_renewal_warning: boolean;
  issuing_country: string;
  reviewed_at?: string;
  rejection_reason?: string;
  created_at: string;
  updated_at: string;
  download_url?: string;
}

export interface KycStatus {
  kyc_status: "not_submitted" | "pending_review" | "approved" | "rejected";
  kyc_status_display: string;
  kyc_submitted_at?: string;
  kyc_approved_at?: string;
  kyc_rejection_reason?: string;
  can_post_jobs: boolean;
  uploaded_documents_count: number;
  approved_documents_count: number;
  rejected_documents_count: number;
  can_resubmit: boolean;
  pending_documents_count: number;
}

export interface KycRequirement {
  id: number;
  country_code: string;
  recruiter_type: string;
  document_type: string;
  is_required: boolean;
  display_name: string;
  description: string;
  // What the document number is called and what it looks like, e.g. "GSTIN" /
  // "15 characters, e.g. 22AAAAA0000A1Z5". Managed by staff in the admin panel.
  number_label?: string | null;
  number_hint?: string | null;
  accepts_expiry_date: boolean;
  max_age_days?: number;
  priority: number;
  display_order: number;
}

export interface KycRequirementsResponse {
  requirements: KycRequirement[];
  country_code: string;
  recruiter_type: string;
}

// Pricing Types
export interface JobPlan {
  id: number;
  name: string;
  slug: string;
  job_post_limit: number | null;
  applicants_per_job: number | null;
  job_duration_days: number;
  has_basic_visibility: boolean;
  has_limited_analytics: boolean;
  has_analytics: boolean;
  has_bulk_messaging: boolean;
  has_featured_jobs: boolean;
  has_priority_support: boolean;
  price_usd: string;
  price_inr: string;
  billing_period: string;
  description: string;
  is_active: boolean;
  is_default: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  // Paddle plan mapping (admin-managed). Recruiters choose how to pay for a Job plan:
  // paddle_price_id is the one-time "pay once" price, paddle_recurring_price_id the
  // subscription price that renews automatically. Either may be missing.
  paddle_product_id?: string | null;
  paddle_price_id?: string | null;
  paddle_recurring_price_id?: string | null;
}

/** How a Job plan is paid for: once (one period, bought again by the recruiter) or automatically. */
export type JobBilling = "once" | "auto";

export interface CvPlan {
  id: number;
  name: string;
  slug: string;
  credits_per_period: number;
  has_advanced_filters: boolean;
  has_bulk_download: boolean;
  has_priority_cv_access: boolean;
  price_usd: string;
  price_inr: string;
  billing_period: string;
  description: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  // Paddle plan mapping (admin-managed)
  paddle_product_id?: string | null;
  paddle_price_id?: string | null;
  credit_validity_days?: number | null;
}

export interface RecruiterPricingResponse {
  job_plans: JobPlan[];
  cv_plans: CvPlan[];
}

// Subscription Types
export type SubscriptionStatus =
  | "active"
  | "cancelled"
  | "expired"
  | "paused"
  | "past_due"
  | "replaced"
  | "refunded";

export interface JobSubscription {
  id: number;
  recruiter_id: number;
  plan_config_id: number;
  status: SubscriptionStatus;
  stripe_subscription_id: string | null;
  razorpay_subscription_id: string | null;
  paddle_subscription_id?: string | null;
  paddle_transaction_id?: string | null;
  paddle_customer_id?: string | null;
  current_period_start: string;
  current_period_end: string;
  jobs_posted_this_period: number;
  period_reset_at: string;
  canceled_at: string | null;
  cancel_at_period_end: boolean;
  created_at: string;
  updated_at: string;
  plan_config: JobPlan;
  jobs_remaining?: number;
  can_post_jobs?: boolean;
  days_until_renewal?: number;
  // Admin-granted trial fields
  is_trial?: boolean;
  trial_ends_at?: string | null;
  /** "auto": renews through Paddle; "once": paid once; null: free plan or trial. */
  renewal?: JobBilling | null;
  /** End of the last paid period, counting periods already bought ahead. */
  paid_until?: string | null;
  /** Paid periods bought ahead that start after this one. */
  upcoming_periods?: number;
}

export interface CvSubscription {
  id: number;
  recruiter_id: number;
  plan_config_id: number;
  status: SubscriptionStatus;
  credits_remaining: number;
  credits_used_this_period: number;
  stripe_subscription_id: string | null;
  razorpay_subscription_id: string | null;
  paddle_subscription_id?: string | null;
  paddle_transaction_id?: string | null;
  paddle_customer_id?: string | null;
  current_period_start: string;
  current_period_end: string;
  canceled_at: string | null;
  cancel_at_period_end: boolean;
  created_at: string;
  updated_at: string;
  plan_config: CvPlan;
  credits_percentage_used?: number;
  has_credits?: boolean;
  days_until_renewal?: number;
  // CV credit pack (Paddle hybrid model) fields
  pack_type?: "free" | "one_time" | null;
  pack_expires_at?: string | null;
  credits_purchased?: number | null;
  // Admin-granted trial fields
  is_trial?: boolean;
  trial_ends_at?: string | null;
}

export interface SubscriptionDashboard {
  job_subscription: JobSubscription | null;
  cv_subscription: CvSubscription | null;
  has_active_job_subscription: boolean;
  has_active_cv_subscription: boolean;
  total_monthly_cost_usd: number;
  total_monthly_cost_inr: number;
}

export interface PlanSummary {
  job_plan: {
    name: string;
    billing_cycle: string;
    posts_remaining: number;
    posts_limit: number;
    renewal_date: string;
    amount: number;
  } | null;
  cv_plan: {
    name: string;
    credits_remaining: number;
    expiry_date: string | null;
  } | null;
}

export interface SubscriptionHistory {
  subscription_id: number;
  subscription_type: string;
  plan_name: string;
  status: string;
  started_at: string;
  ended_at: string | null;
  is_current: boolean;
}

export interface SubscriptionHistoryResponse {
  job_subscriptions: SubscriptionHistory[];
  cv_subscriptions: SubscriptionHistory[];
}

export interface CreditsBalance {
  total_credits: number;
  credits_used: number;
  credits_remaining: number;
  credits_purchased_this_month: number;
  credits_used_this_month: number;
  recent_transactions: CreditTransaction[];
}

export interface CreditTransaction {
  id: number;
  type: "purchase" | "usage" | "refund" | "bonus";
  credits: number;
  description: string;
  created_at: string;
}

export interface CreateJobSubscriptionRequest {
  plan_config_id: number;
}

export interface CreateCvSubscriptionRequest {
  plan_config_id: number;
}

export interface CancelSubscriptionRequest {
  cancel_at_period_end: boolean;
  cancellation_reason?: string;
}

export interface CancelSubscriptionResponse {
  subscription_id: number;
  subscription_type: string;
  status: string;
  canceled_at: string;
  cancel_at_period_end: boolean;
  will_expire_at: string;
  message: string;
}

// --- Recruiter Dashboard Analytics ---
export interface TrendMetric {
  count: number;
  change_percentage: number | null;
  previous_month_count: number;
  trend: "up" | "down" | "stable";
}

export interface InterviewMetrics extends TrendMetric {
  upcoming: number;
  completed: number;
  total: number;
}

export interface PendingApprovalsMetrics {
  jobs_pending_approval: number;
  applications_pending_review: number;
  total: number;
}

export interface ApplicationPipeline {
  applied: number;
  under_review: number;
  shortlisted?: number;
  interview_scheduled: number;
  interviewed: number;
  offered: number;
  accepted: number;
  rejected: number;
  withdrawn: number;
}

export interface TopJobMetric {
  job_id: number;
  title: string;
  application_count: number;
  view_count: number;
  posted_date: string;
}

export interface SubscriptionUsageMetrics {
  plan_name: string;
  jobs_posted_this_period: number;
  jobs_remaining: number;
  cv_credits_remaining: number;
  period_end: string;
}

export interface AnalyticsPeriod {
  current_month_start: string;
  current_month_end: string;
  previous_month_start: string;
  previous_month_end: string;
}

export interface RecruiterDashboardAnalytics {
  success: boolean;
  active_jobs: TrendMetric;
  total_applications: TrendMetric;
  interviews: InterviewMetrics;
  pending_approvals: PendingApprovalsMetrics;
  application_pipeline: ApplicationPipeline;
  top_jobs: TopJobMetric[];
  subscription_usage: SubscriptionUsageMetrics;
  period: AnalyticsPeriod;
  generated_at: string;
}

// CV Search Types
export interface CVSearchResult {
  // Nullable for intro-only ("No CV") candidates, who have no resume.
  resume_id: number | null;
  resume_name: string;
  professional_title: string;
  user_id: number;
  is_unlocked: boolean;
  unlocked_until?: string;
  // Intro (No-CV) candidate flags.
  is_intro_only?: boolean;
  // Use this to unlock an intro candidate (POST /unlock-intro/{id}). Null for normal resumes.
  intro_cv_info_id?: number | null;
  notice_period?: string | null;
  full_name: string;
  profile_image_url?: string;
  location: string;
  // Resume-derived fields are null for intro-only candidates.
  skills: string[] | null;
  experience_years: number | null;
  current_company?: string;
  highest_education: string | null;
  languages: string[] | null;
  certifications_count: number | null;
  profile_summary?: string;
  user_other_resumes?: Array<{
    resume_id: number;
    resume_name: string;
    professional_title: string;
    is_unlocked: boolean;
    created_at: string;
    updated_at: string;
  }>;
  in_buckets?: any[];
  bucket_count: number;
  last_active: string;
  open_to_work: boolean;
  created_at: string;
  updated_at: string;
}

export interface CVSearchResponse {
  results: CVSearchResult[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  has_next_page: boolean;
  has_previous_page: boolean;
  filters_applied: Record<string, any>;
  search_performed_at: string;
}

export interface SearchHistoryTrendItem {
  id: number;
  result_count: number;
  recorded_at: string;
}

export interface SearchResultCountTrendResponse {
  search_history_id: number;
  history: SearchHistoryTrendItem[];
  total_records: number;
}

export interface SearchHistoryItem {
  id: number;
  name?: string;
  search_name?: string;
  custom_name?: string;
  is_favorite?: boolean;
  filters: Record<string, any>;
  search_filters?: Record<string, any>;
  result_count: number;
  latest_result_count?: number;
  created_at: string;
  last_used_at: string;
  use_count: number;
  result_count_change?: number;
}

export interface SearchHistoryResponse {
  history: SearchHistoryItem[];
  total: number;
}

export interface CVUnlockResponse {
  success: boolean;
  message: string;
  credits_remaining: number;
  resume_id: number;
  resume_name: string;
  resume_pdf_url?: string;
  resume_data?: Record<string, any>;
  contact_info: {
    email?: string;
    phone?: string;
    full_name?: string;
    linkedin?: string;
    github?: string;
    website?: string;
  };
  unlocked_at: string;
  unlocked_until: string;
}

// Returned when unlocking an intro (No-CV) candidate. Flat contact/profile
// fields — there is no PDF or parsed resume data for an intro candidate.
export interface IntroUnlockResponse {
  success: boolean;
  message: string;
  credits_remaining: number;
  intro_cv_info_id: number;
  user_id: number;
  professional_title?: string | null;
  full_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  phone_country_code?: string | null;
  phone_number?: string | null;
  gender?: string | null;
  country?: string | null;
  state?: string | null;
  city?: string | null;
  street_number?: string | null;
  postal_zip_code?: string | null;
  full_address?: string | null;
  open_to_work?: boolean | null;
  notice_period?: string | null;
  unlocked_at: string;
  unlocked_until: string;
}

export interface CVBulkUnlockResponse {
  success: boolean;
  unlocked_count: number;
  already_unlocked_count: number;
  credits_used: number;
  credits_remaining: number;
  unlocked_resume_ids: number[];
  skipped_resume_ids: number[];
  summary_message: string;
}

export interface UnlockedProfile {
  id: number;
  recruiter_id: number;
  resume_id: number;
  unlocked_at: string;
  expires_at: string;
  credits_used: number;
  unlock_source: string;
  last_accessed_at?: string;
  view_count: number;
  download_count: number;
  profile_summary?: Record<string, any>;
}

export interface UnlockedProfilesResponse {
  unlocked_profiles: UnlockedProfile[];
  total: number;
  active_unlocks: number;
  expired_unlocks: number;
  total_credits_invested: number;
}

export interface CVAccessLog {
  id: number;
  recruiter_id: number;
  resume_id: number;
  access_type: string;
  credits_consumed: number;
  accessed_at: string;
  ip_address?: string;
  user_agent?: string;
}

export interface AccessLogsResponse {
  access_logs: CVAccessLog[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  total_credits_consumed: number;
  total_searches: number;
  total_unlocks: number;
  total_views: number;
  total_downloads: number;
}

export interface CVCreditsStatus {
  credits_remaining: number;
  total_unlocked_profiles: number;
  active_unlocks: number;
  message: string;
}

// Bucket Types
export interface Bucket {
  id: number;
  recruiter_id: number;
  name: string;
  description?: string;
  color?: string;
  icon?: string;
  display_order: number;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface BucketWithStats extends Bucket {
  item_count: number;
  avg_rating?: number;
  locked_count?: number;
  unlocked_count?: number;
}

export interface BucketListResponse {
  buckets: BucketWithStats[];
  total: number;
}

export interface BucketItem {
  id: number;
  bucket_id: number;
  resume_id: number;
  recruiter_id: number;
  display_order: number;
  notes?: string;
  rating?: number;
  status?: string;
  added_at: string;
  updated_at: string;
}

export interface ResumeBucketInfo {
  item_id: number;
  bucket_id: number;
  bucket_name: string;
  bucket_color?: string;
  rating?: number;
  status?: string;
  notes?: string;
  added_at: string;
}

export interface AddResumesToBucketRequest {
  resume_ids: number[];
  notes?: string;
  rating?: number;
  status?: string;
}

export interface AddResumesToBucketResponse {
  success: boolean;
  message: string;
  data: {
    bucket_id: number;
    added_count: number;
    skipped_count: number;
  };
}

export interface BucketActivityLog {
  id: number;
  bucket_id: number;
  recruiter_id: number;
  action: string;
  metadata?: Record<string, any>;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}

// Bulk Download Types
export interface BulkDownloadTaskResponse {
  task_id: string;
  status: "pending" | "processing" | "completed" | "success" | "failed" | "failure";
  message: string;
  resume_count?: number;
  skipped_count?: number;
  skipped_applicants?: string[];
}

export interface TaskStatusResponse {
  task_id: string;
  task_type?: string;
  status: "pending" | "processing" | "completed" | "success" | "failed" | "failure";
  progress?: number;
  // New: signed download URL is returned at the top level when the ZIP is ready.
  file_url?: string;
  file_expires_at?: string;
  result?: {
    download_url?: string;
    total_resumes?: number;
    file_size_mb?: number;
    expires_at?: string;
  };
  error?: string;
  created_at?: string;
  updated_at?: string;
}

// ============================================================================
// Geo-location (currency auto-detect)
// Backend: GET /api/v1/pricing/detect-location
// ============================================================================
export interface GeoLocationResponse {
  country_code: string;
  country_name?: string | null;
  is_domestic: boolean;
  currency: string; // "USD" | "INR" | ...
  payment_gateway: string;
  detection_method: string;
}

// ============================================================================
// Paddle hybrid payment integration
// Backend routes: /api/v1/payments/paddle/*
// ============================================================================

export type PaddleEnvironment = "sandbox" | "production";

export type PaddlePurchaseKind = "job_subscription" | "cv_pack";

export type PaddleEffectiveFrom = "next_billing_period" | "immediately";

export type PaddleProrationMode =
  | "prorated_immediately"
  | "prorated_next_billing_period"
  | "full_immediately"
  | "full_next_billing_period"
  | "do_not_bill";

export interface CheckoutCustomData {
  recruiter_id: number;
  plan_type: "job" | "cv";
  plan_config_id: number;
  purchase_kind: PaddlePurchaseKind;
  [k: string]: unknown;
}

export interface CheckoutCustomerInfo {
  id?: string | null;
  email?: string | null;
}

export interface CheckoutContextRequest {
  plan_config_id: number;
  currency_hint?: string | null;
  success_url?: string | null;
  /** Job plans only: pay once for one period, or renew automatically. */
  billing?: JobBilling;
}

export interface CheckoutContextResponse {
  client_token: string;
  environment: PaddleEnvironment;
  price_id: string;
  is_subscription: boolean;
  customer: CheckoutCustomerInfo;
  custom_data: CheckoutCustomData;
  success_url?: string | null;
  locale?: string | null;
  display_amount_minor?: number | null;
  display_currency?: string | null;
  // CV-pack replacement awareness (only present for CV checkout)
  will_replace_active_pack?: boolean;
  active_pack_credits_remaining?: number | null;
  active_pack_expires_at?: string | null;
}

export interface PaddlePortalLinkResponse {
  url: string;
  expires_at?: string | null;
}

export interface PaddleSubscriptionCancelRequest {
  effective_from: PaddleEffectiveFrom;
  cancellation_reason?: string | null;
}

export interface PaddleSubscriptionUpdateRequest {
  new_plan_config_id: number;
  proration_billing_mode?: PaddleProrationMode;
}

export interface PaddleMutationAck {
  status: string; // "scheduled" | "applied" | ...
  paddle_subscription_id: string;
  effective_from?: string | null;
  message?: string | null;
}

// ---------------------------------------------------------------------------
// Notifications (inbox + push devices). Same shape for candidates and recruiters.
// ---------------------------------------------------------------------------

export type NotificationAccount = "candidate" | "recruiter";

export interface NotificationItem {
  id: number;
  event_type: string;
  title: string;
  body: string;
  /** Path on previewcv.com the notification opens, e.g. "/candidate/dashboard?tab=applications". */
  link_path: string | null;
  route: string | null;
  route_params: Record<string, number | string>;
  read: boolean;
  read_at: string | null;
  created_at: string | null;
}

export interface NotificationListResponse {
  success: boolean;
  notifications: NotificationItem[];
  unread_count: number;
  /** Pass as `before_id` for the next page; null when there are no more. */
  next_before_id: number | null;
}
