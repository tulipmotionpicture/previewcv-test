"use client";

import ScreeningForm from "@/components/candidate/ScreeningForm";
import { candidateAtsApi, screeningApi, unanswered, type JobSuggestion, type ScreeningQuestionView } from "@/lib/candidateAtsApi";
import { AfterSuggestedApply, JobSuggestionNotice } from "@/components/candidate/JobSuggestions";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { api, ResumeMetadata } from "@/lib/api";
import { formatSalaryRange } from "@/lib/salary";
import { candidateNeedsVerification } from "@/lib/candidateVerification";
import { Job, PdfResume, Resume } from "@/types/api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import ResumeUpload from "@/components/ResumeUpload";
import BookmarkButton from "@/components/BookmarkButton";
import ResumeReview from "@/components/ResumeReview";
import {
  Check,
  Send,
  Plus,
  ExternalLink,
  Zap,
  Eye,
  X,
  Briefcase,
  GraduationCap,
  Wrench,
  Languages,
  Sparkles,
  UploadCloud,
  Calendar,
  LogIn,
  Mail,
  MapPin,
  AlertCircle,
  Users,
  Building2,
  Share2,
  FileText,
  File,
} from "lucide-react";
import PostedAgo from "@/components/PostedAgo";
import { htmlToPlainText } from "@/lib/metaText";
import { experienceLevelLabel, experienceYears } from "@/lib/experienceLevel";
import { LETSMAKECV_BASE } from "@/lib/externalLinks";

interface JobDetailsClientProps {
  job: Job;
  slug: string;
}


