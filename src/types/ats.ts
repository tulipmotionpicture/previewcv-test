// ATS (hiring pipeline) types. Mirrors the backend's /api/v1/recruiters/ats responses.

/** What the candidate is emailed on entering one of the company's own stages. */
/** What a stage tells its candidates: "off" = only the usual email when the status they see
 * changes; "never" = nothing, even then. */
export type StageEmailMode = "off" | "never" | "standard" | "template";

export interface AtsStage {
  id: number;
  name: string;
  position: number;
  maps_to_status: string;
  color: string | null;
  count?: number;
  /** One of the nine standard stages: fixed name, status and order; only the colour changes. */
  standard?: boolean;
  email_mode?: StageEmailMode;
  email_template_id?: number | null;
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

export type ScreeningStatus = "passed" | "failed" | "pending";

export interface ScreeningQuestion {
  id: string;
  text: string;
  type: "yes_no" | "number" | "choice" | "text";
  options: string[];
  required: boolean;
  knockout: { answer?: "yes" | "no"; min?: number | null; max?: number | null; accepted?: string[] } | null;
}

export interface ScreeningAnswer {
  id: string;
  question: string;
  type: ScreeningQuestion["type"];
  answer: string | number | null;
  passed: boolean | null;
}

export interface AtsCard extends ScoreFields {
  id: number;
  status: string;
  rejection_reason?: RejectionReason | null;
  screening_status?: ScreeningStatus | null;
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
    notice_period?: string | null;
    current_salary_lpa?: number | null;
    expected_salary_lpa?: number | null;
    /** They applied after the company invited them. */
    invited?: boolean;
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
  // Candidate profile and CV.
  location?: string;
  skills?: string[];
  education?: string;
  notice_period?: string[];
  keyword?: string;
  current_salary_min?: number;
  current_salary_max?: number;
  expected_salary_min?: number;
  expected_salary_max?: number;
  /** Screening outcome (job pipeline only). */
  screening?: ScreeningStatus;
}

export const NOTICE_PERIODS = ["Immediately Available", "15 Days", "1 Month", "2 Months", "3 Months"] as const;

export interface SavedFilter {
  id: number;
  name: string;
  filters: AtsFilters & { tag_id?: number[] };
  is_shared: boolean;
  mine: boolean;
  can_edit: boolean;
  updated_at: string | null;
}

export interface InterviewSummary {
  today: number;
  upcoming: number;
  pending_feedback: number;
  completed_30d: number;
  cancelled_30d: number;
}

export interface JobInvitation {
  id: number;
  user_id: number;
  name: string | null;
  invited_by: string;
  message: string | null;
  at: string | null;
  application_id: number | null;
  /** "suggested": offered instead of an application to another job (older backends leave it out). */
  kind?: "invited" | "suggested";
  from_application_id?: number | null;
  declined_at?: string | null;
}

/** A job suggested to the candidate instead of this application. They decide: applying accepts it. */
export interface AtsJobSuggestion {
  id: number;
  job: { id: number; title: string };
  status: "pending" | "accepted" | "declined" | "closed";
  by: string;
  message: string | null;
  at: string | null;
  declined_at: string | null;
  application_id: number | null;
}

export interface InviteResult {
  invited: number[];
  skipped: { user_id: number; reason: "already_applied" | "already_invited" | "not_available" }[];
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
  /** A reply from the candidate. */
  from_candidate?: boolean;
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
  rejection_reason?: RejectionReason | null;
  screening?: { status: ScreeningStatus; answers: ScreeningAnswer[] } | null;
  applicant: {
    id: number;
    email: string;
    full_name: string;
    phone_code?: string | null;
    phone?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
    notice_period?: string | null;
    current_salary_lpa?: number | null;
    expected_salary_lpa?: number | null;
    invited?: boolean;
  } | null;
  resume: { id: number; name: string; current_title?: string | null } | null;
  uploaded_resume: { id: number; resume_name: string } | null;
  tags: AtsTag[];
  assigned_member: AtsPerson | null;
  history: AtsHistoryEntry[];
  messages: AtsMessage[];
  other_applications: { id: number; status: string; applied_at: string | null; job: { id: number; title: string } }[];
  /** Missing on older backends. */
  job_suggestions?: AtsJobSuggestion[];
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
  /** Ignored by the server for the company's own stages: it comes from where they sit. */
  maps_to_status?: string;
  color?: string | null;
  email_mode?: StageEmailMode;
  email_template_id?: number | null;
}

/** A gap an own stage can sit in: after one of these standard stages (Applied to Interviewed). */
export type StageGap = "applied" | "under_review" | "shortlisted" | "interview_scheduled" | "interviewed" | "offered" | "accepted";

export interface StageListStage {
  name: string;
  after: StageGap;
  color?: string | null;
  email_mode?: StageEmailMode;
  email_template_id?: number | null;
}

export type StandardEmails = Record<string, { email_mode: StageEmailMode; email_template_id?: number | null }>;

/** A company's saved set of own stages, reusable across jobs. */
export interface StageList {
  id: number;
  name: string;
  is_default: boolean;
  stages: (StageListStage & { position: number; maps_to_status: string })[];
  /** What candidates are told at the standard stages, by status. One that isn't listed is left as
   * each job has it. */
  standard_emails?: StandardEmails;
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

// ---------------------------------------------------------------------------
// Interviews
// ---------------------------------------------------------------------------

export type InterviewStatus = "scheduled" | "in_progress" | "completed" | "cancelled" | "no_show";
export type InterviewKind = "one_to_one" | "panel" | "ai_screening";

export type AiStatus = "preparing" | "ready" | "in_progress" | "scoring" | "done" | "failed" | "expired" | "incomplete";

export interface AiSessionSummary {
  status: AiStatus;
  deadline_at: string | null;
  language: string;
  overall_score: number | null;
  started_at: string | null;
  ended_at: string | null;
}

export interface AiReport extends AiSessionSummary {
  error: string | null;
  questions: string[];
  focus: string | null;
  end_reason: string | null;
  report: {
    individual_scores: { technical_competence: number; communication_clarity: number; role_alignment: number };
    evidence: { type: "strength" | "red_flag"; detail: string }[];
    questions: { question: string; covered: boolean; note: string }[];
    overall_score: number;
    summary: string;
    integrity_concerns: string[];
    integrity_signals: Record<string, { count: number; total_ms: number }>;
  } | null;
  transcript: { role: "ai" | "candidate"; text: string; at: string | null }[];
  integrity_events: { kind: string; at: string; duration_ms: number | null }[];
  models: Record<string, string> | null;
}

export interface LiveTranscript {
  status: "none" | "pending" | "processing" | "done" | "failed";
  visible: boolean;
  reason?: string;
  error?: string;
  segments?: { speaker: string; start: string; text: string; seconds: number }[];
  summary?: {
    overview: string;
    topics: { topic: string; notes: string }[];
    strengths: string[];
    concerns: string[];
    follow_ups: string[];
    candidate_questions: string[];
    language: string;
    /** Newer notes: every language spoken, in English (e.g. ["English", "Hindi"]). */
    languages?: string[];
  };
}

export interface AiAvailability {
  screening: boolean;
  live_summaries: boolean;
  max_minutes: number;
  default_deadline_days: number;
}
export type Recommendation = "strong_yes" | "yes" | "no" | "strong_no";

export interface Interview {
  id: number;
  /** Unguessable link key: the room is /recruiter/interviews/<key>. */
  key?: string;
  application_id: number;
  job_id: number;
  job_title: string | null;
  kind: InterviewKind;
  mode: "video" | "audio";
  round_name: string;
  scheduled_at: string;
  duration_minutes: number;
  timezone: string | null;
  status: InterviewStatus;
  region: string;
  recording_enabled: boolean;
  /** AI notes after a live interview (older backends: absent, meaning on). */
  ai_notes?: boolean;
  candidate_instructions: string | null;
  scorecard_template_id: number | null;
  question_kit: { id: number | null; name: string } | null;
  /** The candidate asked for another time (cleared once it's moved). */
  reschedule_request: { reason: string; times: string[]; at: string } | null;
  /** Times offered to the candidate (self-scheduling); null once one is picked. */
  proposed_slots?: string[] | null;
  /** AI screening only. */
  ai?: AiSessionSummary | null;
  created_by: string;
  started_at: string | null;
  ended_at: string | null;
  cancel_reason: string | null;
  candidate: { name: string | null; email?: string | null; /** Theirs, when known. */ time_zone?: string | null; identity: string | null; admitted: boolean; recording_consent: boolean; joined_at: string | null };
  /** The application's current pipeline stage (lists and the room). */
  stage?: string | null;
  /** Scorecards: counts, plus the ones you may see (others' show once yours is in). Null for AI screenings. */
  feedback?: InterviewFeedbackSummary | null;
  interviewers: {
    key: string;
    name: string;
    role: "interviewer" | "observer";
    joined_at: string | null;
    /** Accepted or declined; null: not answered yet (older backends: absent). */
    response?: InterviewResponse | null;
    responded_at?: string | null;
    response_note?: string | null;
  }[];
  my_role: "interviewer" | "observer" | null;
  my_key?: string | null;
  plan_round_id?: number | null;
  /** Whether you may move, edit, cancel or close it (lists and the room; older backends: absent). */
  can_change?: boolean | null;
  /** Who scheduled it: "owner" or "m:<id>" (older backends: absent). */
  organiser_key?: string;
  my_response?: InterviewResponse | null;
  recordings: { id: number; status: string; started_at: string | null; ended_at: string | null; duration_seconds: number | null; started_by: string }[];
}

export type InterviewResponse = "accepted" | "declined";

export interface InterviewFeedbackSummary {
  submitted: number;
  interviewers: number;
  mine_submitted: boolean;
  /** Submitted scorecards you can't see yet. */
  hidden: number;
  items: { name: string; recommendation: string | null; average: number | null }[];
}

export interface ScheduleInput {
  /** Schedule even if an interviewer or the candidate is already booked then. */
  allow_conflict?: boolean;
  kind: InterviewKind;
  mode: "video" | "audio";
  round_name: string;
  /** Either a time, or `slots` for the candidate to pick from. */
  scheduled_at?: string; // ISO with offset
  slots?: string[];
  duration_minutes: number;
  timezone: string;
  interviewers: string[]; // "owner" | "m:<id>"
  observers?: string[];
  /** Ignored: every interview is recorded. */
  recording_enabled?: boolean;
  /** AI notes (transcript and summary) after a live interview. Default on. */
  ai_notes?: boolean;
  candidate_instructions?: string;
  scorecard_template_id?: number | null;
  question_kit_id?: number | null;
  /** The round of the job's interview plan this is. */
  plan_round_id?: number | null;
}

export interface TeamPlace {
  key: string; // "owner" | "m:<id>"
  name: string;
  active: boolean;
}

/** A job's hiring team: the hiring manager decides (none: the owner); recruiters own new applicants. */
export interface HiringTeam {
  job_id: number;
  hiring_manager: TeamPlace | null;
  recruiters: TeamPlace[];
  interviewers: TeamPlace[];
  /** Open applicants with no owner (older backends: absent). */
  unowned_applicants?: number;
  /** After saving with share_existing: how many were shared, per recruiter. */
  shared?: { shared: number; by: Record<string, number> };
}

/** Who becomes a candidate's owner on arriving at a stage. */
export type StageOwnerMode = "keep" | "hiring_manager" | "people";

export interface StageOwner {
  stage_id: number;
  name: string;
  color: string | null;
  status: string;
  standard: boolean;
  /** False at Applied, Rejected and Withdrawn. */
  can_set: boolean;
  mode: StageOwnerMode;
  people: { key: string; member_id: number; name: string; ready: boolean; problem: string | null }[];
  /** Who gets the next candidate. */
  next: { member_id: number; name: string } | null;
  warning: string | null;
}

export interface PlanRound {
  id?: number;
  position?: number;
  name: string;
  kind: InterviewKind;
  mode: "video" | "audio";
  duration_minutes: number;
  interviewers: { key: string; name: string | null }[];
  question_kit: { id: number; name: string } | null;
  scorecard: { id: number; name: string } | null;
  instructions: string | null;
}

export interface PlanRoundInput {
  id?: number;
  name: string;
  kind: InterviewKind;
  mode: "video" | "audio";
  duration_minutes: number;
  interviewers: string[];
  question_kit_id?: number | null;
  scorecard_template_id?: number | null;
  instructions?: string | null;
}

export interface PlanProgress {
  round_id: number;
  name: string;
  status: "not_scheduled" | "scheduled" | "in_progress" | "completed" | "cancelled" | "no_show";
  interview_key: string | null;
  scheduled_at: string | null;
}

export interface KitQuestion {
  id?: number;
  question: string;
  guidance?: string | null;
  /** Scorecard criterion key this question informs, e.g. "skills". */
  criterion?: string | null;
  minutes?: number | null;
}

export interface QuestionKit {
  id: number;
  name: string;
  description: string | null;
  created_by: string;
  updated_at: string | null;
  minutes: number | null;
  questions: KitQuestion[];
}

/** The interview question kit a job's interviews start with. */
export interface JobQuestionKit {
  job_id: number;
  default_question_kit_id: number | null;
  default_question_kit: { id: number; name: string } | null;
}

export interface InterviewQuestion {
  id: number;
  position: number;
  question: string;
  guidance: string | null;
  criterion: string | null;
  minutes: number | null;
  assigned_to: string | null;
  asked: boolean;
  asked_at: string | null;
  asked_by: string | null;
  note: string | null;
  rating: number | null;
  added_during_interview: boolean;
}

export interface InterviewQuestions {
  kit: { id: number | null; name: string } | null;
  questions: InterviewQuestion[];
  progress: { asked: number; total: number };
}

export interface JoinInfo {
  url: string;
  token: string;
  room: string;
  identity: string;
  role: string;
  admitted: boolean;
}

export interface RoomPerson {
  identity: string;
  name: string;
  role: "candidate" | "interviewer" | "observer";
  in_room: boolean;
  waiting: boolean;
  admitted: boolean;
  recording_consent: boolean;
}

export interface Criterion {
  key: string;
  label: string;
}

export interface Scorecard {
  id: number;
  name: string;
  criteria: Criterion[];
}

export interface Feedback {
  author_key: string;
  author_name: string;
  criteria: Criterion[];
  scores: Record<string, number>;
  recommendation: Recommendation | null;
  notes: string | null;
  submitted_at: string | null;
  updated_at: string | null;
}

export interface FeedbackView {
  criteria: Criterion[];
  mine: Feedback | null;
  others: Feedback[];
  hidden_count: number;
  submitted_count: number;
  interviewer_count: number;
  can_submit: boolean;
}

export interface RejectionReason {
  key: string;
  label: string;
}

export interface EmailSettings {
  interviews: boolean;
  scorecards: boolean;
  applications: boolean;
}

/** One person who applied to the company, with all their (visible) applications. */
export interface CandidateRow {
  user_id: number;
  name: string | null;
  email: string | null;
  city: string | null;
  country: string | null;
  current_title: string | null;
  notice_period?: string | null;
  current_salary_lpa?: number | null;
  expected_salary_lpa?: number | null;
  invited?: boolean;
  last_applied_at: string | null;
  tags: string[];
  applications: {
    id: number;
    job: { id: number; title: string | null };
    status: string;
    stage: string | null;
    applied_at: string | null;
    rejection_reason: RejectionReason | null;
  }[];
}


// --- Hiring home, reports and calendar sync ---------------------------------------------------

export interface HomeInterview {
  id: number;
  key: string;
  kind: string;
  round: string | null;
  status: string;
  scheduled_at: string | null;
  duration_minutes?: number;
  mine?: boolean;
  application_id?: number;
  candidate?: string;
  job_id?: number;
  job_title?: string;
}

export interface HomeOffer {
  id: number;
  status: string;
  application_id: number;
  sent_at: string | null;
  expires_at: string | null;
  viewed: boolean;
  candidate?: string;
  job_id?: number;
  job_title?: string;
}

export interface HomeOfferToSend {
  application_id: number;
  /** A draft waiting to be sent, if one was started. */
  draft_offer_id: number | null;
  at_offer_since: string | null;
  candidate?: string;
  job_id?: number;
  job_title?: string;
}

export interface FunnelStep {
  key: "applied" | "screening" | "interview" | "offer" | "hired";
  label: string;
  count: number;
  conversion?: number | null;
}

export interface HiringHome {
  interviews_today: HomeInterview[];
  scorecards_owed: HomeInterview[];
  new_applicants: { days: number; total: number; jobs: { job_id: number; title: string; count: number }[] } | null;
  offers_out: { total: number; items: HomeOffer[] } | null;
  /** At the Offer stage with no letter sent yet (older backends: absent). */
  offers_to_send?: { total: number; items: HomeOfferToSend[] } | null;
  jobs: { job_id: number; title: string; total: number; stages: FunnelStep[]; closed: number }[] | null;
  requests_awaiting_me: { id: number; number: string; title: string; openings: number; salary: string }[] | null;
  /** Older backends: absent. */
  my_reminders?: ReminderItem[];
  /** Totals behind the capped lists above (older backends: absent). */
  interviews_today_total?: number;
  scorecards_owed_total?: number;
  requests_awaiting_me_total?: number;
  my_reminders_total?: number;
  open_jobs_total?: number;
  /** What I'm responsible for, soonest due first (older backends: absent). */
  my_tasks?: HomeTask[];
  my_tasks_total?: number;
  my_tasks_overdue?: number;
  /** People with something overdue; only for people who run hiring (else null). */
  team_overdue?: TeamOverdue[] | null;
}

export type HomeTaskKind = "confirm" | "scorecard" | "decision" | "assigned";

export interface HomeTask {
  kind: HomeTaskKind;
  who: string;
  due_at: string | null;
  overdue: boolean;
  application_id: number;
  job_id: number;
  job_title: string;
  candidate?: string | null;
  interview_id?: number;
  interview_key?: string;
  round?: string;
  scheduled_at?: string | null;
}

export interface TeamOverdue {
  key: string;
  name: string;
  confirm: number;
  scorecard: number;
  decision: number;
  assigned: number;
  total: number;
}

export interface Stat {
  count: number;
  average: number | null;
  median: number | null;
}

export interface HiringReports {
  period: { from: string; to: string };
  jobs: number;
  applications: number;
  hires: number;
  time_to_hire: Stat;
  time_to_hire_by_job: ({ job_id: number; title: string } & Stat)[];
  stage_times: ({ stage: string } & Stat)[];
  sources: { source: string; label: string; applications: number; hires: number; hire_rate: number | null }[];
  funnel: FunnelStep[];
  interviewers: {
    key: string;
    name: string;
    interviews: number;
    completed: number;
    cancelled: number;
    scorecards: number;
    owed: number;
    avg_hours_to_scorecard: number | null;
  }[];
  departments: {
    department_id: number | null;
    name: string;
    open_jobs: number;
    applications: number;
    hires: number;
    open_requests: number;
    openings: number;
    filled: number;
    time_to_fill: Stat;
  }[];
  time_to_fill: Stat;
}

export interface CalendarSyncInfo {
  providers: { key: "google" | "microsoft"; label: string }[];
  connection: {
    provider: "google" | "microsoft";
    label: string;
    account_email: string | null;
    status: "active" | "error";
    last_error: string | null;
    last_synced_at: string | null;
  } | null;
}

export interface ReminderItem {
  id: number;
  note: string;
  remind_at: string;
  sent?: boolean;
  done?: boolean;
  due?: boolean;
  target_type?: "application" | "job" | "requisition" | null;
  target_id?: number | null;
  about: string | null;
  link: string | null;
  job_id?: number | null;
  application_id?: number | null;
  requisition_id?: number | null;
}

export type ReminderRuleKey =
  | "approvals" | "unreviewed" | "scorecards" | "pick_time" | "ai_screening" | "screening_questions" | "replies"
  | "confirm" | "decision" | "assigned";
export type ReminderRules = Record<ReminderRuleKey, { on: boolean; days?: number; hours?: number; escalate_hours?: number }>;
export interface ReminderSettings {
  rules: ReminderRules;
  defaults: ReminderRules;
  can_edit: boolean;
  updated_by_name: string | null;
  updated_at: string | null;
}
