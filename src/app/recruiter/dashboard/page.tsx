"use client";

import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import {
  Job,
  Application,
  JobApplicationsResponse,
  ApplicationDetailResponse,
  KycStatus,
  RecruiterDashboardAnalytics,
  SubscriptionDashboard as SubscriptionDashboardType,
} from "@/types/api";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import CompanyGallerySection from "@/components/CompanyGallerySection";
import RecruiterGalleryEventsSection from "@/components/RecruiterGalleryEventsSection";
import RecruiterProfileEdit from "./profile/page";
import KYCVerification from "@/components/recruiter/KYCVerification";
import PricingPlans from "@/components/recruiter/PricingPlans";
import SubscriptionDashboard from "@/components/recruiter/SubscriptionDashboard";
import JobCreationPage from "@/components/recruiter/CreateJob";

// Import separated components
import {
  RecruiterSidebar,
  DashboardStats,
  JobManagement,
  ATSApplications,
  ApplicationDetailModal,
  JOB_FORM_INITIAL,
  CVSearchPage,
  BucketsPage,
} from "@/components/recruiter";
import JobsTable from "@/components/recruiter/JobsTable";
import TeamPage from "@/components/recruiter/TeamPage";
import { teamApi } from "@/lib/teamApi";
import { TAB_PERMISSION } from "@/components/recruiter/RecruiterSidebar";
import type { ApplicationsMeta } from "@/components/recruiter/ATSApplications";
import type {
  DashboardTab,
  JobFormState,
  JobManagementTab,
} from "@/components/recruiter";
import { ArrowRight, Clock, Shield, Search, Bell, Plus, Mail, Briefcase } from "lucide-react";
import {
  recruiterNeedsVerification,
  recruiterNeedsRevalidation,
} from "@/lib/recruiterVerification";
import { Button } from "@/components/ui";
import { applicationStatusLabel } from "@/lib/applicationStatus";
import AppPromoCard from "@/components/mobile-app/AppPromoCard";
import PipelinePage from "@/components/recruiter/ats/PipelinePage";
import InterviewsPage from "@/components/recruiter/ats/InterviewsPage";
import HiringHome from "@/components/recruiter/ats/HiringHome";
import ReminderAlert from "@/components/recruiter/ats/ReminderAlert";
import ReportsPage from "@/components/recruiter/ats/ReportsPage";
import OffersPage from "@/components/recruiter/offers/OffersPage";
import RequestsPage from "@/components/recruiter/requests/RequestsPage";
import OrgPage from "@/components/recruiter/org/OrgPage";
import CandidatesPage from "@/components/recruiter/ats/CandidatesPage";
import { atsApi } from "@/lib/atsApi";

interface JobFilters {
  is_active?: boolean | null;
  status?: string;
  posted_date_from?: string;
  posted_date_to?: string;
  application_deadline_from?: string;
  application_deadline_to?: string;
  search_keyword?: string;
}

export default function RecruiterDashboard() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-gray-200 border-t-primary-blue" />
        </div>
      }
    >
      <RecruiterDashboardInner />
    </Suspense>
  );
}

function RecruiterDashboardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    recruiter,
    logout,
    isAuthenticated,
    loading: authLoading,
    can,
    teamsEnabled,
    actor,
    isTeamMember,
    signInWithTokens,
  } = useRecruiterAuth();

  const toast = useToast();
  const [activeTab, setActiveTab] = useState<DashboardTab>("stats");
  // The hiring pipeline (ATS) shows only when the backend has it switched on.
  const [atsEnabled, setAtsEnabled] = useState(false);

  // Team members only get the tabs their permissions allow.
  const tabAllowed = useCallback(
    (tab: DashboardTab) => {
      if (tab === "team" && !teamsEnabled) return false;
      if ((tab === "pipeline" || tab === "interviews" || tab === "offers" || tab === "candidates" || tab === "hiring" || tab === "reports") && !atsEnabled) return false;
      if (tab === "requests")
        return atsEnabled && (can("requisitions.create") || can("requisitions.view") || can("requisitions.manage"));
      if (tab === "organisation") return atsEnabled && teamsEnabled;
      const perm = TAB_PERMISSION[tab];
      return !perm || can(perm);
    },
    [can, teamsEnabled, atsEnabled],
  );
  useEffect(() => {
    if (!recruiter) return;
    if ((activeTab as string) === "editJob") return;
    if (!tabAllowed(activeTab)) {
      const first = (["stats", "jobs", "cvSearch", "buckets"] as DashboardTab[]).find(tabAllowed);
      setActiveTab(first ?? "team");
    }
  }, [recruiter, activeTab, tabAllowed]);
  const [kycStatus, setKycStatus] = useState<KycStatus | null>(null);
  const [jobSubscription, setJobSubscription] =
    useState<SubscriptionDashboardType | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalJobs, setTotalJobs] = useState(0);
  const jobsPerPage = 15;
  const [applications, setApplications] = useState<Application[]>([]);
  const [applicationsMeta, setApplicationsMeta] =
    useState<ApplicationsMeta | null>(null);
  const [dashboardStats, setDashboardStats] =
    useState<RecruiterDashboardAnalytics | null>(null);

  // Loading states
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [loadingApps, setLoadingApps] = useState(false);
  const [loadingStats, setLoadingStats] = useState(false);

  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [jobFilters, setJobFilters] = useState<JobFilters>({});

  // Detail Modal State
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [selectedApplicationDetail, setSelectedApplicationDetail] =
    useState<ApplicationDetailResponse | null>(null);
  const [loadingApplicationDetail, setLoadingApplicationDetail] =
    useState(false);

  // Create Job State
  const [creatingJob, setCreatingJob] = useState(false);
  const [jobForm, setJobForm] = useState<JobFormState>(() => ({
    ...JOB_FORM_INITIAL,
  }));

  // Edit Job State
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [loadingJobDetails, setLoadingJobDetails] = useState(false);

  // Delete Job State
  const [deleteJobId, setDeleteJobId] = useState<number | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Job Management View State
  const [jobManagementView, setJobManagementView] =
    useState<JobManagementTab>("manage");

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push("/");
    }
  }, [isAuthenticated, authLoading, router]);

  // Fetch KYC status on mount
  // Job-plan usage (slots remaining) — used to proactively gate job creation. Best-effort:
  // if this fails, the form still works and the backend 403 is the backstop.
  const refreshJobSubscription = useCallback(async () => {
    if (!can("billing.view")) return;
    try {
      const data = await api.getSubscriptionDashboard();
      setJobSubscription(data);
    } catch (error) {
      console.debug("Failed to load job subscription:", error);
    }
  }, [can]);

  useEffect(() => {
    const fetchKycStatus = async () => {
      try {
        const status = await api.getKycStatus();
        setKycStatus(status);

        // If KYC is not approved, redirect to KYC tab
        if (status.kyc_status !== "approved") {
          setActiveTab(tabAllowed("kyc") ? "kyc" : "team");
          return;
        }

        // KYC approved — load job-plan usage for the create-job gate.
        refreshJobSubscription();
        const ats = await atsApi.isEnabled();
        setAtsEnabled(ats);

        // KYC approved — honor ?tab=… deep link (e.g. after Paddle redirect).
        const requested = searchParams?.get("tab");
        const allowed: DashboardTab[] = [
          "stats",
          "hiring",
          "reports",
          "ats",
          "pipeline",
          "interviews",
          "offers",
          "requests",
          "organisation",
          "candidates",
          "gallery",
          "galleryEvents",
          "profile",
          "jobs",
          "kyc",
          "subscriptions",
          "pricing",
          "cvSearch",
          "buckets",
          "createJob",
          "team",
        ];
        if (
          requested &&
          (allowed as string[]).includes(requested) &&
          (requested === "pipeline" || requested === "interviews" || requested === "offers" || requested === "requests" || requested === "organisation" || requested === "candidates" || requested === "hiring"
            ? ats
            : requested === "reports"
            ? ats && tabAllowed("stats")
            : tabAllowed(requested as DashboardTab))
        ) {
          setActiveTab(requested as DashboardTab);
        }
      } catch (error) {
        console.error("Failed to fetch KYC status:", error);
      }
    };

    if (isAuthenticated) {
      fetchKycStatus();
    }
  }, [isAuthenticated, searchParams, refreshJobSubscription, tabAllowed]);

  useEffect(() => {
    if (activeTab === "ats" || selectedJobId) {
      if (jobs.length > 0 && !selectedJobId) {
        setSelectedJobId(jobs[0].id);
      }
    }
  }, [activeTab, jobs, selectedJobId]);

  useEffect(() => {
    if (selectedJobId) {
      fetchApplications(selectedJobId, statusFilter);
    }
  }, [selectedJobId, statusFilter]);

  const fetchJobs = useCallback(
    async (page: number = 1, filters?: typeof jobFilters) => {
      setLoadingJobs(true);
      try {
        const params = new URLSearchParams({
          page: page.toString(),
          limit: jobsPerPage.toString(),
        });

        // Apply filters if provided
        const currentFilters = filters || jobFilters;
        if (
          currentFilters.is_active !== undefined &&
          currentFilters.is_active !== null
        ) {
          params.append("is_active", currentFilters.is_active.toString());
        }
        if (currentFilters.status) {
          params.append("status", currentFilters.status);
        }
        if (currentFilters.posted_date_from) {
          params.append("posted_date_from", currentFilters.posted_date_from);
        }
        if (currentFilters.posted_date_to) {
          params.append("posted_date_to", currentFilters.posted_date_to);
        }
        if (currentFilters.application_deadline_from) {
          params.append(
            "application_deadline_from",
            currentFilters.application_deadline_from,
          );
        }
        if (currentFilters.application_deadline_to) {
          params.append(
            "application_deadline_to",
            currentFilters.application_deadline_to,
          );
        }
        if (currentFilters.search_keyword) {
          params.append("search_keyword", currentFilters.search_keyword);
        }

        const response = await api.getMyJobPostings(params);

        // Handle new nested response structure
        const jobList = response.data?.jobs || [];
        const pagination = response.data?.pagination || {};

        setJobs(jobList);
        setTotalPages(pagination.total_pages);
        setTotalJobs(pagination.total || jobList.length);
        setCurrentPage(pagination.page || page);
      } catch (error) {
        console.error("Failed to fetch jobs:", error);
        toast?.error("Failed to load jobs");
      } finally {
        setLoadingJobs(false);
      }
    },
    [toast, jobsPerPage],
  );

  const fetchDashboardStats = useCallback(async () => {
    // Team members without analytics access don't get company stats.
    if (!can("analytics.view")) return;
    setLoadingStats(true);
    try {
      const analytics = await api.getRecruiterDashboardAnalytics();
      if (analytics.success) {
        setDashboardStats(analytics);
      }
    } catch (error) {
      console.error("Failed to fetch dashboard analytics:", error);
    } finally {
      setLoadingStats(false);
    }
  }, [can]);

  const fetchRecentApplications = useCallback(async () => {
    if (jobs.length === 0) return;
    try {
      // Fetch applications from the first job to show in onboarding status
      const response = await api.getJobApplications(jobs[0].id);
      if (response.success && response.applications) {
        setApplications(response.applications.slice(0, 6));
      }
    } catch (error) {
      console.debug("Failed to fetch recent applications:", error);
    }
  }, [jobs]);

  useEffect(() => {
    fetchJobs(1, jobFilters);
  }, []); // Only run on mount

  // Stats wait for the signed-in actor: before it loads, can() can't tell a
  // team member without analytics access from the owner.
  const actorKey = recruiter ? `${recruiter.id}:${recruiter.actor?.member_id ?? "owner"}` : null;
  useEffect(() => {
    if (actorKey) fetchDashboardStats();
  }, [actorKey, fetchDashboardStats]);

  useEffect(() => {
    if (jobs.length > 0) {
      fetchRecentApplications();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobs]);

  const handleJobFormChange = (
    event: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >,
  ) => {
    const element = event.target as
      | HTMLInputElement
      | HTMLTextAreaElement
      | HTMLSelectElement;
    const { name, value } = element;
    const nextValue =
      element instanceof HTMLInputElement && element.type === "checkbox"
        ? element.checked
        : value;
    setJobForm((prev) => ({
      ...prev,
      [name]: nextValue,
    }));
  };

  const fetchApplications = async (jobId: number, status?: string) => {
    setLoadingApps(true);
    setApplications([]);
    setApplicationsMeta(null);
    try {
      // The endpoint is paginated. Pull every accessible page so the client-side sort/filter
      // controls operate over the full (plan-limited) candidate set.
      const all: Application[] = [];
      const limit = 100;
      let page = 1;
      const MAX_PAGES = 25; // safety cap (≈2500 applicants)
      while (page <= MAX_PAGES) {
        const response: JobApplicationsResponse = await api.getJobApplications(
          jobId,
          status,
          page,
          limit,
        );
        if (response.success && response.applications) {
          all.push(...response.applications);
        }
        // Capture the plan-cap metadata from the first page (drives the upgrade banner).
        if (page === 1) {
          setApplicationsMeta({
            total_applicants: response.total_applicants,
            accessible_applicants: response.accessible_applicants,
            locked_applicants: response.locked_applicants,
            applicants_per_job: response.applicants_per_job,
            is_capped: response.is_capped,
          });
        }
        if (!response.pagination?.has_next) break;
        page += 1;
      }
      setApplications(all);
    } catch (error) {
      console.error("Failed to fetch applications:", error);
    } finally {
      setLoadingApps(false);
    }
  };

  const [resendingVerification, setResendingVerification] = useState(false);
  const handleResendVerification = async () => {
    if (resendingVerification || !recruiter?.email) return;
    setResendingVerification(true);
    try {
      await api.resendRecruiterVerification(recruiter.email);
      toast.success("Verification email sent. Please check your inbox.");
    } catch (error: unknown) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not send the verification email. Please try again.",
      );
    } finally {
      setResendingVerification(false);
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();

    // Backstop: an unverified recruiter cannot post jobs (covers the
    // JobManagement → JobModal quick-create path, which routes through here).
    if (recruiterNeedsVerification(recruiter)) {
      toast.error("Please verify your email before posting a job.");
      return;
    }

    // Backstop: profile edits put the account into re-verification (is_verified=false) and/or
    // KYC may not permit posting (can_post_jobs=false). Block until revalidated via support.
    if (recruiterNeedsRevalidation(recruiter, kycStatus?.can_post_jobs)) {
      toast.error(
        "Your profile is pending re-verification. Please contact support to revalidate your updates.",
      );
      return;
    }

    const title = jobForm.title.trim();
    const country = jobForm.country.trim();
    const state = jobForm.state.trim();
    const city = jobForm.city.trim();
    const description = jobForm.description.trim();

    if (!title || !country || !state || !city || !description) {
      toast.error("Title, country, state, city, and description are required");
      return;
    }

    const parseList = (value: string) =>
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

    setCreatingJob(true);
    try {
      await api.createJob({
        title,
        country,
        state,
        city,
        company_name:
          recruiter?.company_name || recruiter?.display_name || "My Company",
        job_type: jobForm.job_type,
        experience_level: jobForm.experience_level,
        description,
        requirements:
          jobForm.requirements.trim() || "Requirements not provided.",
        responsibilities:
          jobForm.responsibilities.trim() || "Responsibilities not provided.",
        // Empty means not disclosed. Never 0, which would show as a salary of 0.
        salary_min: jobForm.salary_min ? Number(jobForm.salary_min) : null,
        salary_max: jobForm.salary_max ? Number(jobForm.salary_max) : null,
        salary_currency: jobForm.salary_currency,
        salary_type: jobForm.salary_type,
        is_remote: jobForm.is_remote,
        required_skills: parseList(jobForm.required_skills),
        preferred_skills: parseList(jobForm.preferred_skills),
        categories: parseList(jobForm.categories),
      });
      await fetchJobs();
      setJobForm({ ...JOB_FORM_INITIAL });
      toast.success("Job posted successfully!");
    } catch (error: unknown) {
      if (error instanceof Error) {
        toast.error(error.message || "Failed to create job");
      } else {
        toast.error("Failed to create job");
      }
    } finally {
      setCreatingJob(false);
    }
  };

  const handleEditJob = async (job: Job) => {
    setLoadingJobDetails(true);
    try {
      const response = await api.getJobPostingDetails(job.id);
      if (response.success && response.job) {
        setEditingJob(response.job);
      } else {
        // Fallback to passed job data if API fails
        setEditingJob(job);
      }
      setActiveTab("editJob" as any);
    } catch (error) {
      console.error("Failed to fetch job details:", error);
      // Fallback to passed job data if API fails
      setEditingJob(job);
      setActiveTab("editJob" as any);
      toast.error("Failed to load latest job details, using cached data");
    } finally {
      setLoadingJobDetails(false);
    }
  };

  const handleDeleteJob = async () => {
    if (!deleteJobId) return;

    setDeleteLoading(true);
    try {
      await api.deleteJob(deleteJobId, false);
      await fetchJobs();
      toast.success("Job deactivated successfully");
      setDeleteJobId(null);
      if (selectedJobId === deleteJobId) {
        setSelectedJobId(null);
      }
    } catch {
      toast.error("Failed to delete job");
    } finally {
      setDeleteLoading(false);
    }
  };

  // Activate/deactivate a job via the dedicated endpoints (replaces the is_active PUT).
  // Surfaces the backend 403 limit / not-approved messages clearly.
  const handleToggleJobActive = async (jobId: number, activate: boolean) => {
    try {
      if (activate) await api.activateJob(jobId);
      else await api.deactivateJob(jobId);
      await fetchJobs();
      refreshJobSubscription();
      toast.success(activate ? "Job activated and published" : "Job deactivated");
    } catch (error: unknown) {
      const err = error as { status?: number; message?: string };
      if (err?.status === 403) {
        toast.error(
          err.message ||
            "Active job limit reached for your plan. Deactivate another job or upgrade your plan.",
        );
      } else {
        toast.error(err?.message || "Failed to update job status");
      }
    }
  };

  const handleUpdateStatus = async (appId: number, newStatus: string) => {
    try {
      await api.updateApplicationStatus(appId, newStatus);
      setApplications((prev) =>
        prev.map((app) =>
          app.id === appId
            ? { ...app, status: newStatus as Application["status"] }
            : app,
        ),
      );
      // Update the detail modal if it's showing this application
      if (selectedApplicationDetail?.application.id === appId) {
        setSelectedApplicationDetail((prev) =>
          prev
            ? {
              ...prev,
              application: {
                ...prev.application,
                status: newStatus as Application["status"],
              },
            }
            : null,
        );
      }
      toast.success(`Status updated to ${applicationStatusLabel(newStatus)}`);
    } catch (error: unknown) {
      if (error instanceof Error) {
        toast.error(error.message || "Failed to update status");
      } else {
        toast.error("Failed to update status");
      }
    }
  };

  const handleViewApplications = (jobId: number) => {
    setSelectedJobId(jobId);
    setActiveTab(atsEnabled ? "pipeline" : "ats");
  };

  const handlePageChange = (page: number) => {
    fetchJobs(page, jobFilters);
  };

  const handleFiltersChange = (newFilters: JobFilters) => {
    setJobFilters(newFilters);
    setCurrentPage(1); // Reset to first page when filters change
    fetchJobs(1, newFilters); // Apply filters immediately
  };

  const handleViewApplicationDetail = async (app: Application) => {
    setIsDetailModalOpen(true);
    setLoadingApplicationDetail(true);
    try {
      const details = await api.getApplicationDetails(app.id);
      setSelectedApplicationDetail(details);
    } catch (error) {
      toast.error(`Failed to load application details ${error}`);
      setIsDetailModalOpen(false);
    } finally {
      setLoadingApplicationDetail(false);
    }
  };

  // Notification links: ?tab=ats&job=12&application=345[&company=7]. A team
  // member working for several companies switches to the link's company
  // first (the same link then reloads there), then the applicant opens with
  // its team notes.
  const deepLinkHandled = useRef<string | null>(null);
  useEffect(() => {
    if (!recruiter || !searchParams) return;
    const job = Number(searchParams.get("job")) || null;
    const applicationId = Number(searchParams.get("application")) || null;
    const company = Number(searchParams.get("company")) || null;
    const key = searchParams.toString();
    if ((!job && !applicationId && !company) || deepLinkHandled.current === key) return;
    deepLinkHandled.current = key;
    (async () => {
      if (company && isTeamMember && actor?.company_id && actor.company_id !== company) {
        const memberships = await teamApi.myCompanies().catch(() => []);
        const target = memberships.find((m) => m.company_id === company && m.status === "active");
        if (!target) {
          toast.error("You no longer have access to that company.");
          return;
        }
        try {
          const s = await teamApi.switchCompany(target.member_id);
          await signInWithTokens(s.access_token, s.refresh_token);
          window.location.replace(window.location.pathname + window.location.search);
        } catch {
          toast.error("Couldn't switch to that company.");
        }
        return;
      }
      if (job) setSelectedJobId(job);
      // Pipeline links open the candidate in the pipeline's own panel (PipelinePage).
      if (applicationId && searchParams.get("tab") !== "pipeline") {
        handleViewApplicationDetail({ id: applicationId } as Application);
      }
    })();
  }, [recruiter, searchParams, actor, isTeamMember]);

  // Proactively block job creation when the plan's active-job slots are exhausted.
  // Only blocks when we have a loaded subscription that says so — otherwise let the form
  // through and rely on the backend 403 (avoids false-blocking on missing/partial data).
  const jobSub = jobSubscription?.job_subscription;
  const jobLimitReached =
    !!jobSubscription &&
    !!jobSub &&
    (jobSub.can_post_jobs === false ||
      (jobSub.plan_config?.job_post_limit != null &&
        (jobSub.jobs_remaining ?? 1) <= 0));

  return (
    <div
      className="min-h-screen flex flex-col md:flex-row transition-colors duration-300 bg-[#F9FAFC] dark:bg-[#121111]"
      data-hides-app-bar={
        ["kyc", "createJob", "editJob"].includes(activeTab) ? "" : undefined
      }
    >
      {/* Sidebar */}
      <RecruiterSidebar
        recruiter={recruiter}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onLogout={logout}
        kycStatus={kycStatus}
        atsEnabled={atsEnabled}
      />

      {/* Main Content */}
      <main className="flex-1 w-full min-w-0 p-4 md:p-5 overflow-x-hidden">
        {/* Dashboard Header */}

        {/* KYC Verification Warning Banner */}
        {kycStatus &&
          kycStatus.kyc_status !== "approved" &&
          activeTab !== "kyc" && (
            <div className="mb-6 bg-yellow-50 dark:bg-yellow-900/30 border border-yellow-200 dark:border-yellow-700 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <Shield className="w-5 h-5 text-yellow-600 dark:text-yellow-400 mt-0.5 flex-shrink-0" />
                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-yellow-800 dark:text-yellow-200 mb-1">
                    KYC Verification Required
                  </h3>
                  <p className="text-sm text-yellow-700 dark:text-yellow-300 mb-3">
                    Please complete your KYC verification to access all
                    dashboard features and start posting jobs.
                    {kycStatus.kyc_status === "pending_review" &&
                      " Your documents are currently under review."}
                    {kycStatus.kyc_status === "rejected" &&
                      " Your previous submission was rejected. Please review and resubmit."}
                  </p>
                  <button
                    onClick={() => setActiveTab("kyc")}
                    className="text-sm font-medium text-yellow-800 dark:text-yellow-200 hover:text-yellow-900 dark:hover:text-yellow-100 underline"
                  >
                    Complete KYC Verification →
                  </button>
                </div>
              </div>
            </div>
          )}

        {activeTab === "stats" && (
          <>
            {kycStatus?.kyc_status === "approved" ? (
              <>
                <DashboardStats stats={dashboardStats} loading={loadingStats} />

                <AppPromoCard app="previewcv" from="dashboard" className="mt-4" />

                {/* Recent Job Posting and Onboarding Status */}
                <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-2">
                  {/* Recent Job Posting Column */}
                  <div className="lg:col-span-3 flex flex-col gap-4">
                    <div className="flex items-end justify-between">
                      <div>
                        <h2 className="text-xl font-medium text-gray-900 dark:text-gray-100 ">
                          Recent Job Posting
                        </h2>
                      </div>
                      <button
                        onClick={() => setActiveTab("createJob")}
                        className="flex items-center gap-2 px-4 py-2.5 bg-primary-blue hover:bg-primary-blue-hover text-white rounded-lg font-medium transition-colors shadow-sm text-sm"
                      >
                        <Plus className="w-4 h-4" />
                        Create New Job
                      </button>
                    </div>

                    <JobsTable
                      jobs={jobs.slice(0, 8)}
                      loadingJobs={loadingJobs}
                      currentPage={1}
                      totalPages={1}
                      onPageChange={() => { }}
                      onEditJob={handleEditJob}
                      onDeleteJob={(jobId) => setDeleteJobId(jobId)}
                      onViewApplications={handleViewApplications}
                      onToggleActive={handleToggleJobActive}
                      canEdit={can("jobs.edit")}
                      canManage={can("jobs.manage")}
                    />
                  </div>

                  {/* Help Guide - Takes 1 column */}
                  {/* <div className="flex flex-col h-full mt-4">
                    <h2 className="text-xl font-medium text-gray-900 dark:text-gray-100 mb-6">
                      Help Guide
                    </h2>
                    <div className="bg-white dark:bg-[#282727] rounded-xl border border-[#E1E8F1] dark:border-gray-700  flex-1">
                      <div className="divide-y divide-gray-100 dark:divide-gray-700">
                        {applications.slice(0, 6).length > 0
                          ? applications.slice(0, 6).map((app) => (
                              <div
                                key={app.id}
                                className="flex items-center gap-4 p-3 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors cursor-pointer group first:rounded-t-2xl last:rounded-b-2xl"
                                onClick={() => handleViewApplicationDetail(app)}
                              >
                                <div className="w-10 h-10 rounded-full bg-[#2F4269] flex items-center justify-center text-white font-bold text-sm shadow-sm flex-shrink-0">
                                  {app.candidate_name
                                    ?.substring(0, 2)
                                    .toUpperCase() || "JD"}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="font-bold text-gray-900 dark:text-gray-100 truncate text-[15px]">
                                    {app.candidate_name || "John Deo"}
                                  </div>
                                  <div className="text-xs text-[#60768D] dark:text-gray-400 font-medium mt-0.5">
                                    Application Review
                                  </div>
                                </div>
                                <div className="w-10 h-10 rounded-full border border-gray-200 dark:border-gray-700 flex items-center justify-center bg-white dark:bg-[#282727] group-hover:bg-gray-50 dark:group-hover:bg-gray-700 transition-colors">
                                  <Clock className="w-5 h-5 text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-300 stroke-1" />
                                </div>
                              </div>
                            ))
                          : // Fallback mock items
                            [1, 2, 3, 4, 5, 6].map((i) => (
                              <div
                                key={i}
                                className="flex items-center gap-4 p-4 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors cursor-pointer group first:rounded-t-2xl last:rounded-b-2xl"
                              >
                                <div className="w-12 h-12 rounded-full bg-[#2F4269] flex items-center justify-center text-white font-bold text-sm shadow-sm flex-shrink-0">
                                  JD
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="font-bold text-gray-900 dark:text-gray-100 truncate text-[15px]">
                                    John Deo
                                  </div>
                                  <div className="text-xs text-[#60768D] dark:text-gray-400 font-medium mt-0.5">
                                    Application Review
                                  </div>
                                </div>
                                <div className="w-10 h-10 rounded-full border border-gray-200 dark:border-gray-700 flex items-center justify-center bg-white dark:bg-[#282727] group-hover:bg-gray-50 dark:group-hover:bg-gray-700 transition-colors">
                                  <Clock className="w-5 h-5 text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-300 stroke-1" />
                                </div>
                              </div>
                            ))}
                      </div>
                      <div className="p-4 border-t border-gray-100 dark:border-gray-700"></div>
                    </div>
                  </div> */}
                </div>
              </>
            ) : (
              <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-12 text-center">
                <Shield className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <h3 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-2">
                  KYC Verification Required
                </h3>
                <p className="text-gray-600 dark:text-gray-400 mb-6 max-w-md mx-auto">
                  Complete your KYC verification to access dashboard features
                  and start managing jobs.
                </p>
                <button
                  onClick={() => setActiveTab("kyc")}
                  className="px-6 py-2 bg-primary-blue hover:bg-blue-700 text-white rounded-lg font-medium transition"
                >
                  Go to KYC Verification
                </button>
              </div>
            )}
          </>
        )}

        {activeTab === "jobs" && kycStatus?.kyc_status === "approved" && (
          <JobManagement
            jobs={jobs}
            loadingJobs={loadingJobs}
            jobForm={jobForm}
            creatingJob={creatingJob}
            totalJobs={totalJobs}
            currentPage={currentPage}
            totalPages={totalPages}
            filters={jobFilters}
            activeView={jobManagementView}
            onViewChange={setJobManagementView}
            onPageChange={handlePageChange}
            onFiltersChange={handleFiltersChange}
            onJobFormChange={handleJobFormChange}
            onCreateJob={handleCreateJob}
            onEditJob={handleEditJob}
            onDeleteJob={(jobId) => setDeleteJobId(jobId)}
            onViewApplications={handleViewApplications}
            onToggleActive={handleToggleJobActive}
                      canEdit={can("jobs.edit")}
                      canManage={can("jobs.manage")}
            onCreateNewJob={() => setActiveTab("createJob")}
          />
        )}

        {activeTab === "ats" && kycStatus?.kyc_status === "approved" && (
          <ATSApplications
            jobs={jobs}
            applications={applications}
            selectedJobId={selectedJobId}
            statusFilter={statusFilter}
            loadingApps={loadingApps}
            meta={applicationsMeta}
            onJobSelect={setSelectedJobId}
            onStatusFilterChange={setStatusFilter}
            onViewDetails={handleViewApplicationDetail}
            onUpdateStatus={handleUpdateStatus}
            onUpgrade={() => setActiveTab("pricing")}
            onRefresh={() => selectedJobId && fetchApplications(selectedJobId, statusFilter)}
          />
        )}

        {activeTab === "pipeline" && kycStatus?.kyc_status === "approved" && atsEnabled && (
          <PipelinePage
            jobs={jobs}
            initialJobId={selectedJobId}
            onOpenResume={(id) => handleViewApplicationDetail({ id } as Application)}
            onUpgrade={() => setActiveTab("pricing")}
          />
        )}

        {kycStatus?.kyc_status === "approved" && atsEnabled && (
          <ReminderAlert
            onOpen={(r) => (r.job_id ? handleViewApplications(r.job_id) : setActiveTab(r.requisition_id ? "requests" : "hiring"))}
          />
        )}
        {activeTab === "hiring" && kycStatus?.kyc_status === "approved" && atsEnabled && (
          <HiringHome onOpenJob={handleViewApplications} onOpenTab={(t) => setActiveTab(t)} />
        )}
        {activeTab === "reports" && kycStatus?.kyc_status === "approved" && atsEnabled && (
          <ReportsPage jobs={jobs.map((j) => ({ id: j.id, title: j.title }))} />
        )}
        {activeTab === "interviews" && kycStatus?.kyc_status === "approved" && atsEnabled && <InterviewsPage />}
        {activeTab === "offers" && kycStatus?.kyc_status === "approved" && atsEnabled && <OffersPage />}
        {activeTab === "requests" && kycStatus?.kyc_status === "approved" && atsEnabled && <RequestsPage />}
        {activeTab === "organisation" && kycStatus?.kyc_status === "approved" && atsEnabled && <OrgPage />}

        {activeTab === "candidates" && kycStatus?.kyc_status === "approved" && atsEnabled && (
          <CandidatesPage jobs={jobs} onOpenResume={(id) => handleViewApplicationDetail({ id } as Application)} />
        )}

        {activeTab === "gallery" &&
          kycStatus?.kyc_status === "approved" &&
          recruiter && (
            <CompanyGallerySection recruiter={recruiter} toast={toast} />
          )}

        {activeTab === "galleryEvents" &&
          kycStatus?.kyc_status === "approved" && (
            <RecruiterGalleryEventsSection
              recruiter={recruiter}
              toast={toast}
            />
          )}

        {activeTab === "profile" && <RecruiterProfileEdit />}

        {activeTab === "kyc" && <KYCVerification />}

        {activeTab === "cvSearch" && kycStatus?.kyc_status === "approved" && (
          <CVSearchPage onBuyCredits={() => setActiveTab("subscriptions")} />
        )}

        {activeTab === "buckets" && kycStatus?.kyc_status === "approved" && (
          <BucketsPage />
        )}

        {activeTab === "subscriptions" && (
          <SubscriptionDashboard
            onNavigateToPricing={() => setActiveTab("pricing")}
          />
        )}

        {activeTab === "createJob" &&
          (recruiterNeedsVerification(recruiter) ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-8 text-center dark:border-amber-700 dark:bg-amber-900/30">
              <Mail className="mx-auto mb-3 h-8 w-8 text-amber-600 dark:text-amber-400" />
              <h3 className="mb-1 text-base font-semibold text-amber-900 dark:text-amber-100">
                Verify your email to post jobs
              </h3>
              <p className="mx-auto mb-4 max-w-md text-sm text-amber-800 dark:text-amber-200">
                Your email address
                {recruiter?.email ? ` (${recruiter.email})` : ""} hasn&apos;t been
                verified yet. Please verify it to start posting jobs.
              </p>
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={resendingVerification}
                className="rounded-md bg-amber-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {resendingVerification
                  ? "Sending…"
                  : "Resend verification email"}
              </button>
            </div>
          ) : recruiterNeedsRevalidation(recruiter, kycStatus?.can_post_jobs) ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-8 text-center dark:border-amber-700 dark:bg-amber-900/30">
              <Shield className="mx-auto mb-3 h-8 w-8 text-amber-600 dark:text-amber-400" />
              <h3 className="mb-1 text-base font-semibold text-amber-900 dark:text-amber-100">
                Profile pending re-verification
              </h3>
              <p className="mx-auto max-w-md text-sm text-amber-800 dark:text-amber-200">
                Your account is under re-verification after recent profile
                changes, so job posting is paused. Please contact support to
                revalidate your updates.
              </p>
            </div>
          ) : jobLimitReached ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-8 text-center dark:border-amber-700 dark:bg-amber-900/30">
              <Briefcase className="mx-auto mb-3 h-8 w-8 text-amber-600 dark:text-amber-400" />
              <h3 className="mb-1 text-base font-semibold text-amber-900 dark:text-amber-100">
                You&apos;ve reached your job posting limit
              </h3>
              <p className="mx-auto mb-4 max-w-md text-sm text-amber-800 dark:text-amber-200">
                Your{" "}
                {jobSub?.plan_config?.name
                  ? `${jobSub.plan_config.name} plan`
                  : "current plan"}{" "}
                allows{" "}
                {jobSub?.plan_config?.job_post_limit ?? "a limited number of"}{" "}
                active job{jobSub?.plan_config?.job_post_limit === 1 ? "" : "s"}, and you
                have {jobSub?.jobs_remaining ?? 0} slot
                {(jobSub?.jobs_remaining ?? 0) === 1 ? "" : "s"} remaining.
                Deactivate an existing job to free a slot, or upgrade your plan to post more.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("jobs")}
                  className="rounded-md border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-700 dark:bg-transparent dark:text-amber-100"
                >
                  Manage jobs
                </button>
                {can("billing.manage") && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("pricing")}
                    className="rounded-md bg-amber-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-amber-700"
                  >
                    Upgrade plan
                  </button>
                )}
              </div>
            </div>
          ) : (
            <JobCreationPage
              onNavigateToPricing={() => setActiveTab("createJob")}
              onSuccess={() => {
                setActiveTab("jobs");
                fetchJobs();
                refreshJobSubscription();
              }}
            />
          ))}
        {activeTab === ("editJob" as any) && (
          <JobCreationPage
            jobToEdit={editingJob}
            onSuccess={() => {
              setActiveTab("jobs");
              fetchJobs();
            }}
          />
        )}
        {activeTab === "pricing" && <PricingPlans />}
        {activeTab === "team" && <TeamPage />}
      </main>

      {/* Application Detail Modal */}
      <ApplicationDetailModal
        applicationDetail={selectedApplicationDetail}
        isOpen={isDetailModalOpen}
        loading={loadingApplicationDetail}
        onClose={() => {
          setIsDetailModalOpen(false);
          setSelectedApplicationDetail(null);
        }}
      />


      {/* Delete Job Confirmation */}
      <ConfirmDialog
        isOpen={deleteJobId !== null}
        onClose={() => setDeleteJobId(null)}
        onConfirm={handleDeleteJob}
        title="Delete Job Posting"
        message="Are you sure you want to deactivate this job posting? It will no longer be visible to candidates."
        confirmText="Delete Job"
        variant="danger"
        loading={deleteLoading}
      />
    </div>
  );
}