export default function JobDetailsClient({ job, slug }: JobDetailsClientProps) {
  const { isAuthenticated, user } = useAuth();
  const { success, error: showError } = useToast();
  const router = useRouter();
  const [applying, setApplying] = useState(false);
  const [applySuccess, setApplySuccess] = useState(false);
  const isSharing = useRef(false);
  const [coverLetter, setCoverLetter] = useState("");
  // The company's screening questions (ATS), answered with the application.
  const [questions, setQuestions] = useState<ScreeningQuestionView[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [isBookmarked, setIsBookmarked] = useState(job.is_bookmarked || false);
  const [isApplied, setIsApplied] = useState(job.is_applied || false);

  // Resume selection state
  const [resumeId, setResumeId] = useState<number | null>(null);
  const [applyError, setApplyError] = useState<
    { kind: "pdf" | "generic"; message: string } | null
  >(null);
  // Set when the backend reports the job stopped accepting applications (deadline passed) mid-session.
  const [applicationsClosed, setApplicationsClosed] = useState(false);
  // Where to send candidates to generate/download a CV PDF.
  const LETSMAKECV_URL = LETSMAKECV_BASE;
  const [pdfResumes, setPdfResumes] = useState<PdfResume[]>([]);
  const [builderResumes, setBuilderResumes] = useState<Resume[]>([]);
  const [loadingResumes, setLoadingResumes] = useState(false);
  const [parsingResumeId, setParsingResumeId] = useState<number | null>(null);
  const [linkedEntities, setLinkedEntities] = useState<any>(null);
  const [showLinkedDataModal, setShowLinkedDataModal] = useState(false);

  // Similar jobs state
  const [similarJobs, setSimilarJobs] = useState<Job[]>([]);
  const [showStickyHeader, setShowStickyHeader] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 300) {
        setShowStickyHeader(true);
      } else {
        setShowStickyHeader(false);
      }
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // The company's screening questions for the apply form.
  useEffect(() => {
    if (!isAuthenticated || !job?.id) return;
    screeningApi.forJob(job.id).then(setQuestions);
  }, [isAuthenticated, job?.id]);

  // The company suggested this job instead of one the candidate applied for: they decide.
  const [suggestion, setSuggestion] = useState<JobSuggestion | null>(null);
  const [suggestionDeclined, setSuggestionDeclined] = useState(false);
  useEffect(() => {
    if (!isAuthenticated || !job?.id) return;
    candidateAtsApi.jobSuggestions().then((xs) => setSuggestion(xs.find((x) => x.job.id === job.id) ?? null));
  }, [isAuthenticated, job?.id]);
  // Start from the CV they sent with the original application, when it's still in their lists.
  const preselected = useRef(false);
  useEffect(() => {
    if (!suggestion || preselected.current) return;
    const { resume_id, uploaded_resume_id } = suggestion.from_application;
    const pick =
      (resume_id && builderResumes.some((r) => r.id === resume_id) && resume_id) ||
      (uploaded_resume_id && pdfResumes.some((r) => r.id === uploaded_resume_id) && uploaded_resume_id) ||
      null;
    if (pick) {
      preselected.current = true;
      setResumeId(pick);
    }
  }, [suggestion, builderResumes, pdfResumes]);

  // Fetch bookmark status and similar jobs when authenticated or mounted
  useEffect(() => {
    if (isAuthenticated) {
      fetchJobStatus();
      fetchResumes();
    }
    fetchSimilarJobs();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  const fetchJobStatus = async () => {
    try {
      const response = await api.getJobBySlug(slug);
      if (response.job) {
        setIsBookmarked(response.job.is_bookmarked || false);
        setIsApplied(response.job.is_applied || false);
      }
    } catch (error) {
      console.error("Failed to fetch bookmark status:", error);
    }
  };

  const fetchSimilarJobs = async () => {
    // Only fetch if recruiter_username is available
    if (!job.recruiter_username) return;

    try {
      const params = new URLSearchParams();
      params.append("limit", "10");

      const response = await api.getJobsByRecruiter(
        job.recruiter_username,
        params,
      );

      if (response.jobs) {
        // Filter out current job
        const filtered = response.jobs.filter((j) => j.id !== job.id);
        setSimilarJobs(filtered);
      } else if (response.data) {
        // Handle alternative response structure
        const filtered = response.data.filter((j) => j.id !== job.id);
        setSimilarJobs(filtered);
      } else if (response.items) {
        // Handle another alternative response structure
        const filtered = response.items.filter((j) => j.id !== job.id);
        setSimilarJobs(filtered);
      }
    } catch (error) {
      console.error("Failed to fetch recruiter jobs", error);
    }
  };

  const fetchResumes = async () => {
    setLoadingResumes(true);
    try {
      const [pdfRes, builderRes] = await Promise.all([
        api.getPdfResumes().catch(() => ({ total: 0, resumes: [] })),
        api.getResumes().catch(() => []),
      ]);

      if (Array.isArray(pdfRes)) {
        setPdfResumes(pdfRes.map((r: any) => ({
          ...r,
          resumeFrom: "pdfResumes"
        })));
      } else if (pdfRes && pdfRes.resumes) {
        setPdfResumes(pdfRes.resumes);
      } else {
        setPdfResumes([]);
      }

      setBuilderResumes(Array.isArray(builderRes) ? builderRes.map((r: any) => ({
        ...r,
        resumeFrom: "builderResumes"
      })) : []);

      const storedResumeId = localStorage.getItem("last_uploaded_resume_id");
      if (storedResumeId) {
        const id = parseInt(storedResumeId, 10);
        const exists =
          (Array.isArray(pdfRes) ? pdfRes : pdfRes.resumes || []).some(
            (r) => r.id === id,
          ) ||
          (Array.isArray(builderRes) ? builderRes : []).some(
            (r) => r.id === id,
          );
        if (exists) {
          setResumeId(id);
        }
      }
    } catch (error) {
      console.error("Critical error fetching resumes:", error);
    } finally {
      setLoadingResumes(false);
    }
  };

  const [resendingVerification, setResendingVerification] = useState(false);
  const handleResendVerification = async () => {
    if (resendingVerification || !user?.email) return;
    setResendingVerification(true);
    try {
      await api.resendCandidateVerification(user.email);
      success("Verification email sent. Please check your inbox.");
    } catch (err: unknown) {
      showError(
        err instanceof Error
          ? err.message
          : "Could not send the verification email. Please try again.",
      );
    } finally {
      setResendingVerification(false);
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isAuthenticated) {
      router.push(
        `/candidate/login?redirect=${encodeURIComponent(`/job/${slug}#application-card`)}`,
      );
      return;
    }

    // Backstop: a candidate must be active and verified to apply.
    if (candidateNeedsVerification(user)) {
      showError("Please verify your email to apply for jobs.");
      return;
    }

    setApplyError(null);

    if (!resumeId) {
      setApplyError({
        kind: "generic",
        message: "Please select or upload a CV before applying.",
      });
      return;
    }
    const missing = unanswered(questions, answers);
    if (missing) {
      setApplyError({ kind: "generic", message: `Please answer "${missing.text}".` });
      return;
    }

    setApplying(true);
    try {
      const isBuilderResume = builderResumes.some((r) => r.id === resumeId);
      const isPdfResume = pdfResumes.some((r) => r.id === resumeId);

      const applicationData: any = {
        cover_letter: coverLetter,
        ...(questions.length ? { screening_answers: answers } : {}),
      };

      if (isBuilderResume) {
        applicationData.resume_id = resumeId;
      } else if (isPdfResume) {
        applicationData.uploaded_resume_id = resumeId;
      }

      await api.applyToJob(job.id, applicationData);
      setApplySuccess(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: unknown) {
      const e = err as { status?: number; message?: string };
      const msg = e?.message || "Failed to apply. Please try again.";
      if (e?.status === 400 && /applications?.*closed/i.test(msg)) {
        // Deadline passed mid-session — flip to the read-only "closed" notice.
        setApplicationsClosed(true);
      } else if (e?.status === 400 && /generate your resume pdf/i.test(msg)) {
        // Builder CV has no generated PDF — guide the user to LetsMakeCV.
        setApplyError({ kind: "pdf", message: msg });
      } else if (e?.status === 404 && /resume not found/i.test(msg)) {
        // Stale resume reference — refresh the picker so it self-heals.
        setResumeId(null);
        fetchResumes();
        setApplyError({
          kind: "generic",
          message: "That CV is no longer available. Please pick another and try again.",
        });
      } else {
        setApplyError({ kind: "generic", message: msg });
      }
    } finally {
      setApplying(false);
    }
  };

  const handleResumeUploadSuccess = (id: number, metadata?: ResumeMetadata) => {
    setResumeId(id);
    localStorage.setItem("last_uploaded_resume_id", id.toString());
    if (metadata) {
      console.log("Parsed resume metadata:", metadata);
    }
    fetchResumes();
  };


  const [pdfResumeUrl, setPdfResumeUrl] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);

  const openModal = () => setIsModalOpen(true);
  const closeModal = () => setIsModalOpen(false);

  const handelResumeView = async (id: number) => {
    try {
      setIsPreviewLoading(true);
      setPdfResumeUrl(""); // clear old preview
      openModal();

      const isPdf = pdfResumes.some((r) => r.id === id);

      let data;
      if (isPdf) {
        data = await api.getPdfResumeDownloadUrl(id);
      } else {
        data = await api.getPdfResumeById(id);
      }

      if (data && data.download_url) {
        setPdfResumeUrl(data.download_url);
      } else {
        throw new Error("Invalid response");
      }
    } catch (err) {
      console.error("Failed to load resume preview", err);
      alert("Failed to load resume preview. Please try again.");
      closeModal();
    } finally {
      setIsPreviewLoading(false);
    }
  };

  // Apply availability — driven by the backend `accepting_applications` flag (undefined → treat as open
  // for legacy/list payloads). Also flips closed if a mid-session apply hits the deadline.
  const notAccepting = job.accepting_applications === false || applicationsClosed;
  const closedMessage = job.is_expired
    ? "This job posting has expired and is no longer accepting applications."
    : job.status === "deactivated"
      ? "This job is no longer active."
      : "Applications for this job have closed.";

  return (
    <div className="space-y-8 pt-10">
      {/* Application Card */}
      <div
        id="application-card"
        className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg p-5 shadow-sm"
      >
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-start gap-3">
            {/* <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center shadow-md">
              <Sparkles className="w-4 h-4 text-white" />
            </div> */}
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                Apply for this Job
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {job.company_name}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={async () => {
                if (isSharing.current) return;
                isSharing.current = true;
                const jobUrl = `${window.location.origin}/job/${job.slug}`;
                if (navigator.share) {
                  try {
                    await navigator.share({
                      title: job.title,
                      url: jobUrl,
                    });
                    success("Job shared successfully!");
                  } catch (err) {
                    // Ignore AbortError (user canceled the share)
                    if (err instanceof Error && err.name !== "AbortError") {
                      console.error("Error sharing:", err);
                    }
                  } finally {
                    isSharing.current = false;
                  }
                } else {
                  try {
                    await navigator.clipboard.writeText(jobUrl);
                    success("Link copied to clipboard!");
                  } catch (err) {
                    console.error("Failed to copy:", err);
                  } finally {
                    isSharing.current = false;
                  }
                }
              }}
              className="p-2 text-gray-400 hover:text-primary-blue hover:bg-blue-50 rounded-lg transition-colors"
              title="Share Job"
            >
              <Share2 className="w-5 h-5" />
            </button>
            <BookmarkButton
              jobId={job.id}
              jobSlug={job.slug}
              isBookmarked={isBookmarked}
              onBookmarkChange={setIsBookmarked}
              size="sm"
            />
          </div>
        </div>

        {isApplied ? (
          <div className="bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 p-4 rounded-lg text-center border border-green-200 dark:border-green-800">
            <div className="w-10 h-10 bg-white dark:bg-green-800/20 rounded-full flex items-center justify-center mx-auto mb-2 border border-green-200 dark:border-green-700">
              <Check className="w-5 h-5 text-green-600 dark:text-green-400" />
            </div>
            <p className="font-bold mb-1 text-sm">Application Sent</p>
            <p className="text-xs opacity-90">
              You've already applied for this position.
            </p>
          </div>
        ) : applySuccess ? (
          <div className="bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 p-4 rounded-lg text-center border border-green-200 dark:border-green-800 animate-in fade-in zoom-in duration-200">
            <div className="w-10 h-10 bg-white dark:bg-green-800/20 rounded-full flex items-center justify-center mx-auto mb-2 border border-green-200 dark:border-green-700">
              <Check className="w-5 h-5 text-green-600 dark:text-green-400" />
            </div>
            <p className="font-bold mb-1 text-sm">Success!</p>
            <p className="text-xs opacity-90">
              Your application has been received.
            </p>
            {suggestion && <AfterSuggestedApply suggestion={suggestion} />}
          </div>
        ) : notAccepting ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-center dark:border-amber-700 dark:bg-amber-900/30">
            <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full border border-amber-200 bg-white dark:border-amber-700 dark:bg-amber-800/20">
              <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="mb-1 text-sm font-bold text-amber-900 dark:text-amber-100">
              Not accepting applications
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-200">
              {closedMessage}
            </p>
          </div>
        ) : (
          <form onSubmit={handleApply} className="space-y-4">
            {suggestion && !suggestionDeclined && (
              <JobSuggestionNotice suggestion={suggestion} onDeclined={() => setSuggestionDeclined(true)} />
            )}
            {questions.length > 0 && (
              <div className="rounded-xl border border-gray-200 p-3 dark:border-gray-700">
                <p className="mb-2 text-xs font-bold text-gray-900 dark:text-white">A few questions from the company</p>
                <ScreeningForm questions={questions} value={answers} onChange={setAnswers} />
              </div>
            )}
            {/* <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">
                Cover Letter{" "}
                <span className="text-gray-400 font-normal">(Optional)</span>
              </label>
              <textarea
                rows={3}
                className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all text-sm resize-none"
                placeholder="Tell us why you are perfect fit....."
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
              />
            </div> */}

            <div className="my-2 overflow-hidden rounded-2xl border border-teal-dark/20 bg-teal-50 dark:border-mint/20 dark:bg-mint/5">
              {builderResumes.length > 0 ?
                (<div className="flex items-end justify-between p-3">
                  <div className="w-full">
                    <h3 className="text-xs text-gray-900 dark:text-white font-semibold">
                      {builderResumes.length} ATS-ready resumes synced
                    </h3>

                    <p className="text-[10px] text-gray-800 dark:text-gray-400">
                      Imported directly from LetsMakeCV
                    </p>

                    <p className="text-[10px] font-medium text-teal-700 dark:text-mint">
                      Select a resume to apply instantly
                    </p>
                  </div>
                  <div className="flex items-end">
                    <img
                      src="https://letsmakecv.b-cdn.net/assets_letsmakecv/logo.png"
                      alt="LetsMakeCV"
                      className="h-10 object-contain"
                    />
                  </div>
                </div>) : (
                  <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-3 shadow-sm">
                    <div className="space-y-2">
                      <div className="flex flex-row">

                        {/* Logo */}
                        <div className="flex items-center">
                          <img
                            src="https://letsmakecv.b-cdn.net/assets_letsmakecv/logo.png"
                            alt="LetsMakeCV"
                            className="h-19 object-contain"
                          />
                        </div>

                        {/* Title */}
                        <div>
                          <h3 className="text-xs font-semibold text-gray-900 dark:text-white">
                            Create an ATS-Friendly Resume
                          </h3>

                          <p className="mt-1 text-[10px] leading-relaxed text-gray-600 dark:text-gray-400">
                            You don't have any resumes yet. Create a professional,
                            ATS-optimized resume on LetsMakeCV and use it instantly
                            for all job applications.
                          </p>
                        </div>
                      </div>

                      {/* Features */}
                      <ul className="grid grid-cols-2 gap-x-3 gap-y-2 pt-1">
                        <li className="flex items-center gap-1.5 text-[10px] font-medium text-gray-700 dark:text-gray-300">
                          <span className="text-teal-600">✓</span>
                          ATS Optimized Templates
                        </li>

                        <li className="flex items-center gap-1.5 text-[10px] font-medium text-gray-700 dark:text-gray-300">
                          <span className="text-teal-600">✓</span>
                          Recruiter-Friendly Formats
                        </li>

                        <li className="flex items-center gap-1.5 text-[10px] font-medium text-gray-700 dark:text-gray-300">
                          <span className="text-teal-600">✓</span>
                          One-Click Job Applications
                        </li>

                        <li className="flex items-center gap-1.5 text-[10px] font-medium text-gray-700 dark:text-gray-300">
                          <span className="text-teal-600">✓</span>
                          Resume Stored Forever
                        </li>
                      </ul>

                    </div>

                    <div className="mt-2 pt-3 border-t border-gray-200 dark:border-gray-800">
                      <a
                        href="https://letsmakecv.com/resume/generator?step=0&templateId=0"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center w-full px-3 py-2 text-xs font-semibold text-white bg-[#0077b5] rounded-lg hover:bg-[#0077b5]/90 transition-colors"
                      >
                        Create Free Resume →
                      </a>
                    </div>

                    <div className="mt-2 pt-3 border-t border-gray-200 dark:border-gray-800">
                      <p className="text-center text-xs">Already have a resume? <span className="font-semibold text-[#0077b5]">Upload it</span> below</p>
                    </div>

                  </div>
                )

              }
            </div>


            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">
                Resume <span className="text-red-500">*</span>
              </label>

              {loadingResumes ? (
                <div className="flex items-center justify-center py-3 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                  <div className="animate-spin w-4 h-4 border-2 border-primary-blue border-t-transparent rounded-full"></div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex gap-1">
                    <select
                      value={resumeId || ""}
                      onChange={(e) => {
                        setResumeId(Number(e.target.value));
                        setApplyError(null);
                      }}
                      className="w-full px-3 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none text-sm font-medium cursor-pointer focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="" disabled>
                        Select Resume
                      </option>
                      {pdfResumes.length > 0 && (
                        <optgroup label="Uploaded PDF Resumes">
                          {pdfResumes.map((r) => (
                            <option key={`pdf-${r.id}`} value={r.id}>
                              {r.resume_name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {builderResumes.length > 0 && (
                        <optgroup label="Resume Builder CVs">
                          {builderResumes.map((r) => (
                            <option key={`builder-${r.id}`} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>

                    {resumeId && (
                      <button
                        type="button"
                        onClick={() => setResumeId(null)}
                        className="p-2 text-sm text-red-600 bg-red-100 dark:text-red-400 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-800 cursor-pointer"
                      >
                        <X className="w-4 h-4 " />
                      </button>
                    )}
                  </div>
                  {!resumeId && (
                    <div className="pt-1">
                      <ResumeUpload
                        onUploadSuccess={handleResumeUploadSuccess}
                        variant="minimal"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (resumeId) setParsingResumeId(resumeId);
                  else alert("Please select a resume first");
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#a855f7] hover:bg-[#9333ea] text-white rounded-lg text-xs font-bold transition-all shadow-sm shadow-purple-200 dark:shadow-none"
              >
                <Zap className="w-3.5 h-3.5" />
                AI Parse
              </button>
              <button
                type="button"
                onClick={resumeId ? () => handelResumeView(resumeId) : () => alert("Please select a resume first")}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 rounded-lg text-xs font-bold transition-all"
              >
                <Eye className="w-3.5 h-3.5 text-blue-500" />
                View CV
              </button>
            </div>

            {!isAuthenticated ? (
              <>
                {/* LetsMakeCV Integration Promo */}
                <div className="my-6 rounded-2xl border border-teal-dark/10 bg-teal-50/30 dark:border-mint/20 dark:bg-mint/5 overflow-hidden">
                  <div className="p-2 flex items-start gap-2">
                    {/* <div className="w-12 h-12 rounded-xl bg-teal-dark dark:bg-teal-dark/50 text-white dark:text-mint flex items-center justify-center flex-shrink-0 shadow-sm shadow-teal-dark/20 dark:shadow-none">
                      <FileText size={24} strokeWidth={1.5} />
                    </div> */}
                    <div className="flex-1 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <h3 className="text-gray-900 dark:text-gray-100 text-xs mb-1">
                          Already using LetsMakeCV?
                        </h3>
                        <p className="text-[10px] text-gray-600 dark:text-gray-400 leading-relaxed pr-2">
                          Use the same email to instantly access your ATS-friendly resumes in PreviewCV.
                        </p>
                      </div>
                      <div className="flex-shrink-0">
                        <div className="text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1.5">Powered by</div>
                        <div className="flex justify-end items-center">
                          <img src="https://letsmakecv.b-cdn.net/assets_letsmakecv/logo.png" alt="LetsMakeCV"
                            className="h-6 object-contain"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="bg-teal-50/80 dark:bg-mint/10 px-2 py-3.5 flex items-center justify-between text-xs font-semibold text-teal-dark dark:text-mint">
                    <div className="flex items-center gap-2">
                      {/* <FileText size={16} strokeWidth /={2} /> */}
                      <span>ATS Resumes</span>
                    </div>
                    <div className="w-1 h-1 rounded-full bg-teal-200 dark:bg-mint/30"></div>
                    <div className="flex items-center gap-2">
                      {/* <RefreshCw size={16} strokeWidth={2} /> */}
                      <span>Auto Synced</span>
                    </div>
                    <div className="w-1 h-1 rounded-full bg-teal-200 dark:bg-mint/30"></div>
                    <div className="flex items-center gap-2">
                      {/* <CheckCircle2 size={16} strokeWidth={2} /> */}
                      <span>Ready to Apply</span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() =>
                    router.push(
                      `/candidate/login?redirect=${encodeURIComponent(`/job/${slug}#application-card`)}`,
                    )
                  }
                  className="w-full py-3 bg-[#0077b5] hover:bg-[#006097] text-white font-bold rounded-lg transition-all shadow-lg shadow-blue-200 dark:shadow-none flex items-center justify-center gap-2 text-sm"
                >
                  <LogIn className="w-4 h-4" />
                  Login to Apply
                </button>
              </>
            ) : candidateNeedsVerification(user) ? (
              <div className="my-2 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-900/30">
                <div className="flex items-start gap-2">
                  <Mail className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                      Verify your email to apply
                    </p>
                    <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-200">
                      Your account must have a verified, active email before you
                      can apply for jobs.
                    </p>
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      disabled={resendingVerification}
                      className="mt-2 text-sm font-semibold text-amber-800 underline underline-offset-2 hover:text-amber-900 disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60 dark:text-amber-100 dark:hover:text-white"
                    >
                      {resendingVerification
                        ? "Sending…"
                        : "Resend verification email"}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {applyError?.kind === "pdf" && (
                  <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-900/30">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                          Your CV doesn&apos;t have a generated PDF yet
                        </p>
                        <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-200">
                          Open this CV in LetsMakeCV, generate/download its PDF,
                          then come back here and apply.
                        </p>
                        <a
                          href={LETSMAKECV_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors"
                        >
                          Open LetsMakeCV
                        </a>
                      </div>
                    </div>
                  </div>
                )}
                {applyError?.kind === "generic" && (
                  <div className="mb-3 rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-800 dark:bg-red-900/20 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
                    <p className="flex-1 text-sm font-medium text-red-700 dark:text-red-300">
                      {applyError.message}
                    </p>
                    <button
                      type="button"
                      onClick={() => setApplyError(null)}
                      className="text-red-400 hover:text-red-600 dark:hover:text-red-300 shrink-0"
                      aria-label="Dismiss"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={applying || !resumeId}
                  className="w-full py-3 bg-[#0077b5] hover:bg-[#006097] text-white font-bold rounded-lg transition-all shadow-lg shadow-blue-200 dark:shadow-none flex items-center justify-center gap-2 disabled:opacity-70 disabled:grayscale text-sm"
                >
                  {applying ? (
                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                  ) : (
                    <>
                      Submit Application
                      <span className="text-lg">→</span>
                    </>
                  )}
                </button>
              </>
            )}
          </form>
        )}
      </div>

      {/* Similar Jobs Section */}
      {similarJobs.length > 0 && (
        <div className="mt-8 h-[1000px] overflow-x-auto">
          <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-3">
            Jobs from {job.company_name}
          </h3>
          <div className="space-y-3">
            {similarJobs.map((similarJob) => (
              <div
                key={similarJob.id}
                className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg p-5 shadow-sm hover:shadow-md transition-shadow group relative"
              >
                <div className="absolute top-4 right-4">
                  <BookmarkButton
                    jobId={similarJob.id}
                    jobSlug={similarJob.slug}
                    isBookmarked={similarJob.is_bookmarked || false}
                    onBookmarkChange={() => { }}
                    size="sm"
                  />
                </div>

                <div className="mb-2 pr-8">
                  <h4 className="font-bold text-gray-900 dark:text-gray-100 group-hover:text-primary-blue transition-colors text-base line-clamp-1">
                    <Link href={`/job/${similarJob.slug}`}>
                      {similarJob.title}
                    </Link>
                  </h4>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {similarJob.company_name}
                  </p>
                </div>

                <div className="flex flex-wrap gap-3 mb-3 text-xs text-gray-600 dark:text-gray-400 font-medium">
                  <div className="flex items-center gap-1">
                    <Briefcase className="w-3.5 h-3.5 text-gray-400" />
                    {/* Years from the level the recruiter picked; the old string replace
                        produced "junior years" and used different ranges than the job form. */}
                    {experienceYears(similarJob.experience_level) ??
                      experienceLevelLabel(similarJob.experience_level) ??
                      "Exp N/A"}
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="font-semibold text-gray-900 dark:text-gray-100">
                      {formatSalaryRange(similarJob)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 mb-3 text-xs text-gray-500">
                  <div className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    {similarJob.location}
                  </div>
                  {similarJob.is_remote && (
                    <span className="px-1.5 py-0.5 bg-yellow-50 text-yellow-700 border border-yellow-100 rounded text-[10px] uppercase font-bold">
                      Remote
                    </span>
                  )}
                  {experienceLevelLabel(similarJob.experience_level) && (
                    <span className="px-1.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-100 rounded text-[10px] uppercase font-bold">
                      {experienceLevelLabel(similarJob.experience_level)}
                    </span>
                  )}
                </div>

                {htmlToPlainText(similarJob.description) && (
                  <div className="text-xs text-gray-500 dark:text-gray-400 font-medium mb-3 line-clamp-2">
                    {htmlToPlainText(similarJob.description)}
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5 mb-4">
                  {similarJob.required_skills?.slice(0, 3).map((skill, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 text-[10px] border border-blue-200 text-primary-blue rounded-full font-medium"
                    >
                      {skill}
                    </span>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-gray-100 dark:border-gray-800">
                  <div className="flex items-center gap-3 text-[10px] text-gray-400">
                    <PostedAgo date={similarJob.posted_date} />
                  </div>

                  <Link
                    href={`/job/${similarJob.slug}`}
                    className="px-4 py-1.5 bg-[#0077b5] text-white text-xs font-bold rounded-lg hover:bg-[#006097] transition-colors"
                  >
                    Apply
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showLinkedDataModal && linkedEntities && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowLinkedDataModal(false)}
          />
          <div className="relative w-full max-w-4xl bg-white dark:bg-gray-950 rounded-lg border border-gray-200 dark:border-gray-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in slide-in-from-bottom-4 duration-200">
            {/* ... Modal content similar to previous implementation ... */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-800 bg-[#F0F9FF] dark:bg-gray-900">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-[#22C55E] rounded-lg flex items-center justify-center">
                  <Eye className="w-5 h-5 text-white" />
                </div>
                <h2 className="text-xl font-bold text-[#0C4A6E] dark:text-gray-100">
                  Stored Profile Data
                </h2>
              </div>
              <button
                onClick={() => setShowLinkedDataModal(false)}
                className="p-2 hover:bg-gray-200 dark:hover:bg-gray-800 rounded-lg transition-colors duration-150 cursor-pointer"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-6">
              <pre className="text-xs bg-gray-50 p-4 rounded-lg overflow-auto max-h-[500px]">
                {JSON.stringify(linkedEntities, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* AI Refiner Modal - reused from before */}
      {parsingResumeId && (
        <div className="fixed inset-0 z-[200] bg-[#F0F9FF] dark:bg-gray-950 overflow-hidden flex flex-col animate-in fade-in duration-200">
          <div className="p-4 md:p-6 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-[#8B5CF6] rounded-lg flex items-center justify-center">
                <Zap className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                  AI Resume Refiner
                </h3>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">
                  Optimize your data for this application
                </p>
              </div>
            </div>
            <button
              onClick={() => setParsingResumeId(null)}
              className="flex items-center gap-2 px-4 py-2 text-sm font-bold text-gray-500 hover:text-gray-900 border border-gray-200 hover:border-gray-300 rounded-lg transition-all duration-150 cursor-pointer bg-white dark:bg-gray-800"
            >
              <X className="w-5 h-5" />
              Discard Changes
            </button>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar p-6 md:p-10">
            <div className="max-w-4xl mx-auto">
              <ResumeReview
                resumeId={parsingResumeId}
                onSaveComplete={() => {
                  setParsingResumeId(null);
                  fetchResumes();
                }}
                onClose={() => setParsingResumeId(null)}
              />
            </div>
          </div>
        </div>
      )}

      <div
        className={`fixed z-[60] left-1/2 -translate-x-1/2 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border border-gray-200 dark:border-gray-700 shadow-xl rounded-2xl transition-all duration-500 ease-[cubic-bezier(0.4,0,0.2,1)] ${showStickyHeader
          ? "top-4 w-[95%] md:max-w-4xl opacity-100"
          : "-top-24 w-[95%] md:max-w-4xl opacity-0 pointer-events-none"
          }`}
      >
        <div className="w-full px-3 py-2 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 flex items-center justify-center p-1 overflow-hidden shrink-0">
              {job.company_logo_url ? (
                <Image
                  src={job.company_logo_url}
                  alt={job.company_name}
                  width={32}
                  height={32}
                  className="object-contain w-full h-full"
                />
              ) : (
                <Building2 className="w-4 h-4 text-gray-400" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 line-clamp-1">
                {job.title}
              </h3>
              <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 line-clamp-1">
                <span>{job.company_name}</span>
                <span>•</span>
                <span>{job.location}</span>
                <span className="hidden sm:inline-block text-gray-300 dark:text-gray-600">
                  |
                </span>
                {/* <Link
                  href={`/jobs?limit=10&category=${job.categories?.[0]}`}
                  className="hidden sm:inline-block text-primary-blue hover:underline font-medium"
                >
                  Send me jobs like this
                </Link> */}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href={`/jobs?limit=10&category=${job.categories?.[0]}`}
              className="sm:hidden text-primary-blue text-xs font-medium hover:underline whitespace-nowrap"
            >
              Similar Jobs
            </Link>
            <button
              onClick={() => {
                document
                  .getElementById("application-card")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
              className="px-4 py-2 bg-primary-blue hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm whitespace-nowrap"
            >
              Apply Now
            </button>
          </div>
        </div>
      </div>


      {/* Resume Preview Modal */}
      <div
        id="job-preview-modal"
        className={`fixed inset-0 bg-black/60 z-[100] backdrop-blur-sm transition-opacity duration-300 ${isModalOpen ? "opacity-100 flex items-center justify-center" : "opacity-0 pointer-events-none"
          }`}
        onClick={closeModal}
      >
        <div
          className={`bg-white dark:bg-gray-900 rounded-2xl shadow-2xl max-w-4xl w-full mx-4 overflow-hidden transform transition-all duration-300 ${isModalOpen ? "scale-100 translate-y-0" : "scale-95 translate-y-4"
            }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-50 dark:bg-blue-900/30 rounded-xl flex items-center justify-center text-primary-blue">
                <FileText className="w-5 h-5" />
              </div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">Resume Preview</h2>
            </div>
            <button
              onClick={closeModal}
              className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 dark:hover:text-gray-300 dark:hover:bg-gray-800 rounded-xl transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Modal Content */}
          <div className="relative w-full h-[75vh] bg-gray-50 dark:bg-gray-950">
            {isPreviewLoading ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-500">
                <div className="animate-spin w-8 h-8 border-4 border-primary-blue border-t-transparent rounded-full mb-4"></div>
                <p className="text-sm font-medium animate-pulse">Loading preview...</p>
              </div>
            ) : pdfResumeUrl ? (
              <iframe
                src={pdfResumeUrl}
                className="w-full h-full border-0"
                title="Resume Preview"
              />
            ) : null}
          </div>
        </div>
      </div>



    </div>
  );
}
