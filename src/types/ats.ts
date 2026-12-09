// ATS (hiring pipeline) types. Mirrors the backend's /api/v1/recruiters/ats responses.

export interface AtsStage {
  id: number;
  name: string;
  position: number;
  maps_to_status: string;
  color: string | null;
  count?: number;
}

export interface AtsTag {
  id: number;
  name: string;
  color: string | null;
}

export interface AtsPerson {
  id: number;
  name: string;
}

export interface ScoreBreakdown {
  skills_match: number;
  experience_match: number;
  location_match: number;
  job_type_match: number;
  category_match: number;
  salary_match: number;
}

export interface TeamRecommendation {
  status: string | null;
  author_name: string;
  author_key: string;
  created_at: string | null;
  count: number;
  mine: boolean;
}

/** The applicant-vs-job scoring used for shortlisting (same as the older applicant list). */
export interface ScoreFields {
  relevance_score: number | null;
  relevance_tier: string | null;
  years_experience: number | null;
  insufficient_data: boolean;
  score_breakdown: ScoreBreakdown | null;
  top_skills: string[];
  highlights: string[];
  matched_required_skills: string[];
  missing_required_skills: string[];
  matched_preferred_skills: string[];
  missing_preferred_skills: string[];
  required_total: number;
  ai_insight: string | null;
  team_recommendation: TeamRecommendation | null;
}

export interface AtsCard extends ScoreFields {
  id: number;
  status: string;
  stage_id: number | null;
  applied_at: string | null;
  source: string | null;
  viewed: boolean;
  applicant: {
    id: number;
    full_name: string | null;
    email: string | null;
    city: string | null;
    country: string | null;
    current_title: string | null;
  };
  tags: AtsTag[];
  assigned_member: AtsPerson | null;
}

export interface AtsListResponse {
  job: { id: number; title: string };
  stages: AtsStage[];
  items: AtsCard[];
  pagination: { page: number; limit: number; total: number; total_pages: number };
  access: { applicants_per_job: number | null; total_applicants: number; is_capped: boolean };
}

export type AtsSort = "recent" | "oldest" | "relevance" | "name" | "experience";

export type AtsTier = "excellent" | "good" | "fair" | "weak";

export interface AtsFilters {
  q?: string;
  status?: string;
  tag_id?: number[];
  assignee?: string; // "me" | "none" | member id
  applied_from?: string;
  applied_to?: string;
  min_score?: number;
  min_experience?: number;
  max_experience?: number;
  tier?: AtsTier;
  sort?: AtsSort;
}

export interface AtsHistoryEntry {
  id: number;
  from_stage: string | null;
  to_stage: string | null;
  from_status: string | null;
  to_status: string;
  by: string;
  reason: string | null;
  at: string | null;
}

export interface AtsMessage {
  id: number;
  body: string;
  by: string;
  template_id: number | null;
  at: string | null;
}

export interface AtsProfile extends ScoreFields {
  id: number;
  job: { id: number; title: string };
  status: string;
  stage_id: number | null;
  stages: AtsStage[];
  applied_at: string | null;
  source: string | null;
  custom_message: string | null;
  applicant: {
    id: number;
    email: string;
    full_name: string;
    phone_code?: string | null;
    phone?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
  } | null;
  resume: { id: number; name: string; current_title?: string | null } | null;
  uploaded_resume: { id: number; resume_name: string } | null;
  tags: AtsTag[];
  assigned_member: AtsPerson | null;
  history: AtsHistoryEntry[];
  messages: AtsMessage[];
  other_applications: { id: number; status: string; applied_at: string | null; job: { id: number; title: string } }[];
}

export type TemplateKind = "general" | "shortlisted" | "rejection" | "invite" | "offer";

export interface AtsTemplate {
  id: number;
  name: string;
  kind: TemplateKind;
  body: string;
  updated_at: string | null;
}

export interface StageSpec {
  id?: number;
  name: string;
  maps_to_status: string;
  color?: string | null;
}

export type BulkAction = "move" | "add_tags" | "remove_tag" | "assign" | "message";

export interface CvDownloadTask {
  task_id: string;
  resume_count: number;
  skipped_count: number;
  skipped_applicants: string[];
}

export interface BulkResult {
  done: number;
  failed: number;
  results: { id: number; ok: boolean; error?: string }[];
}
