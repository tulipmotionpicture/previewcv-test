import {
  AuthResponse,
  Job,
  Application,
  User,
  Recruiter,
  PaginatedResponse,
  RecruiterProfileResponse,
  PdfResume,
  Resume,
  TopHiringPartnersResponse,
  JobApplicationsResponse,
  ApplicationDetailResponse,
  MyJobPostingResponse,
  MyApplicationsResponse,
  ApplicationStatsResponse,
  KycDocument,
  KycStatus,
  KycRequirementsResponse,
  RecruiterPricingResponse,
  JobPlan,
  CvPlan,
  JobSubscription,
  CvSubscription,
  SubscriptionDashboard,
  PlanSummary,
  SubscriptionHistoryResponse,
  CreditsBalance,
  CreateJobSubscriptionRequest,
  CreateCvSubscriptionRequest,
  CancelSubscriptionRequest,
  CancelSubscriptionResponse,
  RecruiterDashboardAnalytics,
  SearchResultCountTrendResponse,
  SearchHistoryResponse,
  GeoLocationResponse,
  CheckoutContextRequest,
  CheckoutContextResponse,
  PaddlePortalLinkResponse,
  PaddleSubscriptionCancelRequest,
  PaddleSubscriptionUpdateRequest,
  PaddleMutationAck,
  JobContentGenerateResponse,
  NotificationAccount,
  NotificationListResponse,
} from "@/types/api";
import { signInWithApple } from "./appleSignIn";
import {
  ReviewedResumeMetadata,
  BlogPostsResponse,
  BlogPostDetailResponse,
  BlogCategoriesResponse,
  BlogCategory,
  BlogSearchResponse,
} from "@/types";
import type {
  SEOJobsResponse,
  SEOPatternsResponse,
  CountryCardsResponse,
  CityCardsResponse,
  IndustryCardsResponse,
  JobTypeCardsResponse,
  ExperienceCardsResponse,
  RemoteCardsResponse,
  CardsSummaryResponse,
  RelevantJobsResponse,
} from "@/types/jobs";

import { zoneHeader } from "./timeZones";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "https://letsmakecv.tulip-software.com";
const BLOG_BASE_URL =
  process.env.NEXT_PUBLIC_BLOG_API_URL || "https://blog.tulip-software.com";

export class ApiClient {
  private baseUrl: string;
  private blogBaseUrl: string;
  private isRefreshing: boolean = false;
  private refreshSubscribers: Array<(token: string) => void> = [];

  constructor() {
    this.baseUrl = API_BASE_URL;
    this.blogBaseUrl = BLOG_BASE_URL;
  }

  private getHeaders(
    includeAuth: boolean = false,
    isRecruiter: boolean = false,
  ): HeadersInit {
    const headers: HeadersInit = {
      "Content-Type": "application/json",
    };

    if (includeAuth) {
      const tokenKey = isRecruiter ? "recruiter_access_token" : "access_token";
      const token =
        typeof window !== "undefined" ? localStorage.getItem(tokenKey) : null;
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
        Object.assign(headers, zoneHeader());
      }
    }

