import { api } from "@/lib/api";
import type {
  AtsCard,
  AtsFilters,
  AtsListResponse,
  AtsMessage,
  AtsProfile,
  AtsStage,
  AtsTag,
  AtsTemplate,
  CandidateRow,
  EmailSettings,
  RejectionReason,
  BulkAction,
  BulkResult,
  CvDownloadTask,
  FeedbackView,
  Feedback,
  Interview,
  InterviewQuestion,
  InterviewQuestions,
  InterviewSummary,
  KitQuestion,
  JobQuestionKit,
  QuestionKit,
  InviteResult,
  JobInvitation,
  JoinInfo,
  Recommendation,
  RoomPerson,
  SavedFilter,
  ScheduleInput,
  Scorecard,
  StageSpec,
  StageList,
  StageListStage,
  StandardEmails,
  StageOwner,
  StageOwnerMode,
  HiringTeam,
  PlanRound,
  PlanRoundInput,
  PlanProgress,
  TemplateKind, ScreeningQuestion, ScreeningStatus, AiAvailability, AiReport, AiSessionSummary, LiveTranscript,
  HiringHome, HiringReports, CalendarSyncInfo, ReminderItem, ReminderRules, ReminderSettings } from "@/types/ats";

const ATS = "/api/v1/recruiters/ats";

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

const get = <T,>(path: string) => api.request<T>(`${ATS}${path}`, {}, true, true);
const send = <T,>(method: string, path: string, body?: unknown) =>
  api.request<T>(`${ATS}${path}`, json(method, body), true, true);

