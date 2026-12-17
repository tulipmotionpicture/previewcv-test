import { api } from "@/lib/api";

export interface ThreadMessage {
  id: number;
  body: string;
  from: "you" | "company";
  sender: string;
  at: string | null;
}

export interface Thread {
  messages: ThreadMessage[];
  can_reply: boolean;
  reply_blocked_reason: string | null;
}

const C = "/api/v1/candidate";
const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

/** The candidate's side of the hiring system. Every call 404s while the ATS is switched off. */
export const candidateAtsApi = {
  thread: (applicationId: number) => api.request<Thread>(`${C}/applications/${applicationId}/messages`, {}, true),
  reply: (applicationId: number, body: string) =>
    api.request<ThreadMessage>(`${C}/applications/${applicationId}/messages`, json("POST", { body }), true),
  withdraw: (applicationId: number, reason?: string) =>
    api.request<{ id: number; status: string; cancelled_interviews: number }>(
      `${C}/applications/${applicationId}/withdraw`,
      json("POST", { reason }),
      true,
    ),
  /** Jobs a company suggested instead of one the candidate applied for, still waiting for an answer. */
  jobSuggestions: async (): Promise<JobSuggestion[]> => {
    try {
      return (await api.request<{ suggestions: JobSuggestion[] }>(`${C}/job-suggestions`, {}, true)).suggestions;
    } catch {
      return []; // signed out, ATS off, or an older backend
    }
  },
  declineSuggestion: (id: number) =>
    api.request<{ id: number; status: "declined" }>(`${C}/job-suggestions/${id}/decline`, json("POST"), true),
};

export interface JobSuggestion {
  id: number;
  job: { id: number; slug: string | null; title: string };
  company: string;
  from_application: {
    id: number;
    job_title: string;
    status: string;
    resume_id?: number | null;
    uploaded_resume_id?: number | null;
  };
  message: string | null;
  at: string | null;
}

export interface ScreeningQuestionView {
  id: string;
  text: string;
  type: "yes_no" | "number" | "choice" | "text";
  options: string[];
  required: boolean;
}

export interface MyScreening {
  status: "to_answer" | "answered" | null;
  questions: ScreeningQuestionView[];
  answers: { question: string; answer: string | number | null }[];
}

export const screeningApi = {
  /** The apply form's questions; empty when the job has none or the ATS is off. */
  forJob: async (jobId: number): Promise<ScreeningQuestionView[]> => {
    try {
      return (await api.request<{ questions: ScreeningQuestionView[] }>(`${C}/jobs/${jobId}/screening-questions`, {}, true)).questions;
    } catch {
      return [];
    }
  },
  mine: (applicationId: number) => api.request<MyScreening>(`${C}/applications/${applicationId}/screening`, {}, true),
  answer: (applicationId: number, answers: Record<string, string>) =>
    api.request<MyScreening>(`${C}/applications/${applicationId}/screening`, json("POST", { answers }), true),
};

/** The first required question left blank, if any. */
export const unanswered = (qs: ScreeningQuestionView[], answers: Record<string, string>) =>
  qs.find((q) => q.required && !(answers[q.id] ?? "").trim()) ?? null;