    return headers;
  }

  private onRefreshed(token: string) {
    this.refreshSubscribers.forEach((callback) => callback(token));
    this.refreshSubscribers = [];
  }

  private addRefreshSubscriber(callback: (token: string) => void) {
    this.refreshSubscribers.push(callback);
  }

  private async refreshToken(isRecruiter: boolean): Promise<string | null> {
    const refreshTokenKey = isRecruiter
      ? "recruiter_refresh_token"
      : "refresh_token";
    const accessTokenKey = isRecruiter
      ? "recruiter_access_token"
      : "access_token";
    const refreshToken =
      typeof window !== "undefined"
        ? localStorage.getItem(refreshTokenKey)
        : null;

    if (!refreshToken) {
      return null;
    }

    try {
      const endpoint = isRecruiter
        ? "/api/v1/recruiters/auth/refresh"
        : "/api/v1/auth/refresh";
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });

      if (!response.ok) {
        // Refresh token is invalid, clear storage
        if (typeof window !== "undefined") {
          localStorage.removeItem(accessTokenKey);
          localStorage.removeItem(refreshTokenKey);
        }
        return null;
      }

      const data = await response.json();
      const newAccessToken = data.access_token;

      if (typeof window !== "undefined") {
        localStorage.setItem(accessTokenKey, newAccessToken);
      }

      return newAccessToken;
    } catch (error) {
      console.error("Token refresh failed:", error);
      return null;
    }
  }

  /** Get a fresh recruiter access token with the refresh token (for long-lived streams). */
  async refreshCandidateSession(): Promise<boolean> {
    return !!(await this.refreshToken(false));
  }

  async refreshRecruiterSession(): Promise<boolean> {
    return !!(await this.refreshToken(true));
  }

  async request<T>(
    endpoint: string,
    options: RequestInit = {},
    includeAuth: boolean = false,
    isRecruiter: boolean = false,
    customBaseUrl?: string,
  ): Promise<T> {
    // Get base headers, but skip Content-Type for FormData (browser sets it with boundary)
    const baseHeaders = this.getHeaders(includeAuth, isRecruiter);
    if (options.body instanceof FormData) {
      delete (baseHeaders as Record<string, string>)["Content-Type"];
    }

    const baseUrl = customBaseUrl || this.baseUrl;
    const response = await fetch(`${baseUrl}${endpoint}`, {
      ...options,
      headers: {
        ...baseHeaders,
        ...options.headers,
      },
    });

    // Handle 401 Unauthorized - try to refresh token
    if (response.status === 401 && includeAuth) {
      if (!this.isRefreshing) {
        this.isRefreshing = true;
        const newToken = await this.refreshToken(isRecruiter);
        this.isRefreshing = false;

        if (newToken) {
          this.onRefreshed(newToken);
          // Retry the original request with new token
          return this.request<T>(endpoint, options, includeAuth, isRecruiter);
        } else {
          // Refresh failed, clear tokens and throw 401 error
          if (typeof window !== "undefined") {
            const tokenKey = isRecruiter
              ? "recruiter_access_token"
              : "access_token";
            const refreshKey = isRecruiter
              ? "recruiter_refresh_token"
              : "refresh_token";
            localStorage.removeItem(tokenKey);
            localStorage.removeItem(refreshKey);
          }
          const error = new Error(
            "Session expired. Please login again.",
          ) as Error & { status: number };
          error.status = 401;
          throw error;
        }
      } else {
        // Wait for the ongoing refresh to complete
        return new Promise((resolve, reject) => {
          this.addRefreshSubscriber(() => {
            // Retry with new token
            this.request<T>(endpoint, options, includeAuth, isRecruiter)
              .then(resolve)
              .catch(reject);
          });
        });
      }
    }

    if (!response.ok) {
      let errorMsg = "An error occurred";
      let errorData: any = null;
      try {
        errorData = await response.json();
        if (
          errorData.detail &&
          typeof errorData.detail === "object" &&
          errorData.detail.message
        ) {
          errorMsg = errorData.detail.message;
        } else if (errorData.detail && typeof errorData.detail === "string") {
          errorMsg = errorData.detail;
        } else if (Array.isArray(errorData.detail) && errorData.detail.length) {
          // FastAPI validation errors (422): [{loc, msg, type}]. Without this every form
          // showed "An error occurred" instead of e.g. "Message must be at least 10
          // characters".
          errorMsg =
            errorData.detail
              .map((d: { msg?: string }) => String(d?.msg ?? "").replace(/^Value error, /, ""))
              .filter(Boolean)
              .join(" ") || errorMsg;
        } else {
          errorMsg = errorData.message || errorMsg;
        }
      } catch {
        // ignore json parse error
      }
      const err: any = new Error(errorMsg);
      err.status = response.status;
      if (errorData) {
        err.response = errorData;
        err.detail = errorData.detail;
      }
      throw err;
    }

    return response.json();
  }

  // --- Candidate Auth ---
  async candidateLogin(email: string, password: string): Promise<AuthResponse> {
    return this.request<AuthResponse>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  }

  async candidateRegister(
    email: string,
    password: string,
    full_name: string,
    antiBot?: {
      company_url?: string;
      form_loaded_at?: number;
      recaptcha_token?: string | null;
    },
  ): Promise<AuthResponse> {
    // Anti-bot fields are forwarded verbatim. Backend treats all three as
    // optional, so omitting them (or passing nulls) is safe.
    const body: Record<string, unknown> = { email, password, full_name };
    if (antiBot?.company_url !== undefined) body.company_url = antiBot.company_url;
    if (antiBot?.form_loaded_at !== undefined) body.form_loaded_at = antiBot.form_loaded_at;
    if (antiBot?.recaptcha_token) body.recaptcha_token = antiBot.recaptcha_token;
    return this.request<AuthResponse>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  async getCandidateProfile(): Promise<User> {
    return this.request<User>("/api/v1/users/me", {}, true, false);
  }

  // Get linked entities (saved data) for a resume
  async getLinkedEntities(resumeId: number): Promise<any> {
    return this.request<any>(
      `/api/v1/pdf-resumes/${resumeId}/linked-entities`,
      {},
      true,
      false,
    );
  }

  async updateCandidateProfile(data: Partial<User>): Promise<User> {
    return this.request<User>(
      "/api/v1/users/me",
      {
        method: "PUT",
        body: JSON.stringify(data),
      },
      true,
      false,
    );
  }

  async candidateChangePassword(data: { current_password: string; new_password: string }): Promise<any> {
    return this.request<any>(
      "/api/v1/users/me/change-password",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
      true,
      false,
    );
  }

  async candidateRefreshToken(
    refreshToken: string,
  ): Promise<{ access_token: string }> {
    return this.request<{ access_token: string }>("/api/v1/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
  }

  async candidateLogout(): Promise<{ message: string }> {
    return this.request<{ message: string }>(
      "/api/v1/auth/logout",
      {
        method: "POST",
      },
      true,
      false,
    );
  }

  async candidateSocialLogin(provider: "google" | "linkedin"): Promise<void> {
    try {
      const endpoint =
        provider === "google"
          ? "/api/v1/auth/previewcv/oauth/google/url"
          : "/api/v1/auth/previewcv/oauth/linkedin/url";

      const response = await this.request<{ auth_url: string; state: string }>(
        endpoint,
      );
      if (response && response.auth_url) {
        // Remember which provider we initiated so the callback exchanges the
        // single-use code with the correct provider exactly once (no same-code retry).
        if (typeof window !== "undefined") {
          sessionStorage.setItem("oauth_provider", provider);
        }
        window.location.href = response.auth_url;
      }
    } catch (error) {
      console.error(`Failed to initiate ${provider} login:`, error);
      throw error;
    }
  }

  /**
   * Sign in with Apple (popup) for candidates: verifies Apple's identity token at
   * /auth/oauth/apple and stores the session the way /auth/callback does. The
   * popup opens before the first await so the browser allows it. Throws
   * AppleSignInCancelled if the user closes it.
   */
  async candidateAppleLogin(): Promise<void> {
    const credential = await signInWithApple();
    const response = await this.request<AuthResponse>("/api/v1/auth/oauth/apple", {
      method: "POST",
      body: JSON.stringify({
        identity_token: credential.identityToken,
        nonce: credential.rawNonce,
        given_name: credential.givenName,
        family_name: credential.familyName,
      }),
    });

    // Clear any existing recruiter tokens to prevent role confusion
    localStorage.removeItem("recruiter_access_token");
    localStorage.removeItem("recruiter_refresh_token");
    localStorage.setItem("access_token", response.access_token);
    if (response.refresh_token) {
      localStorage.setItem("refresh_token", response.refresh_token);
    }
  }

  async exchangeSocialAuthCode(
    provider: "google" | "linkedin",
    code: string,
    state: string,
  ): Promise<AuthResponse> {
    const endpoint =
      provider === "google"
        ? `/api/v1/auth/previewcv/oauth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`
        : `/api/v1/auth/previewcv/oauth/linkedin/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;

    return this.request<AuthResponse>(endpoint);
  }

  // --- Recruiter Auth ---
  async recruiterLogin(email: string, password: string): Promise<AuthResponse> {
    return this.request<AuthResponse>("/api/v1/recruiters/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  }

  async recruiterRegister(data: unknown): Promise<AuthResponse> {
    return this.request<AuthResponse>("/api/v1/recruiters/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async checkRecruiterAvailability(
    username?: string,
    company_name?: string,
  ): Promise<{
    username?: { value: string; available: boolean; reason: string | null };
    company_name?: {
      value: string;
      available: boolean;
      reason: string | null;
      soft_check: boolean;
    };
  }> {
    const params = new URLSearchParams();
    if (username) params.append("username", username);
    if (company_name) params.append("company_name", company_name);

    return this.request(
      `/api/v1/recruiters/auth/check-availability?${params.toString()}`,
      {},
      false,
      false,
    );
  }

  async getRecruiterProfile(): Promise<Recruiter> {
    return this.request<Recruiter>(
      "/api/v1/recruiters/profile/me",
      {},
      true,
      true,
    );
  }

  async updateRecruiterProfile(data: Partial<Recruiter>): Promise<Recruiter> {
    return this.request<Recruiter>(
      "/api/v1/recruiters/profile/me",
      {
        method: "PUT",
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  async recruiterRefreshToken(
    refreshToken: string,
  ): Promise<{ access_token: string }> {
    return this.request<{ access_token: string }>(
      "/api/v1/recruiters/auth/refresh",
      {
        method: "POST",
        body: JSON.stringify({ refresh_token: refreshToken }),
      },
    );
  }

  async recruiterLogout(): Promise<{ message: string }> {
    return this.request<{ message: string }>(
      "/api/v1/recruiters/auth/logout",
      {
        method: "POST",
      },
      true,
      true,
    );
  }

  // Resend the recruiter email-verification message. Public endpoint that takes
  // the recruiter's email in the body.
  async resendRecruiterVerification(
    email: string,
  ): Promise<{ message: string }> {
    return this.request<{ message: string }>(
      "/api/v1/recruiters/auth/resend-verification",
      {
        method: "POST",
        body: JSON.stringify({ email }),
      },
      false,
      true,
    );
  }


  async recruiterResetPassword(email: string): Promise<{ email: string }> {
    return this.request<{ email: string }>(
      "/api/v1/recruiters/auth/password-reset/request",
      {
        method: "POST",
        body: JSON.stringify({ email }),
      },
    );
  }

  async recruiterPasswordConfirm(
    token: string,
    new_password: string,
  ): Promise<{ token: string; new_password: string }> {
    return this.request<{ token: string; new_password: string }>(
      "/api/v1/recruiters/auth/password-reset/confirm",
      {
        method: "POST",
        body: JSON.stringify({ token, new_password }),
      },
    );
  }

  // Candidate (user) password reset. Public endpoints; `platform` is omitted —
  // the backend tracks it from the request origin.
  async requestPasswordReset(email: string): Promise<{ message?: string }> {
    return this.request<{ message?: string }>(
      "/api/v1/auth/password-reset/request",
      {
        method: "POST",
        body: JSON.stringify({ email }),
      },
    );
  }

  async verifyRecrutererification(
    token: string,
  ): Promise<{ message?: string }> {
    return this.request<{ message?: string }>(
      "/api/v1/recruiters/auth/verify-email",
      {
        method: "POST",
        body: JSON.stringify({ token }),
      },
      false,
      false,
    );
  }

  async confirmPasswordReset(
    token: string,
    new_password: string,
  ): Promise<{ message?: string }> {
    return this.request<{ message?: string }>(
      "/api/v1/auth/password-reset/confirm",
      {
        method: "POST",
        body: JSON.stringify({ token, new_password }),
      },
    );
  }

  // Resend the candidate (user) email-verification message. Public endpoint;
  // `platform` is omitted (backend tracks it from the request origin).
  async resendCandidateVerification(
    email: string,
  ): Promise<{ message?: string }> {
    return this.request<{ message?: string }>(
      "/api/v1/auth/resend-verification",
      {
        method: "POST",
        body: JSON.stringify({ email }),
      },
    );
  }

  async verifyCandidateVerification(token: string): Promise<{ message: string }> {
    return this.request<{ message: string }>(
      "/api/v1/auth/verify-email",
      {
        method: "POST",
        body: JSON.stringify({ token }),
      },
      false,
      false,
    );
  }

  async getPublicRecruiterProfile(
    username: string,
  ): Promise<RecruiterProfileResponse> {
    return this.request<RecruiterProfileResponse>(
      `/api/v1/recruiters/profile/${username}`,
    );
  }

  async getTopHiringPartners(
    limit: number = 20,
  ): Promise<TopHiringPartnersResponse> {
    return this.request<TopHiringPartnersResponse>(
      `/api/v1/recruiters/profile/top-hiring-partners?limit=${limit}`,
    );
  }

  // ---------------------------------------------------------------------------
  // Notifications: inbox + push device registration. Candidates and recruiters have
  // the same endpoints under different prefixes and use their own access token.
  // ---------------------------------------------------------------------------

  private notificationsPath(account: NotificationAccount, path = ""): string {
    const base =
      account === "recruiter"
        ? "/api/v1/recruiters/notifications"
        : "/api/v1/notifications";
    return `${base}${path}`;
  }

  async getNotifications(
    account: NotificationAccount,
    params: { limit?: number; before_id?: number | null } = {},
  ): Promise<NotificationListResponse> {
    const query = new URLSearchParams({ limit: String(params.limit ?? 20) });
    if (params.before_id) query.set("before_id", String(params.before_id));
    return this.request<NotificationListResponse>(
      this.notificationsPath(account, `?${query}`),
      {},
      true,
      account === "recruiter",
    );
  }

  async getUnreadNotificationCount(
    account: NotificationAccount,
  ): Promise<{ success: boolean; unread_count: number }> {
    return this.request(
      this.notificationsPath(account, "/unread-count"),
      {},
      true,
      account === "recruiter",
    );
  }

  async markNotificationRead(account: NotificationAccount, id: number): Promise<void> {
    await this.request(
      this.notificationsPath(account, `/${id}/read`),
      { method: "POST" },
      true,
      account === "recruiter",
    );
  }

  async markAllNotificationsRead(account: NotificationAccount): Promise<void> {
    await this.request(
      this.notificationsPath(account, "/read-all"),
      { method: "POST" },
      true,
      account === "recruiter",
    );
  }

  async registerPushDevice(
    account: NotificationAccount,
    device: { token: string; client: string; platform: "web" },
  ): Promise<void> {
    await this.request(
      this.notificationsPath(account, "/devices"),
      { method: "POST", body: JSON.stringify(device) },
      true,
      account === "recruiter",
    );
  }

  async unregisterPushDevice(account: NotificationAccount, token: string): Promise<void> {
    await this.request(
      this.notificationsPath(account, "/devices/unregister"),
      { method: "POST", body: JSON.stringify({ token }) },
      true,
      account === "recruiter",
    );
  }

  /** Candidate notification choices; `job_alerts` is on unless they turned it off. */
  async getNotificationPreferences(): Promise<{ job_alerts: boolean }> {
    const data = await this.request<{ job_alerts?: boolean }>(
      this.notificationsPath("candidate", "/preferences"),
      {},
      true,
    );
    return { job_alerts: data?.job_alerts !== false };
  }

  async updateNotificationPreferences(changes: {
    job_alerts?: boolean;
  }): Promise<{ job_alerts: boolean }> {
    const data = await this.request<{ job_alerts?: boolean }>(
      this.notificationsPath("candidate", "/preferences"),
      { method: "PUT", body: JSON.stringify(changes) },
      true,
    );
    return { job_alerts: data?.job_alerts !== false };
  }

  async getTopEmployers(): Promise<TopEmployersResponse> {
    return this.request<TopEmployersResponse>(
      `/api/v1/recruiters/profile/top-employers`,
      {},
      false,
      false,
    );
  }

  async getMyJobPostings(
    params?: URLSearchParams,
  ): Promise<MyJobPostingResponse<Job>> {
    const queryString = params ? `?${params.toString()}` : "";
    return this.request<MyJobPostingResponse<Job>>(
      `/api/v1/recruiters/jobs/my-postings${queryString}`,
      {},
      true,
      true,
    );
  }

  async getJobPostingDetails(
    jobId: number,
  ): Promise<{ success: boolean; job: Job }> {
    return this.request<{ success: boolean; job: Job }>(
      `/api/v1/recruiters/jobs/posting/${jobId}`,
      {},
      true,
      true,
    );
  }

  async updateJobPosting(
    jobId: number,
    data: Partial<Job>,
  ): Promise<{ success: boolean; job: Job }> {
    return this.request<{ success: boolean; job: Job }>(
      `/api/v1/recruiters/jobs/posting/${jobId}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  // Activate (publish) a job posting. Replaces the old `is_active: true` PUT.
  // Throws on 403 when over the plan's concurrent-active limit, or when not admin-approved.
  async activateJob(
    jobId: number,
  ): Promise<{ success: boolean; message: string; job_id: number; status: string; is_active: boolean }> {
    return this.request(
      `/api/v1/recruiters/jobs/posting/${jobId}/activate`,
      { method: "POST" },
      true,
      true,
    );
  }

  // Deactivate a job posting. Replaces the old `is_active: false` PUT.
  async deactivateJob(
    jobId: number,
  ): Promise<{ success: boolean; message: string; job_id: number; status: string; is_active: boolean }> {
    return this.request(
      `/api/v1/recruiters/jobs/posting/${jobId}/deactivate`,
      { method: "POST" },
      true,
      true,
    );
  }

  async deleteJobPosting(
    jobId: number,
  ): Promise<{ success: boolean; message: string }> {
    return this.request<{ success: boolean; message: string }>(
      `/api/v1/recruiters/jobs/posting/${jobId}`,
      {
        method: "DELETE",
      },
      true,
      true,
    );
  }

  async getJobApplications(
    jobId: number,
    statusFilter?: string,
    page?: number,
    limit?: number,
  ): Promise<JobApplicationsResponse> {
    const params = new URLSearchParams();
    if (statusFilter && statusFilter !== "All") {
      params.append(
        "status_filter",
        statusFilter.toLowerCase().replace(" ", "_"),
      );
    }
    if (page) params.append("page", String(page));
    if (limit) params.append("limit", String(limit));
    const queryString = params.toString();
    const endpoint = `/api/v1/recruiters/jobs/posting/${jobId}/applications${queryString ? `?${queryString}` : ""
      }`;
    return this.request<JobApplicationsResponse>(endpoint, {}, true, true);
  }

  async getRecruiterDashboardStats(): Promise<{
    success: boolean;
    stats: {
      total_jobs: number;
      active_jobs: number;
      total_applications: number;
      pending_applications: number;
      shortlisted_applications: number;
      rejected_applications: number;
    };
  }> {
    return this.request(
      "/api/v1/recruiters/jobs/dashboard/stats",
      {},
      true,
      true,
    );
  }

  async getRecruiterDashboardAnalytics(): Promise<RecruiterDashboardAnalytics> {
    return this.request<RecruiterDashboardAnalytics>(
      "/api/v1/recruiters/jobs/dashboard/analytics",
      {},
      true,
      true,
    );
  }

  async updateApplicationStatus(
    applicationId: number,
    status: string,
  ): Promise<{ success: boolean; application: Application }> {
    return this.request<{ success: boolean; application: Application }>(
      `/api/v1/recruiters/jobs/application/${applicationId}/status`,
      {
        method: "PUT",
        body: JSON.stringify({ status }),
      },
      true,
      true,
    );
  }

  async getApplicationDetails(
    applicationId: number,
  ): Promise<ApplicationDetailResponse> {
    return this.request<ApplicationDetailResponse>(
      `/api/v1/recruiters/jobs/application/${applicationId}`,
      {},
      true,
      true,
    );
  }

  async sendMessageToApplicant(
    applicationId: number,
    message: string,
  ): Promise<{ success: boolean; application: Application; message: string }> {
    return this.request<{
      success: boolean;
      application: Application;
      message: string;
    }>(
      `/api/v1/recruiters/jobs/application/${applicationId}/message`,
      {
        method: "PUT",
        body: JSON.stringify({ message }),
      },
      true,
      true,
    );
  }

  // --- KYC Management ---
  async uploadKycDocument(
    file: File,
    documentType: string,
    issuingCountry: string,
    documentNumber?: string,
    issuingAuthority?: string,
    issueDate?: string,
    expiryDate?: string,
  ): Promise<KycDocument> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("document_type", documentType);
    formData.append("issuing_country", issuingCountry);
    if (documentNumber) formData.append("document_number", documentNumber);
    if (issuingAuthority)
      formData.append("issuing_authority", issuingAuthority);
    if (issueDate) formData.append("issue_date", issueDate);
    if (expiryDate) formData.append("expiry_date", expiryDate);

    return this.request(
      "/api/v1/recruiters/kyc/documents/upload",
      {
        method: "POST",
        body: formData,
      },
      true,
      true,
    );
  }

  async getKycDocuments(
    documentType?: string,
    status?: string,
  ): Promise<KycDocument[]> {
    const params = new URLSearchParams();
    if (documentType) params.append("document_type", documentType);
    if (status) params.append("status", status);

    const queryString = params.toString();
    const url = `/api/v1/recruiters/kyc/documents${queryString ? `?${queryString}` : ""}`;

    return this.request(url, {}, true, true);
  }

  async getKycDocumentDetail(documentId: number): Promise<KycDocument> {
    return this.request(
      `/api/v1/recruiters/kyc/documents/${documentId}`,
      {},
      true,
      true,
    );
  }

  async deleteKycDocument(documentId: number): Promise<string> {
    return this.request(
      `/api/v1/recruiters/kyc/documents/${documentId}`,
      {
        method: "DELETE",
      },
      true,
      true,
    );
  }

  async downloadKycDocument(documentId: number): Promise<Blob> {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("recruiter_access_token")
        : null;
    const response = await fetch(
      `${this.baseUrl}/api/v1/recruiters/kyc/documents/${documentId}/download`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );
    if (!response.ok) throw new Error("Failed to download document");
    return response.blob();
  }

  async submitKycForReview(): Promise<KycStatus> {
    return this.request(
      "/api/v1/recruiters/kyc/submit",
      {
        method: "POST",
      },
      true,
      true,
    );
  }

  async getKycStatus(): Promise<KycStatus> {
    return this.request("/api/v1/recruiters/kyc/status", {}, true, true);
  }

  async getKycRequirements(
    countryCode: string,
  ): Promise<KycRequirementsResponse> {
    return this.request(
      `/api/v1/recruiters/kyc/requirements?country_code=${countryCode}`,
      {},
      true,
      true,
    );
  }

  // --- Recruiter Pricing ---
  async getRecruiterPricing(): Promise<RecruiterPricingResponse> {
    return this.request("/api/v1/recruiter-pricing", {}, false, false);
  }

  async getJobPlans(): Promise<JobPlan[]> {
    return this.request(
      "/api/v1/recruiter-pricing/job-plans",
      {},
      false,
      false,
    );
  }

  async getCvPlans(): Promise<CvPlan[]> {
    return this.request("/api/v1/recruiter-pricing/cv-plans", {}, false, false);
  }

  // --- Recruiter Subscriptions ---
  async getSubscriptionDashboard(): Promise<SubscriptionDashboard> {
    return this.request(
      "/api/v1/recruiter/subscriptions/dashboard",
      {},
      true,
      true,
    );
  }

  async getPlanSummary(): Promise<PlanSummary> {
    return this.request(
      "/api/v1/recruiter/subscriptions/plan-summary",
      {},
      true,
      true,
    );
  }

  async getCurrentJobSubscription(): Promise<JobSubscription | null> {
    return this.request("/api/v1/recruiter/subscriptions/job", {}, true, true);
  }

  async createJobSubscription(
    data: CreateJobSubscriptionRequest,
  ): Promise<JobSubscription> {
    return this.request(
      "/api/v1/recruiter/subscriptions/job",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  async cancelJobSubscription(
    data: CancelSubscriptionRequest,
  ): Promise<CancelSubscriptionResponse> {
    return this.request(
      "/api/v1/recruiter/subscriptions/job",
      {
        method: "DELETE",
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  async getCurrentCvSubscription(): Promise<CvSubscription | null> {
    return this.request("/api/v1/recruiter/subscriptions/cv", {}, true, true);
  }

  async createCvSubscription(
    data: CreateCvSubscriptionRequest,
  ): Promise<CvSubscription> {
    return this.request(
      "/api/v1/recruiter/subscriptions/cv",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  async cancelCvSubscription(
    data: CancelSubscriptionRequest,
  ): Promise<CancelSubscriptionResponse> {
    return this.request(
      "/api/v1/recruiter/subscriptions/cv",
      {
        method: "DELETE",
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  // --- Geo / Pricing detection (public, no auth) ---
  async detectLocation(): Promise<GeoLocationResponse> {
    return this.request(
      "/api/v1/pricing/detect-location",
      {},
      false,
      false,
    );
  }

  // --- Paddle hybrid checkout / management ---
  async paddleCheckoutJob(
    data: CheckoutContextRequest,
  ): Promise<CheckoutContextResponse> {
    return this.request(
      "/api/v1/payments/paddle/checkout/job",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  async paddleCheckoutCv(
    data: CheckoutContextRequest,
  ): Promise<CheckoutContextResponse> {
    return this.request(
      "/api/v1/payments/paddle/checkout/cv",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  async paddleOpenPortal(): Promise<PaddlePortalLinkResponse> {
    return this.request(
      "/api/v1/payments/paddle/portal",
      { method: "POST" },
      true,
      true,
    );
  }

  async paddleCancelSubscription(
    paddleSubscriptionId: string,
    data: PaddleSubscriptionCancelRequest,
  ): Promise<PaddleMutationAck> {
    return this.request(
      `/api/v1/payments/paddle/subscription/${encodeURIComponent(paddleSubscriptionId)}/cancel`,
      {
        method: "POST",
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  async paddleUpdateSubscription(
    paddleSubscriptionId: string,
    data: PaddleSubscriptionUpdateRequest,
  ): Promise<PaddleMutationAck> {
    return this.request(
      `/api/v1/payments/paddle/subscription/${encodeURIComponent(paddleSubscriptionId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  async getSubscriptionHistory(
    limit: number = 50,
    offset: number = 0,
  ): Promise<SubscriptionHistoryResponse> {
    return this.request(
      `/api/v1/recruiter/subscriptions/history?limit=${limit}&offset=${offset}`,
      {},
      true,
      true,
    );
  }

  async getCreditsBalance(): Promise<CreditsBalance> {
    return this.request(
      "/api/v1/recruiter/subscriptions/credits",
      {},
      true,
      true,
    );
  }

  // --- Jobs ---
  async getJobs(params: URLSearchParams): Promise<PaginatedResponse<Job>> {
    return this.request<PaginatedResponse<Job>>(
      `/api/v1/jobs/list?${params.toString()}`,
      {},
      true,
      false,
    );
  }

  async getJobsByRecruiter(
    recruiterSlug: string,
    params?: URLSearchParams,
  ): Promise<PaginatedResponse<Job>> {
    const queryString = params ? `?${params.toString()}` : "";
    return this.request<PaginatedResponse<Job>>(
      `/api/v1/jobs/list-by-recruiter/${recruiterSlug}${queryString}`,
      {},
      true,
      false,
    );
  }

  async getRelevantJobs(params?: {
    limit?: number;
    offset?: number;
    min_score?: number;
    include_applied?: boolean;
    job_type?: string;
    experience_level?: string;
    country?: string;
    remote_only?: boolean;
  }): Promise<RelevantJobsResponse> {
    const queryParams = new URLSearchParams();
    if (params?.limit) queryParams.append("limit", params.limit.toString());
    if (params?.offset) queryParams.append("offset", params.offset.toString());
    if (params?.min_score)
      queryParams.append("min_score", params.min_score.toString());
    if (params?.include_applied !== undefined)
      queryParams.append("include_applied", params.include_applied.toString());
    if (params?.job_type) queryParams.append("job_type", params.job_type);
    if (params?.experience_level)
      queryParams.append("experience_level", params.experience_level);
    if (params?.country) queryParams.append("country", params.country);
    if (params?.remote_only !== undefined)
      queryParams.append("remote_only", params.remote_only.toString());

    const url = `/api/v1/jobs/relevant${queryParams.toString() ? "?" + queryParams.toString() : ""}`;

    return this.request<RelevantJobsResponse>(url, {}, true, false);
  }

  /**
   * Get individual job by its unique slug
   * Used for job details page: /jobs/[slug]
   * @example getJobBySlug('software-engineer-at-google-123')
   */
  async getJobBySlug(slug: string): Promise<{ success: boolean; job: Job }> {
    return this.request<{ success: boolean; job: Job }>(
      `/api/v1/jobs/slug/${slug}`,
      {},
      true,
      false,
    );
  }

  /**
   * Register a job view. CLIENT-SIDE ONLY — it must carry the real visitor IP so
   * the backend's per-IP / 30-min gate dedupes per real person. The GET endpoints
   * are read-only; this POST is the single source of view bumps. Returns the live view
   * and applicant counts.
   */
  async registerJobView(
    jobId: number,
  ): Promise<{ job_id: number; view_count: number; application_count?: number }> {
    return this.request<{ job_id: number; view_count: number; application_count?: number }>(
      `/api/v1/jobs/${jobId}/views`,
      { method: "POST" },
      false,
      false,
    );
  }

  async getJobById(jobId: number): Promise<{ success: boolean; job: Job }> {
    return this.request<{ success: boolean; job: Job }>(
      `/api/v1/jobs/${jobId}`,
      {},
      true,
      false,
    );
  }

  async applyToJob(
    jobId: number,
    data: { resume_id: number; cover_letter: string },
  ): Promise<{ success: boolean; application: Application }> {
    return this.request<{ success: boolean; application: Application }>(
      `/api/v1/jobs/${jobId}/apply`,
      {
        method: "POST",
        body: JSON.stringify(data),
      },
      true,
      false,
    );
  }

  async getMyApplications(params?: {
    status_filter?: string;
    limit?: number;
    offset?: number;
  }): Promise<MyApplicationsResponse> {
    const queryParams = new URLSearchParams();
    if (params?.status_filter)
      queryParams.append("status_filter", params.status_filter);
    if (params?.limit) queryParams.append("limit", params.limit.toString());
    if (params?.offset) queryParams.append("offset", params.offset.toString());

    const url = `/api/v1/jobs/my-applications${queryParams.toString() ? "?" + queryParams.toString() : ""}`;

    return this.request<MyApplicationsResponse>(url, {}, true, false);
  }

  async getApplicationStats(): Promise<ApplicationStatsResponse> {
    return this.request<ApplicationStatsResponse>(
      `/api/v1/jobs/applications/stats`,
      {},
      true,
      false,
    );
  }

  // --- Job Bookmarks ---
  async bookmarkJob(jobId: number): Promise<string> {
    return this.request<string>(
      `/api/v1/jobs/${jobId}/bookmark`,
      {
        method: "POST",
      },
      true,
      false,
    );
  }

  async removeBookmark(jobId: number): Promise<string> {
    return this.request<string>(
      `/api/v1/jobs/${jobId}/bookmark`,
      {
        method: "DELETE",
      },
      true,
      false,
    );
  }

  async uploadResume(
    file: File,
    resumeName?: string,
  ): Promise<{
    success: boolean;
    message: string;
    resume_id: number;
    resume_name: string;
    file_size_mb: number;
    bunny_cdn_url: string;
    permanent_link: {
      token: string;
      share_url: string;
      qr_code_base64: string;
      view_count: number;
      access_count: number;
    };
    created_at: string;
  }> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("resume_name", resumeName || file.name);

    return this.request<{
      success: boolean;
      message: string;
      resume_id: number;
      resume_name: string;
      file_size_mb: number;
      bunny_cdn_url: string;
      permanent_link: {
        token: string;
        share_url: string;
        qr_code_base64: string;
        view_count: number;
        access_count: number;
      };
      created_at: string;
    }>(
      "/api/v1/pdf-resumes/upload",
      {
        method: "POST",
        body: formData,
      },
      true,
      false,
    );
  }

  async getPdfResumes(): Promise<{ total: number; resumes: PdfResume[] }> {
    return this.request<{ total: number; resumes: PdfResume[] }>(
      "/api/v1/pdf-resumes/",
      {},
      true,
    );
  }

  async getPdfResumeDetails(id: number): Promise<PdfResume> {
    return this.request<PdfResume>(`/api/v1/pdf-resumes/${id}`, {}, true);
  }

  async updatePdfResume(
    id: number,
    data: { resume_name?: string; description?: string; is_public?: boolean },
  ): Promise<PdfResume> {
    return this.request<PdfResume>(
      `/api/v1/pdf-resumes/${id}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
      },
      true,
    );
  }

  async getPdfResumeDownloadUrl(id: number): Promise<{ download_url: string }> {
    return this.request<{ download_url: string }>(
      `/api/v1/pdf-resumes/${id}/download`,
      {},
      true,
    );
  }

  async getPdfResumeById(id: number): Promise<any> {
    return this.request<any>(`/api/v1/download/resume/${id}?download_type=url&force_download=false`, {}, true);
  }


  async getPdfResumeShareLink(id: number): Promise<{
    permanent_link: string;
    token: string;
    qr_code_url: string;
    short_url: string;
  }> {
    return this.request<{
      permanent_link: string;
      token: string;
      qr_code_url: string;
      short_url: string;
    }>(`/api/v1/pdf-resumes/${id}/share-link`, {}, true);
  }

  async deletePdfResume(id: number): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(
      `/api/v1/pdf-resumes/${id}`,
      { method: "DELETE" },
      true,
    );
  }

  // --- Application Resume Download ---
  async getApplicationResumeDownloadUrl(
    applicationId: number,
    downloadType: "url" | "stream" = "url",
    forceDownload: boolean = false,
  ): Promise<{ download_url: string }> {
    const params = new URLSearchParams({
      download_type: downloadType,
      force_download: forceDownload.toString(),
    });
    return this.request<{ download_url: string }>(
      `/api/v1/recruiters/jobs/application/${applicationId}/resume?${params.toString()}`,
      {},
      true,
      true,
    );
  }

  async getResumes(): Promise<Resume[]> {
    return this.request<Resume[]>("/api/v1/resumes/", {}, true);
  }

  // --- Recruiter Job Management ---
  async createJob(data: unknown): Promise<{ success: boolean; job: Job }> {
    return this.request<{ success: boolean; job: Job }>(
      "/api/v1/recruiters/jobs/create",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  // Generate AI job-content variants from the recruiter's Step-1 inputs.
  // Recruiter-authenticated; the response may take a while to return.
  async generateJobContent(data: {
    job_title: string;
    company_name?: string;
    job_type: string;
    experience_level: string;
    is_remote?: boolean;
    salary_currency?: string;
    description_context?: string;
    responsibilities_context?: string;
    requirements_context?: string;
    skills_context?: string;
  }): Promise<JobContentGenerateResponse> {
    return this.request<JobContentGenerateResponse>(
      "/api/v1/recruiters/jobs/generate-content",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  async getRecruiterJobs(): Promise<{ success: boolean; jobs: Job[] }> {
    return this.request<{ success: boolean; jobs: Job[] }>(
      "/api/v1/recruiters/jobs/my-jobs",
      {},
      true,
      true,
    );
  }

  async getJobFilters(): Promise<{
    success: boolean;
    filters: Record<
      string,
      { name: string; value: string; count: number;[key: string]: any }[]
    >;
    location_hierarchy?: Record<string, any>;
  }> {
    return this.request<{
      success: boolean;
      filters: Record<
        string,
        { name: string; value: string; count: number;[key: string]: any }[]
      >;
      location_hierarchy?: Record<string, any>;
    }>("/api/v1/jobs/filters", {}, false, false);
  }

  /**
   * Upload company logo (multipart/form-data)
   */
  async uploadRecruiterLogo(
    file: File,
  ): Promise<{ url: string; logo_url?: string }> {
    const formData = new FormData();
    formData.append("file", file);
    return this.request<{ url: string; logo_url?: string }>(
      "/api/v1/recruiters/profile/upload-logo",
      {
        method: "POST",
        body: formData,
      },
      true,
      true,
    );
  }

  /**
   * Delete company logo
   */
  async deleteRecruiterLogo(): Promise<{ success: boolean; message?: string }> {
    return this.request<{ success: boolean; message?: string }>(
      "/api/v1/recruiters/profile/delete-logo",
      {
        method: "DELETE",
        headers: this.getHeaders(true, true) as HeadersInit,
      },
      true,
      true,
    );
  }

  /**
   * Upload gallery image (multipart/form-data)
   */
  async uploadRecruiterGalleryImage(
    file: File,
  ): Promise<{ url: string; image_url?: string }> {
    const formData = new FormData();
    formData.append("file", file);
    return this.request<{ url: string; image_url?: string }>(
      "/api/v1/recruiters/profile/upload-gallery-image",
      {
        method: "POST",
        body: formData,
      },
      true,
      true,
    );
  }

  /**
   * Delete gallery image by image_url (query param)
   */
  async deleteRecruiterGalleryImage(
    imageUrl: string,
  ): Promise<{ success: boolean; message?: string }> {
    const endpoint = `/api/v1/recruiters/profile/delete-gallery-image?image_url=${encodeURIComponent(
      imageUrl,
    )}`;
    return this.request<{ success: boolean; message?: string }>(
      endpoint,
      {
        method: "DELETE",
        headers: this.getHeaders(true, true) as HeadersInit,
      },
      true,
      true,
    );
  }

  /**
   * Get my gallery images (authenticated recruiter)
   */
  async getMyRecruiterGalleryImages(): Promise<{ images: string[] }> {
    return this.request<{ images: string[] }>(
      "/api/v1/recruiters/profile/gallery/me",
      {
        method: "GET",
        headers: this.getHeaders(true, true) as HeadersInit,
      },
      true,
      true,
    );
  }

  /**
   * Get gallery images by username (public)
   */
  async getRecruiterGalleryByUsername(
    username: string,
  ): Promise<{ images: string[] }> {
    return this.request<{ images: string[] }>(
      `/api/v1/recruiters/profile/gallery/${username}`,
      {
        method: "GET",
        headers: this.getHeaders(false, true) as HeadersInit,
      },
      false,
      true,
    );
  }

  // --- Recruiter Gallery Events & Images ---
  /** Create Gallery Event */
  async createGalleryEvent(data: object): Promise<any> {
    return this.request<any>(
      "/api/v1/recruiters/gallery/events",
      {
        method: "POST",
        body: JSON.stringify(data),
        headers: this.getHeaders(true, true) as HeadersInit,
      },
      true,
      true,
    );
  }

  /** Get My Gallery Events */
  async getMyGalleryEvents(): Promise<any> {
    return this.request<any>(
      "/api/v1/recruiters/gallery/events",
      {
        method: "GET",
        headers: this.getHeaders(true, true) as HeadersInit,
      },
      true,
      true,
    );
  }

  /** Get Gallery Event by ID */
  async getGalleryEvent(eventId: number): Promise<any> {
    return this.request<any>(
      `/api/v1/recruiters/gallery/events/${eventId}`,
      {
        method: "GET",
        headers: this.getHeaders(true, true) as HeadersInit,
      },
      true,
      true,
    );
  }

  /** Update Gallery Event */
  async updateGalleryEvent(eventId: number, data: object): Promise<any> {
    return this.request<any>(
      `/api/v1/recruiters/gallery/events/${eventId}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
        headers: this.getHeaders(true, true) as HeadersInit,
      },
      true,
      true,
    );
  }

  /** Delete Gallery Event */
  async deleteGalleryEvent(eventId: number): Promise<any> {
    return this.request<any>(
      `/api/v1/recruiters/gallery/events/${eventId}`,
      {
        method: "DELETE",
        headers: this.getHeaders(true, true) as HeadersInit,
      },
      true,
      true,
    );
  }

  /** Upload Gallery Image */
  async uploadGalleryImage(
    file: File,
    eventId: number,
    options?: {
      caption?: string;
      alt_text?: string;
      is_cover?: boolean;
      display_order?: number;
    },
  ): Promise<any> {
    const formData = new FormData();
    formData.append("file", file);

    const queryParams = new URLSearchParams();
    queryParams.append("event_id", eventId.toString());
    if (options?.caption) queryParams.append("caption", options.caption);
    if (options?.alt_text) queryParams.append("alt_text", options.alt_text);
    if (options?.is_cover !== undefined)
      queryParams.append("is_cover", options.is_cover.toString());
    if (options?.display_order !== undefined)
      queryParams.append("display_order", options.display_order.toString());

    return this.request<any>(
      `/api/v1/recruiters/gallery/images/upload?${queryParams.toString()}`,
      {
        method: "POST",
        body: formData,
      },
      true,
      true,
    );
  }

  /** Update Gallery Image */
  async updateGalleryImage(imageId: number, data: object): Promise<any> {
    return this.request<any>(
      `/api/v1/recruiters/gallery/images/${imageId}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
        headers: this.getHeaders(true, true) as HeadersInit,
      },
      true,
      true,
    );
  }

  /** Delete Gallery Image */
  async deleteGalleryImage(imageId: number): Promise<any> {
    return this.request<any>(
      `/api/v1/recruiters/gallery/images/${imageId}`,
      {
        method: "DELETE",
        headers: this.getHeaders(true, true) as HeadersInit,
      },
      true,
      true,
    );
  }

  /** Get Public Gallery by Username */
  async getPublicGallery(username: string): Promise<any> {
    return this.request<any>(
      `/api/v1/recruiters/gallery/public/${username}`,
      {
        method: "GET",
        headers: this.getHeaders(false, true) as HeadersInit,
      },
      false,
      true,
    );
  }

  /** Get Public Gallery Event by Username and Event ID */
  async getPublicGalleryEvent(username: string, eventId: number): Promise<any> {
    return this.request<any>(
      `/api/v1/recruiters/gallery/public/${username}/event/${eventId}`,
      {
        method: "GET",
        headers: this.getHeaders(false, true) as HeadersInit,
      },
      false,
      true,
    );
  }
  // async getJobApplications(
  //   jobId: number
  // ): Promise<{ success: boolean; applications: Application[] }> {
  //   return this.request<{ success: boolean; applications: Application[] }>(
  //     `/api/v1/recruiters/jobs/${jobId}/applications`,
  //     {},
  //     true,
  //     true
  //   );
  // }

  // async updateApplicationStatus(
  //   applicationId: number,
  //   status: string,
  //   notes?: string
  // ): Promise<{ success: boolean; application: Application }> {
  //   return this.request<{ success: boolean; application: Application }>(
  //     `/api/v1/recruiters/jobs/applications/${applicationId}/status`,
  //     {
  //       method: "PUT",
  //       body: JSON.stringify({ status, notes }),
  //     },
  //     true,
  //     true
  //   );
  // }

  async updateJob(
    jobId: number,
    data: Partial<Job>,
  ): Promise<{ success: boolean; job: Job }> {
    return this.request<{ success: boolean; job: Job }>(
      `/api/v1/recruiters/jobs/posting/${jobId}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  async deleteJob(
    jobId: number,
    permanent: boolean = false,
  ): Promise<{ success: boolean; message: string; job_id: number }> {
    const query = permanent ? "?permanent=true" : "";
    return this.request<{ success: boolean; message: string; job_id: number }>(
      `/api/v1/recruiters/jobs/posting/${jobId}${query}`,
      {
        method: "DELETE",
      },
      true,
      true,
    );
  }

  /*
    Resume apis 
  */

  // Resume Parse API - Initiate parsing for uploaded resume
  async parseResumeById(resumeId: number): Promise<{
    success: boolean;
    message: string;
    resume_id: number;
    status: string;
    status_url: string;
  }> {
    return this.request<{
      success: boolean;
      message: string;
      resume_id: number;
      status: string;
      status_url: string;
    }>(
      `/api/v1/pdf-resumes/${resumeId}/parse`,
      {
        method: "POST",
      },
      true,
      false, // Use candidate token, not recruiter
    );
  }

  // Get parse status for a resume
  async getParseStatus(resumeId: number): Promise<{
    resume_id: number;
    status: "pending" | "processing" | "completed" | "failed";
    metadata?: ResumeMetadata | null;
    error?: string | null;
  }> {
    return this.request<{
      resume_id: number;
      status: "pending" | "processing" | "completed" | "failed";
      metadata?: ResumeMetadata | null;
      error?: string | null;
    }>(`/api/v1/pdf-resumes/${resumeId}/parse-status`, {}, true, false);
  }

  async transformMetadataForGraphQL(
    resumeId: number,
  ): Promise<ReviewedResumeMetadata> {
    return this.request(
      `/api/v1/pdf-resumes/${resumeId}/transform-for-graphql`,
      {},
      true,
      false,
    );
  }

  async saveReviewedMetadata(
    resumeId: number,
    metadata: ReviewedResumeMetadata,
  ): Promise<{ success: boolean; message: string }> {
    return this.request<{ success: boolean; message: string }>(
      `/api/v1/pdf-resumes/${resumeId}/save-reviewed-metadata`,
      {
        method: "POST",
        body: JSON.stringify(metadata),
      },
      true, // includeAuth
      false, // isRecruiter
    );
  }

  // ============================================================================
  // SEO Jobs API - For job listing pages by location/type/experience
  // ============================================================================

  /**
   * Fetch multiple jobs by SEO slug pattern
   * Used for SEO job listing pages: /[...slug]
   * @example getJobsBySlug('jobs-in-bangalore')
   * @example getJobsBySlug('remote-python-developer-jobs')
   * @example getJobsBySlug('full-time-jobs-in-india')
   */
  async getJobsBySlug(
    slug: string,
    options?: {
      limit?: number;
      offset?: number;
    },
  ): Promise<SEOJobsResponse> {
    const params = new URLSearchParams();

    if (options?.limit) params.set("limit", options.limit.toString());
    if (options?.offset) params.set("offset", options.offset.toString());

    const queryString = params.toString();
    const url = `/api/v1/jobs/by-slug/${slug}${queryString ? `?${queryString}` : ""}`;

    return this.request<SEOJobsResponse>(url, {}, false, false);
  }

  /**
   * Fetch all SEO patterns for sitemap generation
   */
  async getSEOPatterns(options?: {
    limit?: number;
    minJobs?: number;
  }): Promise<SEOPatternsResponse> {
    const params = new URLSearchParams();

    if (options?.limit) params.set("limit", options.limit.toString());
    if (options?.minJobs) params.set("min_jobs", options.minJobs.toString());

    return this.request<SEOPatternsResponse>(
      `/api/v1/jobs/seo-patterns?${params.toString()}`,
      {},
      false,
      false,
    );
  }

  // ============================================================================
  // Job Cards API
  // ============================================================================

  /**
   * Fetch jobs grouped by country
   */
  async getJobsByCountry(options?: {
    limit?: number;
    minJobs?: number;
  }): Promise<CountryCardsResponse> {
    const params = new URLSearchParams();

    if (options?.limit) params.set("limit", options.limit.toString());
    if (options?.minJobs) params.set("min_jobs", options.minJobs.toString());

    return this.request<CountryCardsResponse>(
      `/api/v1/jobs/cards/by-country?${params.toString()}`,
      {},
      false,
      false,
    );
  }

  /**
   * Fetch jobs grouped by city
   */
  async getJobsByCity(options?: {
    limit?: number;
    minJobs?: number;
    country?: string;
  }): Promise<CityCardsResponse> {
    const params = new URLSearchParams();

    if (options?.limit) params.set("limit", options.limit.toString());
    if (options?.minJobs) params.set("min_jobs", options.minJobs.toString());
    if (options?.country) params.set("country", options.country);

    return this.request<CityCardsResponse>(
      `/api/v1/jobs/cards/by-city?${params.toString()}`,
      {},
      false,
      false,
    );
  }

  /**
   * Fetch jobs grouped by industry
   */
  async getJobsByIndustry(options?: {
    limit?: number;
    minJobs?: number;
  }): Promise<IndustryCardsResponse> {
    const params = new URLSearchParams();

    if (options?.limit) params.set("limit", options.limit.toString());
    if (options?.minJobs) params.set("min_jobs", options.minJobs.toString());

    return this.request<IndustryCardsResponse>(
      `/api/v1/jobs/cards/by-industry?${params.toString()}`,
      {},
      false,
      false,
    );
  }

  /**
   * Fetch jobs grouped by job type
   */
  async getJobsByJobType(): Promise<JobTypeCardsResponse> {
    return this.request<JobTypeCardsResponse>(
      "/api/v1/jobs/cards/by-job-type",
      {},
      false,
      false,
    );
  }

  /**
   * Fetch jobs grouped by experience level
   */
  async getJobsByExperience(): Promise<ExperienceCardsResponse> {
    return this.request<ExperienceCardsResponse>(
      "/api/v1/jobs/cards/by-experience",
      {},
      false,
      false,
    );
  }

  /**
   * Fetch remote vs on-site job stats
   */
  async getRemoteJobsStats(): Promise<RemoteCardsResponse> {
    return this.request<RemoteCardsResponse>(
      "/api/v1/jobs/cards/remote",
      {},
      false,
      false,
    );
  }

  /**
   * Fetch all cards summary in one request (optimized for homepage)
   */
  async getCardsSummary(): Promise<CardsSummaryResponse> {
    return this.request<CardsSummaryResponse>(
      "/api/v1/jobs/cards/summary",
      {},
      false,
      false,
    );
  }

  /**
   * Fetch blog posts from the public blog API
   * @param params - Query parameters for filtering and pagination
   */
  async getBlogPosts(params?: {
    page?: number;
    limit?: number;
    category?: string;
    search?: string;
    tags?: string;
    sort_by?: "published_at" | "title" | "view_count";
    sort_order?: "asc" | "desc";
    featured?: boolean;
  }): Promise<BlogPostsResponse> {
    const queryParams = new URLSearchParams();

    if (params?.page) queryParams.append("page", params.page.toString());
    if (params?.limit) queryParams.append("limit", params.limit.toString());
    if (params?.category) queryParams.append("category", params.category);
    if (params?.search) queryParams.append("search", params.search);
    if (params?.tags) queryParams.append("tags", params.tags);
    if (params?.sort_by) queryParams.append("sort_by", params.sort_by);
    if (params?.sort_order) queryParams.append("sort_order", params.sort_order);
    if (params?.featured !== undefined)
      queryParams.append("featured", params.featured.toString());

    const queryString = queryParams.toString();
    const endpoint = `/api/public/blog/posts${queryString ? `?${queryString}` : ""}`;

    return this.request<BlogPostsResponse>(
      endpoint,
      { method: "GET" },
      false,
      false,
      this.blogBaseUrl,
    );
  }

  /**
   * Get featured blog posts
   */
  async getFeaturedBlogPosts(limit?: number): Promise<BlogPostsResponse> {
    const queryParams = new URLSearchParams();
    if (limit) queryParams.append("limit", limit.toString());

    const endpoint = `/api/public/blog/posts/featured${queryParams.toString() ? `?${queryParams.toString()}` : ""}`;

    return this.request<BlogPostsResponse>(
      endpoint,
      { method: "GET" },
      false,
      false,
      this.blogBaseUrl,
    );
  }

  /**
   * Get blog post by slug
   * @param slug - The blog post slug
   */
  async getBlogPostBySlug(slug: string): Promise<BlogPostDetailResponse> {
    return this.request<BlogPostDetailResponse>(
      `/api/public/blog/posts/${slug}`,
      { method: "GET" },
      false,
      false,
      this.blogBaseUrl,
    );
  }

  /**
   * Get related blog posts
   * @param slug - The blog post slug
   */
  async getRelatedBlogPosts(
    slug: string,
    limit?: number,
  ): Promise<BlogPostsResponse> {
    const queryParams = new URLSearchParams();
    if (limit) queryParams.append("limit", limit.toString());

    const endpoint = `/api/public/blog/posts/${slug}/related${queryParams.toString() ? `?${queryParams.toString()}` : ""}`;

    return this.request<BlogPostsResponse>(
      endpoint,
      { method: "GET" },
      false,
      false,
      this.blogBaseUrl,
    );
  }

  /**
   * Record a blog post view
   * @param slug - The blog post slug
   */
  async recordBlogPostView(
    slug: string,
  ): Promise<{ success: boolean; view_count: number }> {
    return this.request<{ success: boolean; view_count: number }>(
      `/api/public/blog/posts/${slug}/view`,
      { method: "POST" },
      false,
      false,
      this.blogBaseUrl,
    );
  }

  /**
   * Get all blog categories
   */
  async getBlogCategories(): Promise<BlogCategoriesResponse> {
    // The public endpoint returns a bare array; normalize to the documented
    // { categories, total } shape so all callers can rely on `.categories`.
    const res = await this.request<unknown>(
      `/api/public/blog/categories`,
      { method: "GET" },
      false,
      false,
      this.blogBaseUrl,
    );
    const categories: BlogCategory[] = Array.isArray(res)
      ? (res as BlogCategory[])
      : ((res as { categories?: BlogCategory[] })?.categories ?? []);
    return { categories, total: categories.length };
  }

  /**
   * Get blog posts by category
   * @param slug - The category slug
   */
  async getBlogPostsByCategory(
    slug: string,
    params?: {
      page?: number;
      limit?: number;
    },
  ): Promise<BlogPostsResponse> {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append("page", params.page.toString());
    if (params?.limit) queryParams.append("limit", params.limit.toString());

    const endpoint = `/api/public/blog/categories/${slug}${queryParams.toString() ? `?${queryParams.toString()}` : ""}`;

    return this.request<BlogPostsResponse>(
      endpoint,
      { method: "GET" },
      false,
      false,
      this.blogBaseUrl,
    );
  }

  /**
   * Search blog content
   * @param query - Search query
   */
  async searchBlog(
    query: string,
    params?: {
      page?: number;
      limit?: number;
    },
  ): Promise<BlogSearchResponse> {
    const queryParams = new URLSearchParams();
    queryParams.append("q", query);
    if (params?.page) queryParams.append("page", params.page.toString());
    if (params?.limit) queryParams.append("limit", params.limit.toString());

    return this.request<BlogSearchResponse>(
      `/api/public/blog/search?${queryParams.toString()}`,
      { method: "GET" },
      false,
      false,
      this.blogBaseUrl,
    );
  }

  // --- CV Search APIs ---
  async searchCVs(
    searchParams: Record<string, any>,
  ): Promise<CVSearchResponse> {
    return this.request<CVSearchResponse>(
      `/api/v1/recruiter/cv-search/search`,
      {
        method: "POST",
        body: JSON.stringify(searchParams),
      },
      true,
      true,
    );
  }

  async rerunSavedSearch(searchId: number): Promise<CVSearchResponse> {
    return this.request<CVSearchResponse>(
      `/api/v1/recruiter/cv-search/search-history/${searchId}/rerun`,
      { method: "POST" },
      true,
      true,
    );
  }

  async getSearchHistoryTrend(
    searchId: number,
    limit: number = 30,
  ): Promise<SearchResultCountTrendResponse> {
    const queryParams = new URLSearchParams();
    queryParams.append("limit", limit.toString());

    return this.request<SearchResultCountTrendResponse>(
      `/api/v1/recruiter/cv-search/search-history/${searchId}/trend?${queryParams.toString()}`,
      { method: "GET" },
      true,
      true,
    );
  }

  async getSearchHistory(params?: {
    page?: number;
    page_size?: number;
    limit?: number; // keeping for backward compatibility if any
    favorites_only?: boolean;
    sort_by?: string;
  }): Promise<SearchHistoryResponse> {
    const queryParams = new URLSearchParams();
    if (params?.page) queryParams.append("page", params.page.toString());
    if (params?.page_size)
      queryParams.append("page_size", params.page_size.toString());
    else if (params?.limit)
      queryParams.append("page_size", params.limit.toString());
    if (params?.favorites_only !== undefined)
      queryParams.append("favorites_only", params.favorites_only.toString());
    if (params?.sort_by) queryParams.append("sort_by", params.sort_by);

    // fetch raw response then normalize different backend shapes (some responses use `searches`)
    const raw: any = await this.request<any>(
      `/api/v1/recruiter/cv-search/search-history?${queryParams.toString()}`,
      { method: "GET" },
      true,
      true,
    );

    // Normalize to SearchHistoryResponse { history: SearchHistoryItem[], total }
    if (Array.isArray(raw)) {
      return { history: raw, total: raw.length } as SearchHistoryResponse;
    }

    if (raw?.history && Array.isArray(raw.history)) {
      return { history: raw.history, total: raw.total ?? raw.history.length };
    }

    if (raw?.searches && Array.isArray(raw.searches)) {
      return { history: raw.searches, total: raw.total ?? raw.searches.length };
    }

    // fallback: try other common containers
    if (raw?.data && Array.isArray(raw.data)) {
      return { history: raw.data, total: raw.total ?? raw.data.length };
    }

    if (raw?.results && Array.isArray(raw.results)) {
      return { history: raw.results, total: raw.total ?? raw.results.length };
    }

    // final fallback: empty
    return { history: [], total: 0 };
  }

  async updateSavedSearch(
    searchId: number,
    data: { custom_name?: string; is_favorite?: boolean },
  ): Promise<any> {
    return this.request<any>(
      `/api/v1/recruiter/cv-search/search-history/${searchId}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  async unlockCVProfile(
    resumeId: number,
    source: string = "search",
  ): Promise<CVUnlockResponse> {
    return this.request<CVUnlockResponse>(
      `/api/v1/recruiter/cv-search/unlock/${resumeId}?source=${source}`,
      { method: "POST" },
      true,
      true,
    );
  }

  // Unlock an intro (No-CV) candidate. Uses intro_cv_info_id (NOT resume_id)
  // and returns a flat contact/profile payload — there is no PDF/resume data.
  async unlockIntroProfile(
    introCvInfoId: number,
    source: string = "search",
  ): Promise<IntroUnlockResponse> {
    return this.request<IntroUnlockResponse>(
      `/api/v1/recruiter/cv-search/unlock-intro/${introCvInfoId}?source=${source}`,
      { method: "POST" },
      true,
      true,
    );
  }

  async bulkUnlockCVProfiles(
    resumeIds: number[],
    source: string = "search",
  ): Promise<CVBulkUnlockResponse> {
    return this.request<CVBulkUnlockResponse>(
      `/api/v1/recruiter/cv-search/bulk-unlock`,
      {
        method: "POST",
        body: JSON.stringify({ resume_ids: resumeIds, source }),
      },
      true,
      true,
    );
  }

  async downloadUnlockedResume(
    resumeId: number,
    downloadType: string = "url",
    forceDownload: boolean = false,
  ): Promise<any> {
    return this.request<any>(
      `/api/v1/recruiter/cv-search/download/${resumeId}?download_type=${downloadType}&force_download=${forceDownload}`,
      { method: "GET" },
      true,
      true,
    );
  }

  async getUnlockedProfiles(
    includeExpired: boolean = false,
    page: number = 1,
    pageSize: number = 50,
  ): Promise<UnlockedProfilesResponse> {
    return this.request<UnlockedProfilesResponse>(
      `/api/v1/recruiter/cv-search/unlocked?include_expired=${includeExpired}&page=${page}&page_size=${pageSize}`,
      { method: "GET" },
      true,
      true,
    );
  }

  async getAccessLogs(
    page: number = 1,
    pageSize: number = 50,
  ): Promise<AccessLogsResponse> {
    return this.request<AccessLogsResponse>(
      `/api/v1/recruiter/cv-search/access-logs?page=${page}&page_size=${pageSize}`,
      { method: "GET" },
      true,
      true,
    );
  }

  async getCVCreditsStatus(): Promise<CVCreditsStatus> {
    return this.request<CVCreditsStatus>(
      `/api/v1/recruiter/cv-search/credits`,
      { method: "GET" },
      true,
      true,
    );
  }

  // ===== BUCKET MANAGEMENT APIs =====

  // Create a new bucket
  async createBucket(data: {
    name: string;
    description?: string;
    color?: string;
    icon?: string;
    display_order?: number;
  }): Promise<BucketWithStats> {
    return this.request<BucketWithStats>(
      `/api/v1/recruiter/buckets`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  // List all buckets
  async listBuckets(params?: {
    include_archived?: boolean;
    sort_by?: string;
    order?: string;
  }): Promise<BucketListResponse> {
    const query = new URLSearchParams();
    if (params?.include_archived !== undefined)
      query.append("include_archived", String(params.include_archived));
    if (params?.sort_by) query.append("sort_by", params.sort_by);
    if (params?.order) query.append("order", params.order);

    return this.request<BucketListResponse>(
      `/api/v1/recruiter/buckets?${query}`,
      { method: "GET" },
      true,
      true,
    );
  }

  // Search buckets
  async searchBuckets(params?: {
    query?: string;
    rating?: number;
    status?: string;
    include_archived?: boolean;
  }): Promise<BucketListResponse> {
    const queryParams = new URLSearchParams();
    if (params?.query) queryParams.append("query", params.query);
    if (params?.rating) queryParams.append("rating", String(params.rating));
    if (params?.status) queryParams.append("status", params.status);
    if (params?.include_archived !== undefined)
      queryParams.append("include_archived", String(params.include_archived));

    return this.request<BucketListResponse>(
      `/api/v1/recruiter/buckets/search?${queryParams}`,
      { method: "GET" },
      true,
      true,
    );
  }

  // Get buckets containing a specific resume
  async getResumeBucketInfo(resumeId: number): Promise<ResumeBucketInfo[]> {
    return this.request<ResumeBucketInfo[]>(
      `/api/v1/recruiter/buckets/resumes/${resumeId}/buckets`,
      { method: "GET" },
      true,
      true,
    );
  }

  // Get a single bucket
  async getBucket(bucketId: number): Promise<BucketWithStats> {
    return this.request<BucketWithStats>(
      `/api/v1/recruiter/buckets/${bucketId}`,
      { method: "GET" },
      true,
      true,
    );
  }

  // Update bucket metadata
  async updateBucket(
    bucketId: number,
    data: {
      name?: string;
      description?: string;
      color?: string;
      icon?: string;
      display_order?: number;
      is_archived?: boolean;
    },
  ): Promise<Bucket> {
    return this.request<Bucket>(
      `/api/v1/recruiter/buckets/${bucketId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  // Delete a bucket
  async deleteBucket(bucketId: number): Promise<void> {
    return this.request<void>(
      `/api/v1/recruiter/buckets/${bucketId}`,
      { method: "DELETE" },
      true,
      true,
    );
  }

  // Add resumes to bucket
  async addResumesToBucket(
    bucketId: number,
    data: AddResumesToBucketRequest,
  ): Promise<AddResumesToBucketResponse> {
    return this.request<AddResumesToBucketResponse>(
      `/api/v1/recruiter/buckets/${bucketId}/resumes`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  // List bucket resumes
  async listBucketResumes(
    bucketId: number,
    params?: {
      page?: number;
      per_page?: number;
      sort_by?: string;
      order?: string;
      rating?: number;
      status?: string;
    },
  ): Promise<any> {
    const query = new URLSearchParams();
    if (params?.page) query.append("page", String(params.page));
    if (params?.per_page) query.append("per_page", String(params.per_page));
    if (params?.sort_by) query.append("sort_by", params.sort_by);
    if (params?.order) query.append("order", params.order);
    if (params?.rating) query.append("rating", String(params.rating));
    if (params?.status) query.append("status", params.status);

    return this.request<any>(
      `/api/v1/recruiter/buckets/${bucketId}/resumes?${query}`,
      { method: "GET" },
      true,
      true,
    );
  }

  // Update bucket item
  async updateBucketItem(
    bucketId: number,
    itemId: number,
    data: {
      notes?: string;
      rating?: number;
      status?: string;
      display_order?: number;
    },
  ): Promise<BucketItem> {
    return this.request<BucketItem>(
      `/api/v1/recruiter/buckets/${bucketId}/resumes/${itemId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  // Remove bucket item
  async removeBucketItem(bucketId: number, itemId: number): Promise<void> {
    return this.request<void>(
      `/api/v1/recruiter/buckets/${bucketId}/resumes/${itemId}`,
      { method: "DELETE" },
      true,
      true,
    );
  }

  // Bulk remove resumes
  async bulkRemoveBucketResumes(
    bucketId: number,
    itemIds: number[],
  ): Promise<AddResumesToBucketResponse> {
    return this.request<AddResumesToBucketResponse>(
      `/api/v1/recruiter/buckets/${bucketId}/resumes/bulk-remove`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item_ids: itemIds }),
      },
      true,
      true,
    );
  }

  // Move resumes between buckets
  async moveResumesBetweenBuckets(data: {
    from_bucket_id: number;
    to_bucket_id: number;
    item_ids: number[];
    keep_in_source?: boolean;
  }): Promise<AddResumesToBucketResponse> {
    return this.request<AddResumesToBucketResponse>(
      `/api/v1/recruiter/buckets/move-resumes`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      },
      true,
      true,
    );
  }

  // Reorder bucket items
  async reorderBucketItems(
    bucketId: number,
    itemOrders: { item_id: number; display_order: number }[],
  ): Promise<any> {
    return this.request<any>(
      `/api/v1/recruiter/buckets/${bucketId}/resumes/reorder`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item_orders: itemOrders }),
      },
      true,
      true,
    );
  }

  // Get bucket activity logs
  async getBucketActivity(
    bucketId: number,
    limit: number = 100,
  ): Promise<BucketActivityLog[]> {
    return this.request<BucketActivityLog[]>(
      `/api/v1/recruiter/buckets/${bucketId}/activity?limit=${limit}`,
      { method: "GET" },
      true,
      true,
    );
  }

  // ===== BULK DOWNLOAD APIs =====

  // Prepare bulk resume download for a job
  async prepareBulkDownload(jobId: number): Promise<BulkDownloadTaskResponse> {
    return this.request<BulkDownloadTaskResponse>(
      `/api/v1/recruiters/jobs/${jobId}/resumes/prepare-bulk-download`,
      { method: "POST" },
      true,
      true,
    );
  }

  // Get task status
  async getTaskStatus(taskId: string): Promise<TaskStatusResponse> {
    return this.request<TaskStatusResponse>(
      `/api/v1/recruiters/jobs/tasks/${taskId}/status`,
      { method: "GET" },
      true,
      true,
    );
  }

  // ===== BUCKET BULK DOWNLOAD APIs =====

  // Get bucket download preview
  async getBucketDownloadPreview(bucketId: number): Promise<any> {
    return this.request<any>(
      `/api/v1/recruiter/buckets/${bucketId}/resumes/download-preview`,
      { method: "GET" },
      true,
      true,
    );
  }

  // Prepare bucket bulk download
  async prepareBucketBulkDownload(
    bucketId: number,
    includeLocked: boolean = false,
  ): Promise<any> {
    return this.request<any>(
      `/api/v1/recruiter/buckets/${bucketId}/resumes/prepare-bulk-download`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ include_locked: includeLocked }),
      },
      true,
      true,
    );
  }

  // Get bucket task status
  async getBucketTaskStatus(taskId: string): Promise<TaskStatusResponse> {
    return this.request<TaskStatusResponse>(
      `/api/v1/recruiter/buckets/tasks/${taskId}/status`,
      { method: "GET" },
      true,
      true,
    );
  }
}

// Resume Metadata types for parsed resume
export interface ResumeMetadata {
  data: {
    skills: ResumeSkill[];
    education: ResumeEducation[];
    experience: ResumeExperience[];
    languages: ResumeLanguage[];
    personal_details: ResumePersonalDetails;
  };
  success: boolean;
  error: string | null;
}

export interface ResumeSkill {
  name: string;
  proficiency: string | null;
}

export interface ResumePersonalDetails {
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  country_code?: string | null;
  postal_code: string | null;
  street_number?: string | null;
  full_address?: string | null;
  gender?: string | null;
  professional_title: string | null;
  profile_description: string | null;
}

export interface ResumeExperience {
  title: string;
  company: string;
  duration?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  description: string | null;
  location: string | null;
}

export interface ResumeEducation {
  degree: string;
  institution: string;
  year?: string | null;
  grade?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  graduation_date?: string | null;
  field_of_study: string | null;
  gpa?: string | null;
}

export interface ResumeLanguage {
  name: string;
  proficiency: string | null;
}

export const api = new ApiClient();

// Add CV Search types to imports if not already there
import type {
  CVSearchResponse,
  CVUnlockResponse,
  IntroUnlockResponse,
  CVBulkUnlockResponse,
  UnlockedProfilesResponse,
  AccessLogsResponse,
  CVCreditsStatus,
  Bucket,
  BucketWithStats,
  BucketListResponse,
  BucketItem,
  ResumeBucketInfo,
  AddResumesToBucketRequest,
  AddResumesToBucketResponse,
  BucketActivityLog,
  BulkDownloadTaskResponse,
  TaskStatusResponse,
  TopEmployersResponse,
} from "@/types/api";