function query(params: Record<string, unknown>): string {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === "") return;
    if (Array.isArray(v)) v.forEach((x) => q.append(k, String(x)));
    else q.append(k, String(v));
  });
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** Hiring pipeline (ATS) API. Every call 404s while the backend has ATS switched off. */
export const atsApi = {
  /** True when the backend has the ATS switched on for this account. */
  isEnabled: async (): Promise<boolean> => {
    try {
      await get<{ tags: AtsTag[] }>("/tags");
      return true;
    } catch {
      return false;
    }
  },

  applications: (
    jobId: number,
    opts: AtsFilters & { stage_id?: number; page?: number; limit?: number; include_insights?: boolean } = {},
  ) =>
    get<AtsListResponse>(`/jobs/${jobId}/applications${query({ ...opts })}`),

  screeningQuestions: (jobId: number) =>
    get<{ questions: ScreeningQuestion[]; counts: Record<ScreeningStatus, number> }>(`/jobs/${jobId}/screening-questions`),
  saveScreeningQuestions: (jobId: number, questions: unknown[]) =>
    send<{ questions: ScreeningQuestion[]; counts: Record<ScreeningStatus, number> }>(
      "PUT",
      `/jobs/${jobId}/screening-questions`,
      { questions },
    ),

  stages: async (jobId: number) => (await get<{ stages: AtsStage[] }>(`/jobs/${jobId}/stages`)).stages,

  saveStages: async (jobId: number, stages: StageSpec[]) =>
    (await send<{ stages: AtsStage[] }>("PUT", `/jobs/${jobId}/stages`, { stages })).stages,

  /** Use a stage list's own stages for a job. ``kept``: own stages left because they hold candidates. */
  applyStageList: (jobId: number, pipeline_id: number) =>
    send<{ stages: AtsStage[]; kept: string[] }>("POST", `/jobs/${jobId}/stages/apply`, { pipeline_id }),

  stageLists: async () => (await get<{ pipelines: StageList[] }>("/pipelines")).pipelines,

  /** Create or change a stage list; ``from_job_id`` takes the stages from that job instead. */
  saveStageList: (
    input: { name: string; is_default: boolean; stages?: StageListStage[]; standard_emails?: StandardEmails; from_job_id?: number },
    id?: number,
  ) => (id ? send<StageList>("PUT", `/pipelines/${id}`, input) : send<StageList>("POST", "/pipelines", input)),

  deleteStageList: (id: number) => send<{ success: boolean }>("DELETE", `/pipelines/${id}`),

  profile: (applicationId: number) => get<AtsProfile>(`/applications/${applicationId}`),

  move: (
    applicationId: number,
    stage_id: number,
    opts: { reason?: string; message?: string; rejection_reason?: string; notify_candidate?: boolean; owner?: string } = {},
  ) =>
    send<{ id: number; stage_id: number; status: string; changed: boolean; new_owner?: { member_id: number; name: string | null } | null }>(
      "POST", `/applications/${applicationId}/move`, { stage_id, ...opts },
    ),

  assign: async (applicationId: number, member_id: number | null) =>
    (await send<{ assigned_member: AtsCard["assigned_member"] }>(
      "PUT", `/applications/${applicationId}/assignee`, { member_id },
    )).assigned_member,

  tags: async () => (await get<{ tags: AtsTag[] }>("/tags")).tags,

  addTags: async (applicationId: number, input: { tag_ids?: number[]; names?: string[] }) =>
    (await send<{ tags: AtsTag[] }>("POST", `/applications/${applicationId}/tags`, input)).tags,

  removeTag: async (applicationId: number, tagId: number) =>
    (await send<{ tags: AtsTag[] }>("DELETE", `/applications/${applicationId}/tags/${tagId}`)).tags,

  messages: async (applicationId: number) =>
    (await get<{ messages: AtsMessage[] }>(`/applications/${applicationId}/messages`)).messages,

  sendMessage: (applicationId: number, input: { body?: string; template_id?: number }) =>
    send<AtsMessage>("POST", `/applications/${applicationId}/messages`, input),

  templates: async () => (await get<{ templates: AtsTemplate[] }>("/message-templates")).templates,

  saveTemplate: (input: { name: string; kind: TemplateKind; body: string }, id?: number) =>
    id
      ? send<AtsTemplate>("PUT", `/message-templates/${id}`, input)
      : send<AtsTemplate>("POST", "/message-templates", input),

  deleteTemplate: (id: number) => send<{ success: boolean }>("DELETE", `/message-templates/${id}`),

  /** Queue a ZIP of CVs (selected applicants, or all you can see). Poll api.getTaskStatus(task_id). */
  downloadCvs: (jobId: number, application_ids?: number[]) =>
    send<CvDownloadTask>("POST", `/jobs/${jobId}/resumes/download`, { application_ids }),

  // --- Interviews -------------------------------------------------------------

  scheduleInterview: (applicationId: number, input: ScheduleInput) =>
    send<Interview>("POST", `/applications/${applicationId}/interviews`, input),

  interviews: async (opts: { from?: string; to?: string; mine?: boolean; status?: string; application_id?: number; limit?: number } = {}) =>
    (await get<{ interviews: Interview[] }>(`/interviews${query(opts)}`)).interviews,

  interview: (id: number) => get<Interview>(`/interviews/${id}`),

  /** The interview a link points to: links carry an unguessable key, not the id. */
  interviewByKey: (key: string) => get<Interview>(`/interviews/by-key/${encodeURIComponent(key)}`),

  updateInterview: (id: number, input: Partial<ScheduleInput>) => send<Interview>("PATCH", `/interviews/${id}`, input),

  hiringTeam: (jobId: number) => get<HiringTeam>(`/jobs/${jobId}/hiring-team`),
  saveHiringTeam: (
    jobId: number,
    input: { hiring_manager: string | null; recruiters: string[]; interviewers: string[]; share_existing?: boolean },
  ) =>
    send<HiringTeam>("PUT", `/jobs/${jobId}/hiring-team`, input),
  stageOwners: (jobId: number) => get<{ job_id: number; stages: StageOwner[] }>(`/jobs/${jobId}/stage-owners`),
  saveStageOwners: (jobId: number, stages: { stage_id: number; mode: StageOwnerMode; people: string[] }[]) =>
    send<{ job_id: number; stages: StageOwner[] }>("PUT", `/jobs/${jobId}/stage-owners`, { stages }),
  interviewPlan: async (jobId: number) => (await get<{ rounds: PlanRound[] }>(`/jobs/${jobId}/interview-plan`)).rounds,
  saveInterviewPlan: async (jobId: number, rounds: PlanRoundInput[]) =>
    (await send<{ rounds: PlanRound[] }>("PUT", `/jobs/${jobId}/interview-plan`, { rounds })).rounds,
  /** The job's plan and where this candidate is in it. */
  planProgress: (applicationId: number) =>
    get<{ job_id: number; rounds: PlanProgress[]; plan: PlanRound[] }>(`/applications/${applicationId}/interview-plan`),

  /** The candidate's and the team's time zones, where known (404 on older backends). */
  timeZones: (applicationId: number) =>
    get<{ candidate: string | null; team: Record<string, string> }>(`/applications/${applicationId}/time-zones`),

  /** Accept or decline an interview you're on; the person who scheduled it is told. */
  respondToInterview: (id: number, response: "accepted" | "declined", note?: string) =>
    send<Interview>("POST", `/interviews/${id}/response`, { response, note: note || undefined }),

  cancelInterview: (id: number, reason?: string) => send<Interview>("POST", `/interviews/${id}/cancel`, { reason }),

  completeInterview: (id: number) => send<Interview>("POST", `/interviews/${id}/complete`),

  joinInterview: (id: number) => send<JoinInfo>("POST", `/interviews/${id}/join`),

  roomPeople: async (id: number) => (await get<{ participants: RoomPerson[] }>(`/interviews/${id}/participants`)).participants,

  admit: (id: number, identity: string) => send<{ admitted: boolean }>("POST", `/interviews/${id}/admit`, { identity }),

  removeFromRoom: (id: number, identity: string) => send<{ removed: boolean }>("POST", `/interviews/${id}/remove`, { identity }),

  startRecording: (id: number) => send<{ id: number; status: string }>("POST", `/interviews/${id}/recording/start`),

  recordingUrl: async (id: number, recordingId: number) =>
    (await get<{ url: string }>(`/interviews/${id}/recordings/${recordingId}/url`)).url,

  feedback: (id: number) => get<FeedbackView>(`/interviews/${id}/feedback`),

  saveFeedback: (id: number, input: { scores: Record<string, number>; recommendation: Recommendation | null; notes: string; submit: boolean }) =>
    send<Feedback>("PUT", `/interviews/${id}/feedback`, input),

  rejectionReasons: async () => (await get<{ reasons: RejectionReason[] }>("/rejection-reasons")).reasons,

  candidates: (opts: AtsFilters & { status?: string; job_id?: number; tag_id?: number; page?: number; limit?: number } = {}) =>
    get<{ items: CandidateRow[]; pagination: { page: number; limit: number; total: number; total_pages: number } }>(
      `/candidates${query(opts as Record<string, unknown>)}`,
    ),

  emailSettings: () => get<EmailSettings>("/email-settings"),
  retention: () => get<{ months: number | null; options: number[]; due_now: number }>("/retention"),
  saveRetention: (months: number | null) =>
    send<{ months: number | null; options: number[]; due_now: number }>("PUT", "/retention", { months }),
  aiAvailability: () => get<AiAvailability>("/ai-availability"),
  sendAiScreening: (applicationId: number, input: { deadline_days?: number; minutes?: number; language?: string; focus?: string }) =>
    send<Interview>("POST", `/applications/${applicationId}/ai-screening`, input),
  aiReport: (interviewId: number) => get<AiReport>(`/interviews/${interviewId}/ai-report`),
  aiRetry: (interviewId: number) => send<AiSessionSummary>("POST", `/interviews/${interviewId}/ai-retry`),
  liveTranscript: (interviewId: number) => get<LiveTranscript>(`/interviews/${interviewId}/transcript`),
  retryTranscript: (interviewId: number) => send<{ status: string }>("POST", `/interviews/${interviewId}/transcript/retry`),
  /** The hiring home page: what needs attention today. */
  home: (tz?: string) => get<HiringHome>(`/home${query({ tz })}`),

  /** Hiring reports for a period (last `days`, or from..to dates). */
  reports: (p: { days?: number; from?: string; to?: string; job_id?: number; department_id?: number }) =>
    get<HiringReports>(`/reports${query(p)}`),

  /** My own reminders, and the company's automatic nudge settings. */
  reminders: (p: { view?: "open" | "done" | "all"; target_type?: string; target_id?: number } = {}) =>
    get<{ reminders: ReminderItem[] }>(`/reminders${query(p)}`).then((r) => r.reminders),
  remindersPage: (p: { view?: "open" | "done" | "all"; offset?: number; limit?: number }) =>
    get<{ reminders: ReminderItem[]; total: number }>(`/reminders${query(p)}`),
  addReminder: (input: { note: string; remind_at: string; target_type?: string; target_id?: number }) =>
    send<ReminderItem>("POST", "/reminders", input),
  updateReminder: (id: number, input: { note?: string; remind_at?: string }) => send<ReminderItem>("PUT", `/reminders/${id}`, input),
  snoozeReminder: (id: number, hours: number) => send<ReminderItem>("POST", `/reminders/${id}/snooze`, { hours }),
  doneReminder: (id: number) => send<ReminderItem>("POST", `/reminders/${id}/done`),
  deleteReminder: (id: number) => send<{ deleted: boolean }>("DELETE", `/reminders/${id}`),
  reminderSettings: () => get<ReminderSettings>("/reminder-settings"),
  saveReminderSettings: (rules: ReminderRules) => send<ReminderSettings>("PUT", "/reminder-settings", { rules }),

  /** Two-way Google / Outlook sync. `providers` is empty until the server has the keys. */
  calendarSync: () => get<CalendarSyncInfo>("/calendar-sync"),
  connectCalendar: (provider: "google" | "microsoft", returnTo: string) =>
    send<{ url: string }>("POST", `/calendar-sync/${provider}/connect`, { return_to: returnTo }),
  disconnectCalendar: () => send<{ connection: null }>("DELETE", "/calendar-sync"),
  syncCalendarNow: () => send<Pick<CalendarSyncInfo, "connection">>("POST", "/calendar-sync/sync"),

  calendarFeed: () => get<{ url: string; webcal: string; last_used_at: string | null; token?: string }>("/calendar-feed"),
  resetCalendarFeed: () =>
    send<{ url: string; webcal: string; last_used_at: string | null; token?: string }>("POST", "/calendar-feed/reset"),

  saveEmailSettings: (input: EmailSettings) => send<EmailSettings>("PUT", "/email-settings", input),

  /** With a job or application, the answer also names the job's default kit. */
  questionKits: (scope?: { jobId?: number; applicationId?: number }) =>
    get<{ kits: QuestionKit[]; criteria: { key: string; label: string }[]; default_question_kit_id?: number | null }>(
      `/question-kits${query({ job_id: scope?.jobId, application_id: scope?.applicationId })}`,
    ),

  jobQuestionKit: (jobId: number) => get<JobQuestionKit>(`/jobs/${jobId}/question-kit`),
  saveJobQuestionKit: (jobId: number, kitId: number | null) =>
    send<JobQuestionKit>("PUT", `/jobs/${jobId}/question-kit`, { question_kit_id: kitId }),

  saveKit: (input: { name: string; description?: string; questions: KitQuestion[] }, id?: number) =>
    id ? send<QuestionKit>("PUT", `/question-kits/${id}`, input) : send<QuestionKit>("POST", "/question-kits", input),

  archiveKit: (id: number) => send<{ success: boolean }>("DELETE", `/question-kits/${id}`),

  questions: (interviewId: number) => get<InterviewQuestions>(`/interviews/${interviewId}/questions`),

  addQuestion: (interviewId: number, input: { question: string; guidance?: string; criterion?: string }) =>
    send<InterviewQuestions>("POST", `/interviews/${interviewId}/questions`, input),

  updateQuestion: (
    interviewId: number,
    questionId: number,
    patch: { asked?: boolean; note?: string; rating?: number; assigned_to?: string },
  ) => send<InterviewQuestion>("PATCH", `/interviews/${interviewId}/questions/${questionId}`, patch),

  deleteQuestion: (interviewId: number, questionId: number) =>
    send<{ success: boolean }>("DELETE", `/interviews/${interviewId}/questions/${questionId}`),

  interviewSummary: (tz?: string) => get<InterviewSummary>(`/interviews/summary${query({ tz })}`),

  savedFilters: async () => (await get<{ filters: SavedFilter[] }>("/saved-filters")).filters,

  saveFilter: (input: { name: string; filters: SavedFilter["filters"]; is_shared: boolean }, id?: number) =>
    id ? send<SavedFilter>("PUT", `/saved-filters/${id}`, input) : send<SavedFilter>("POST", "/saved-filters", input),

  deleteFilter: (id: number) => send<{ success: boolean }>("DELETE", `/saved-filters/${id}`),

  moveToJob: (applicationId: number, input: { job_id: number; close_original: boolean; message?: string }) =>
    send<{ application_id: number; job: { id: number; title: string }; original_closed: boolean }>(
      "POST",
      `/applications/${applicationId}/move-to-job`,
      input,
    ),

  suggestJob: (applicationId: number, input: { job_id: number; message?: string }) =>
    send<{ id: number; job: { id: number; title: string }; status: "pending" }>(
      "POST",
      `/applications/${applicationId}/suggest-job`,
      input,
    ),

  invite: (jobId: number, input: { user_ids?: number[]; resume_ids?: number[]; message?: string }) =>
    send<InviteResult>("POST", `/jobs/${jobId}/invitations`, input),

  invitations: async (jobId: number) =>
    (await get<{ invitations: JobInvitation[] }>(`/jobs/${jobId}/invitations`)).invitations,

  scorecards: async () => (await get<{ scorecards: Scorecard[] }>("/scorecards")).scorecards,

  bulk: (input: {
    application_ids: number[];
    action: BulkAction;
    stage_id?: number;
    stage_name?: string;
    reason?: string;
    rejection_reason?: string;
    tag_ids?: number[];
    tag_names?: string[];
    member_id?: number | null;
    body?: string;
    template_id?: number;
    /** move: false sends the candidates nothing. */
    notify_candidate?: boolean;
    /** move: who owns them from here, "m:<id>" or "keep". Left out, the stage's setting decides. */
    owner?: string;
  }) => send<BulkResult>("POST", "/applications/bulk", input),
};
