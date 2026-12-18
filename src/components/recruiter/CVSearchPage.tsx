"use client";

import { useState, useCallback, useEffect } from "react";
import { api } from "@/lib/api";
import InviteDialog, { useCanInvite, type InviteTarget } from "./ats/InviteDialog";
import { useToast } from "@/context/ToastContext";
import {
  CVSearchResult,
  CVSearchResponse,
  CVUnlockResponse,
  IntroUnlockResponse,
  CVCreditsStatus,
  BucketWithStats,
  BucketListResponse,
  SearchHistoryResponse,
  SearchHistoryItem,
  SearchResultCountTrendResponse,
  SearchHistoryTrendItem,
  CreditsBalance,
} from "@/types/api";
import {
  Search,
  Filter,
  Unlock,
  Download,
  MapPin,
  Briefcase,
  GraduationCap,
  Award,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Check,
  X,
  ChevronUp,
  ChevronDown,
  FolderPlus,
  Plus,
  History,
  TrendingUp,
  RotateCw,
  Clock,
  Eye,
  Star,
  Edit2,
  Coins,
  FileX,
  CalendarClock,
  MailPlus,
} from "lucide-react";
import ResumeDetailModal from "./ResumeDetailModal";
import { CountrySearch, StateSearch, CitySearch } from "@/components/location";
import { Country, State, City } from "@/types/location";
import { IndustrySearch, SkillSearch, CompanySearch, JobSearch, DegreeSearch } from "@/components/masters";
import { Company, JobTitle, FieldOfStudy } from "@/types/masters";
import AdvancedFilters from "./AdvancedFilters";
import { apiDate } from "@/lib/postedDate";
interface CVSearchPageProps {
  onBuyCredits?: () => void;
}

export default function CVSearchPage({ onBuyCredits }: CVSearchPageProps = {}) {
  const { showToast } = useToast();
  const canInvite = useCanInvite();
  const [inviting, setInviting] = useState<InviteTarget[] | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filters, setFilters] = useState({
    skills: [] as string[],
    skills_match_all: false,
    min_experience_years: 0,
    max_experience_years: 50,
    industry: "",
    country: "",
    countryCode: "",
    state: "",
    stateCode: "",
    city: "",
    job_titles: [] as string[],
    companies: [] as string[],
    education_level: "",
    degrees: [] as string[],
    languages: [] as string[],
    language_proficiency: "",
    open_to_work_only: false,
    is_currently_employed: undefined as boolean | undefined,
    page: 1,
    page_size: 20,
    sort_by: "relevance",
    sort_order: "desc",
    excluded_companies: [] as string[],
    universities: [] as string[],
    fields_of_study: [] as string[],
    certifications: [] as string[],
    under_notice_period: undefined as boolean | undefined,
    notice_period_values: [] as string[],
    has_github: undefined as boolean | undefined,
    has_linkedin: undefined as boolean | undefined,
    min_projects_count: 0,
    has_volunteer_experience: undefined as boolean | undefined,
    last_active_days: 0,
    bucket_id: 0,
    not_in_any_bucket: false,
    exclude_bucket_ids: [] as number[],
  });

  // Input states for adding items to arrays
  const [skillInput, setSkillInput] = useState("");
  const [jobTitleInput, setJobTitleInput] = useState("");
  const [companyInput, setCompanyInput] = useState("");
  const [excludedCompanyInput, setExcludedCompanyInput] = useState("");
  const [degreeInput, setDegreeInput] = useState("");
  const [universityInput, setUniversityInput] = useState("");
  const [fieldOfStudyInput, setFieldOfStudyInput] = useState("");
  const [certificationInput, setCertificationInput] = useState("");
  const [noticePeriodInput, setNoticePeriodInput] = useState("");
  const [languageInput, setLanguageInput] = useState("");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  const [searchResults, setSearchResults] = useState<CVSearchResponse | null>(
    null,
  );
  const [creditsStatus, setCreditsStatus] = useState<CVCreditsStatus | null>(
    null,
  );
  const [creditsBalance, setCreditsBalance] = useState<CreditsBalance | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  // Identity sets are keyed by a stable string (`resume:{id}` or `intro:{id}`)
  // because intro (No-CV) candidates have a null resume_id.
  const [unlockedResumes, setUnlockedResumes] = useState<Set<string>>(
    new Set(),
  );
  const [selectedResumes, setSelectedResumes] = useState<Set<string>>(
    new Set(),
  );
  const [unlockingIds, setUnlockingIds] = useState<Set<string>>(new Set());

  // Bucket states
  const [buckets, setBuckets] = useState<BucketWithStats[]>([]);
  const [showBucketModal, setShowBucketModal] = useState(false);
  const [selectedBucketId, setSelectedBucketId] = useState<number | null>(null);
  const [newBucketName, setNewBucketName] = useState("");
  const [isCreatingBucket, setIsCreatingBucket] = useState(false);
  const [showCreateBucket, setShowCreateBucket] = useState(false);
  const [addingToBucket, setAddingToBucket] = useState(false);

  // History & Trend states
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [searchHistory, setSearchHistory] = useState<SearchHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(50);
  const [historySortBy, setHistorySortBy] = useState("last_used");
  const [historyFavoritesOnly, setHistoryFavoritesOnly] = useState(false);
  const [historyTotalCount, setHistoryTotalCount] = useState(0);
  const [editingSearchId, setEditingSearchId] = useState<number | null>(null);
  const [editingSearchName, setEditingSearchName] = useState("");
  const [showTrendModal, setShowTrendModal] = useState(false);
  const [trendData, setTrendData] =
    useState<SearchResultCountTrendResponse | null>(null);
  const [trendLoading, setTrendLoading] = useState(false);

  // Resume Detail Modal states
  const [showResumeModal, setShowResumeModal] = useState(false);
  const [resumeDetailData, setResumeDetailData] =
    useState<CVUnlockResponse | null>(null);
  // Intro (No-CV) candidate detail shown in the same modal (intro mode).
  const [introDetailData, setIntroDetailData] =
    useState<IntroUnlockResponse | null>(null);
  const [currentResumeIsIntro, setCurrentResumeIsIntro] = useState(false);
  const [loadingResumeDetail, setLoadingResumeDetail] = useState<Set<string>>(
    new Set(),
  );

  // Resume Navigation State
  const [currentResumeIndex, setCurrentResumeIndex] = useState(0);
  const [currentResumeIsLocked, setCurrentResumeIsLocked] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const [lockedResumeInfo, setLockedResumeInfo] = useState<any>(null);

  // Stable identity keys. Intro candidates have a null resume_id, so we key
  // them by intro_cv_info_id instead.
  const rowKey = (result: CVSearchResult): string =>
    result.is_intro_only && result.intro_cv_info_id != null
      ? `intro:${result.intro_cv_info_id}`
      : `resume:${result.resume_id}`;
  const resumeKey = (resumeId: number): string => `resume:${resumeId}`;
  const introKey = (introId: number): string => `intro:${introId}`;

  // Fetch credits status and buckets
  useEffect(() => {
    const fetchCreditsStatus = async () => {
      try {
        const status = await api.getCVCreditsStatus();
        setCreditsStatus(status);
      } catch (error) {
        console.error("Failed to fetch credits status:", error);
      }
    };

    const fetchCreditsBalance = async () => {
      try {
        const balance = await api.getCreditsBalance();
        setCreditsBalance(balance);
      } catch (error) {
        console.error("Failed to fetch credits balance:", error);
      }
    };

    const fetchBuckets = async () => {
      try {
        const response = await api.listBuckets({ include_archived: false });
        setBuckets(response.buckets);
      } catch (error) {
        console.error("Failed to fetch buckets:", error);
      }
    };

    fetchCreditsStatus();
    fetchCreditsBalance();
    fetchBuckets();
  }, []);

  // Search CVs
  // --- History & Trend Handlers ---
  const [historyError, setHistoryError] = useState<string | null>(null);

  const fetchSearchHistory = async (
    page = historyPage,
    pageSize = historyPageSize,
    sortBy = historySortBy,
    favoritesOnly = historyFavoritesOnly
  ) => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res: any = await api.getSearchHistory({
        page,
        page_size: pageSize,
        sort_by: sortBy,
        favorites_only: favoritesOnly,
      });

      // api.getSearchHistory is now normalized, but accept a few legacy shapes here as well
      let items: any[] = [];
      let total = 0;
      if (Array.isArray(res)) {
        items = res;
        total = res.length;
      }
      else if (res?.history && Array.isArray(res.history)) {
        items = res.history;
        total = res.total ?? res.history.length;
      }
      else if (res?.searches && Array.isArray(res.searches)) {
        items = res.searches;
        total = res.total ?? res.searches.length;
      }
      else if (res?.results && Array.isArray(res.results)) {
        items = res.results;
        total = res.total ?? res.results.length;
      }
      else if (res?.data && Array.isArray(res.data)) {
        items = res.data;
        total = res.total ?? res.data.length;
      }

      setSearchHistory(items);
      setHistoryTotalCount(total);

      setHistoryPage(page);
      setHistoryPageSize(pageSize);
      setHistorySortBy(sortBy);
      setHistoryFavoritesOnly(favoritesOnly);

      setShowHistoryModal(true);
    } catch (error) {
      console.error("Failed to fetch search history", error);
      setHistoryError("Failed to load search history. Please try again.");
      // Still show modal to show error
      setShowHistoryModal(true);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleLoadHistoryItem = (historyId: number) => {
    setShowHistoryModal(false);
    setSearchResults(null); // Clear previous results to avoid confusion

    // helper to coerce arrays (API may store comma-joined strings)
    const toArray = (v: any) => {
      if (!v) return [];
      if (Array.isArray(v)) return v;
      return String(v)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    };

    try {
      // Populate form from saved history (if available in client state)
      const saved = searchHistory.find((s) => s.id === historyId) as
        | any
        | undefined;
      if (saved?.search_filters) {
        const f = saved.search_filters || {};
        setSearchQuery(f.keyword_search || f.keyword || "");

        setFilters((prev) => ({
          ...prev,
          skills: toArray(f.skills),
          skills_match_all: !!f.skills_match_all,
          job_titles: toArray(f.job_titles),
          companies: toArray(f.companies),
          excluded_companies: toArray(f.excluded_companies),
          degrees: toArray(f.degrees),
          languages: toArray(f.languages),
          language_proficiency: f.language_proficiency || "",
          min_experience_years:
            typeof f.min_experience_years === "number"
              ? f.min_experience_years
              : prev.min_experience_years,
          max_experience_years:
            typeof f.max_experience_years === "number"
              ? f.max_experience_years
              : prev.max_experience_years,
          country: f.country || "",
          state: f.state || "",
          city: f.city || "",
          education_level: f.education_level || "",
          open_to_work_only: !!f.open_to_work_only,
          is_currently_employed:
            f.is_currently_employed === undefined
              ? undefined
              : !!f.is_currently_employed,
          page: f.page || 1,
          page_size: f.page_size || prev.page_size,
          sort_by: f.sort_by || prev.sort_by,
          sort_order: f.sort_order || prev.sort_order,
        }));

        // clear single-item inputs (they'll be shown from filter arrays)
        setSkillInput("");
        setJobTitleInput("");
        setCompanyInput("");
        setExcludedCompanyInput("");
        setDegreeInput("");
        setLanguageInput("");

        showToast("Search filters loaded from history", "success");
      }
    } catch (error) {
      console.error("Failed to load search history item", error);
      showToast("Failed to load search filters.", "error");
    }
  };
  const handleRerunSearch = async (historyId: number) => {
    // first populate filters
    handleLoadHistoryItem(historyId);

    // then run search
    setLoading(true);
    try {
      const res = await api.rerunSavedSearch(historyId);
      setSearchResults(res);
    } catch (error) {
      console.error("Failed to rerun search", error);
      showToast("Failed to rerun saved search.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleShowTrend = async (historyId: number) => {
    setTrendLoading(true);
    try {
      const res = await api.getSearchHistoryTrend(historyId);
      // Ensure history array exists
      const safeData = res ? { ...res, history: res.history || [] } : null;
      setTrendData(safeData);
      setShowTrendModal(true);
    } catch (error) {
      console.error("Failed to fetch trend", error);
    } finally {
      setTrendLoading(false);
    }
  };

  const handleToggleFavorite = async (item: SearchHistoryItem) => {
    try {
      const newFavoriteStatus = !item.is_favorite;
      await api.updateSavedSearch(item.id, { is_favorite: newFavoriteStatus });
      setSearchHistory((prev) =>
        prev.map((h) =>
          h.id === item.id ? { ...h, is_favorite: newFavoriteStatus } : h
        )
      );
      showToast(newFavoriteStatus ? "Saved to favorites" : "Removed from favorites", "success");
      // if we are currently filtering by favorites_only, optionally re-fetch or optimistically remove
      if (historyFavoritesOnly && !newFavoriteStatus) {
        setSearchHistory((prev) => prev.filter((h) => h.id !== item.id));
      }
    } catch (error) {
      console.error("Failed to update favorite status", error);
      showToast("Failed to update favorite status", "error");
    }
  };

  const handleRenameSearch = async (historyId: number, customName: string) => {
    try {
      await api.updateSavedSearch(historyId, { custom_name: customName });
      setSearchHistory((prev) =>
        prev.map((h) =>
          h.id === historyId ? { ...h, custom_name: customName, search_name: customName || h.search_name } : h
        )
      );
      setEditingSearchId(null);
      showToast("Search renamed successfully", "success");
      // optionally re-fetch to get correct auto-generated name if custom_name is empty
      if (!customName) {
        fetchSearchHistory(historyPage, historyPageSize, historySortBy, historyFavoritesOnly);
      }
    } catch (error) {
      console.error("Failed to rename search", error);
      showToast("Failed to rename search", "error");
    }
  };

  const handleSearch = useCallback(
    async (overrides?: Partial<typeof filters>) => {
      // Get current filters from state
      const currentFilters = filters;
      const activeFilters = overrides
        ? { ...currentFilters, ...overrides }
        : currentFilters;

      // if (
      //   !searchQuery.trim() ||
      //   (activeFilters.skills.length === 0 &&
      //     activeFilters.job_titles.length === 0)
      // ) {
      //   showToast("Please enter a search keyword or select filters", "error");
      //   return;
      // }

      setLoading(true);

      // Update filters state immediately
      setFilters(activeFilters);

      const params: any = {
        keyword_search: searchQuery || undefined,
        skills:
          activeFilters.skills.length > 0 ? activeFilters.skills : undefined,
        skills_match_all: activeFilters.skills_match_all,
        job_titles:
          activeFilters.job_titles.length > 0
            ? activeFilters.job_titles
            : undefined,
        companies:
          activeFilters.companies.length > 0
            ? activeFilters.companies
            : undefined,
        exclude_companies:
          activeFilters.excluded_companies.length > 0
            ? activeFilters.excluded_companies
            : undefined,
        // Only send the experience range when the recruiter actually narrows
        // it. Sending the default full range (0–50) counts as a resume-only
        // filter on the backend and excludes intro (No-CV) candidates.
        min_experience_years:
          activeFilters.min_experience_years > 0
            ? activeFilters.min_experience_years
            : undefined,
        max_experience_years:
          activeFilters.max_experience_years < 50
            ? activeFilters.max_experience_years
            : undefined,
        industry: activeFilters.industry || undefined,
        education_level: activeFilters.education_level || undefined,
        country: activeFilters.country || undefined,
        state: activeFilters.state || undefined,
        city: activeFilters.city || undefined,
        degrees:
          activeFilters.degrees.length > 0 ? activeFilters.degrees : undefined,
        languages:
          activeFilters.languages.length > 0
            ? activeFilters.languages
            : undefined,
        language_proficiency: activeFilters.language_proficiency || undefined,
        universities: activeFilters.universities.length > 0 ? activeFilters.universities : undefined,
        fields_of_study: activeFilters.fields_of_study.length > 0 ? activeFilters.fields_of_study : undefined,
        certifications: activeFilters.certifications.length > 0 ? activeFilters.certifications : undefined,
        under_notice_period: activeFilters.under_notice_period,
        notice_period_values: activeFilters.notice_period_values.length > 0 ? activeFilters.notice_period_values : undefined,
        has_github: activeFilters.has_github,
        has_linkedin: activeFilters.has_linkedin,
        min_projects_count: activeFilters.min_projects_count > 0 ? activeFilters.min_projects_count : undefined,
        has_volunteer_experience: activeFilters.has_volunteer_experience,
        last_active_days: activeFilters.last_active_days > 0 ? activeFilters.last_active_days : undefined,
        bucket_id: activeFilters.bucket_id > 0 ? activeFilters.bucket_id : undefined,
        not_in_any_bucket: activeFilters.not_in_any_bucket || undefined,
        exclude_bucket_ids: activeFilters.exclude_bucket_ids.length > 0 ? activeFilters.exclude_bucket_ids : undefined,
        open_to_work_only: activeFilters.open_to_work_only || undefined,
        is_currently_employed: activeFilters.is_currently_employed,
        page: activeFilters.page,
        page_size: activeFilters.page_size,
        sort_by: activeFilters.sort_by,
        sort_order: activeFilters.sort_order,
      };

      // Remove undefined values
      Object.keys(params).forEach(
        (key) => params[key] === undefined && delete params[key],
      );

      try {
        const response = await api.searchCVs(params);
        setSearchResults(response);
      } catch (error) {
        console.error("Failed to search CVs:", error);
        showToast("Failed to search CVs. Please try again.", "error");
      } finally {
        setLoading(false);
      }
    },
    [searchQuery, filters, showToast],
  );

  // Unlock single resume
  const handleUnlockResume = async (resumeId: number) => {
    // Find index in search results
    if (searchResults?.results) {
      const index = searchResults.results.findIndex((r) => r.resume_id === resumeId);
      if (index !== -1) setCurrentResumeIndex(index);
    }

    setUnlockingIds((prev) => new Set([...prev, resumeKey(resumeId)]));
    try {
      const response = await api.unlockCVProfile(resumeId, "search");
      setUnlockedResumes((prev) => new Set([...prev, resumeKey(resumeId)]));

      // Refresh credits
      const status = await api.getCVCreditsStatus();
      setCreditsStatus(status);

      // Show resume details in modal
      setResumeDetailData(response);
      setIntroDetailData(null);
      setCurrentResumeIsIntro(false);
      setShowResumeModal(true);
      setCurrentResumeIsLocked(false);
      setLockedResumeInfo(null);

      showToast("Resume unlocked successfully!", "success");
    } catch (error: any) {
      console.error("Failed to unlock resume:", error);
      showToast(
        error?.message || "Failed to unlock resume. Please try again.",
        "error",
      );
    } finally {
      setUnlockingIds((prev) => {
        const newSet = new Set(prev);
        newSet.delete(resumeKey(resumeId));
        return newSet;
      });
    }
  };

  // Unlock an intro (No-CV) candidate via the dedicated endpoint.
  const handleUnlockIntro = async (result: CVSearchResult) => {
    const introId = result.intro_cv_info_id;
    if (introId == null) return;
    const key = introKey(introId);

    if (searchResults?.results) {
      const index = searchResults.results.findIndex(
        (r) => rowKey(r) === rowKey(result),
      );
      if (index !== -1) setCurrentResumeIndex(index);
    }

    setUnlockingIds((prev) => new Set([...prev, key]));
    try {
      const response = await api.unlockIntroProfile(introId, "search");
      setUnlockedResumes((prev) => new Set([...prev, key]));

      // Refresh credits
      const status = await api.getCVCreditsStatus();
      setCreditsStatus(status);

      // Show intro details in the modal (intro mode)
      setIntroDetailData(response);
      setResumeDetailData(null);
      setCurrentResumeIsIntro(true);
      setShowResumeModal(true);
      setCurrentResumeIsLocked(false);
      setLockedResumeInfo(null);

      showToast(
        response.message || "Intro profile unlocked successfully!",
        "success",
      );
    } catch (error: any) {
      console.error("Failed to unlock intro profile:", error);
      showToast(
        error?.message || "Failed to unlock intro profile. Please try again.",
        "error",
      );
    } finally {
      setUnlockingIds((prev) => {
        const newSet = new Set(prev);
        newSet.delete(key);
        return newSet;
      });
    }
  };

  // View an already-unlocked intro candidate. unlock-intro is idempotent and
  // free within the access window, so we re-call it to fetch the full info.
  const handleViewIntro = async (result: CVSearchResult) => {
    const introId = result.intro_cv_info_id;
    if (introId == null) return;
    const key = introKey(introId);

    if (searchResults?.results) {
      const index = searchResults.results.findIndex(
        (r) => rowKey(r) === rowKey(result),
      );
      if (index !== -1) setCurrentResumeIndex(index);
    }

    setLoadingResumeDetail((prev) => new Set([...prev, key]));
    try {
      const response = await api.unlockIntroProfile(introId, "search");
      setIntroDetailData(response);
      setResumeDetailData(null);
      setCurrentResumeIsIntro(true);
      setShowResumeModal(true);
      setCurrentResumeIsLocked(false);
      setLockedResumeInfo(null);
    } catch (error) {
      console.error("Failed to load intro profile:", error);
      showToast("Failed to load intro profile details.", "error");
    } finally {
      setLoadingResumeDetail((prev) => {
        const newSet = new Set(prev);
        newSet.delete(key);
        return newSet;
      });
    }
  };

  // Bulk unlock. Intro (No-CV) candidates have no resume_id and no bulk
  // endpoint, so they are skipped here and must be unlocked individually.
  const handleBulkUnlock = async () => {
    if (selectedResumes.size === 0) {
      showToast("Please select resumes to unlock", "error");
      return;
    }

    const selectedRows = (searchResults?.results || []).filter((r) =>
      selectedResumes.has(rowKey(r)),
    );
    const resumeIds = selectedRows
      .filter((r) => !r.is_intro_only && r.resume_id != null)
      .map((r) => r.resume_id as number);
    const introSkipped = selectedRows.filter((r) => r.is_intro_only).length;

    if (resumeIds.length === 0) {
      showToast(
        introSkipped > 0
          ? "No-CV candidates can't be bulk-unlocked. Unlock them individually."
          : "Please select resumes to unlock",
        "error",
      );
      return;
    }

    setLoading(true);
    try {
      const response = await api.bulkUnlockCVProfiles(resumeIds, "search");

      // Mark as unlocked
      resumeIds.forEach((id) => {
        setUnlockedResumes((prev) => new Set([...prev, resumeKey(id)]));
      });
      setSelectedResumes(new Set());

      // Refresh credits
      const status = await api.getCVCreditsStatus();
      setCreditsStatus(status);

      let message = `${response.unlocked_count} resumes unlocked successfully!`;
      if (introSkipped > 0) {
        message += ` ${introSkipped} No-CV candidate${introSkipped > 1 ? "s" : ""} skipped — unlock individually.`;
      }
      showToast(message, "success");
    } catch (error: any) {
      console.error("Failed to bulk unlock:", error);
      showToast(error?.message || "Failed to unlock resumes.", "error");
    } finally {
      setLoading(false);
    }
  };

  // View/Download resume - fetch data and show in modal
  const handleDownloadResume = async (resumeId: number) => {
    // Find index in search results
    if (searchResults?.results) {
      const index = searchResults.results.findIndex((r) => r.resume_id === resumeId);
      if (index !== -1) setCurrentResumeIndex(index);
    }

    setLoadingResumeDetail((prev) => new Set([...prev, resumeKey(resumeId)]));
    try {
      // Call unlock API to get resume data (already unlocked, so just retrieves data)
      const response = await api.unlockCVProfile(resumeId, "search");
      setResumeDetailData(response);
      setIntroDetailData(null);
      setCurrentResumeIsIntro(false);
      setShowResumeModal(true);
      setCurrentResumeIsLocked(false);
      setLockedResumeInfo(null);
    } catch (error) {
      console.error("Failed to load resume:", error);
      showToast("Failed to load resume details.", "error");
    } finally {
      setLoadingResumeDetail((prev) => {
        const newSet = new Set(prev);
        newSet.delete(resumeKey(resumeId));
        return newSet;
      });
    }
  };

  // Download PDF from modal
  const handleDownloadPDF = async () => {
    if (!resumeDetailData) return;
    try {
      const response = await api.downloadUnlockedResume(
        resumeDetailData.resume_id,
        "url",
        true,
      );
      if (response.download_url) {
        window.open(response.download_url, "_blank");
      }
    } catch (error) {
      console.error("Failed to download resume:", error);
      showToast("Failed to download resume.", "error");
    }
  };

  const toggleSelectResume = (key: string) => {
    setSelectedResumes((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(key)) {
        newSet.delete(key);
      } else {
        newSet.add(key);
      }
      return newSet;
    });
  };

  // Helper functions to add/remove array items
  const addSkill = () => {
    if (skillInput.trim() && !filters.skills.includes(skillInput.trim())) {
      setFilters({
        ...filters,
        skills: [...filters.skills, skillInput.trim()],
      });
      setSkillInput("");
    }
  };

  const removeSkill = (skill: string) => {
    setFilters({
      ...filters,
      skills: filters.skills.filter((s) => s !== skill),
    });
  };

  const addJobTitle = () => {
    if (
      jobTitleInput.trim() &&
      !filters.job_titles.includes(jobTitleInput.trim())
    ) {
      setFilters({
        ...filters,
        job_titles: [...filters.job_titles, jobTitleInput.trim()],
      });
      setJobTitleInput("");
    }
  };

  const removeJobTitle = (title: string) => {
    setFilters({
      ...filters,
      job_titles: filters.job_titles.filter((t) => t !== title),
    });
  };

  const addCompany = () => {
    if (
      companyInput.trim() &&
      !filters.companies.includes(companyInput.trim())
    ) {
      setFilters({
        ...filters,
        companies: [...filters.companies, companyInput.trim()],
      });
      setCompanyInput("");
    }
  };

  const removeCompany = (company: string) => {
    setFilters({
      ...filters,
      companies: filters.companies.filter((c) => c !== company),
    });
  };

  const addExcludedCompany = () => {
    if (
      excludedCompanyInput.trim() &&
      !filters.excluded_companies.includes(excludedCompanyInput.trim())
    ) {
      setFilters({
        ...filters,
        excluded_companies: [
          ...filters.excluded_companies,
          excludedCompanyInput.trim(),
        ],
      });
      setExcludedCompanyInput("");
    }
  };

  const removeExcludedCompany = (company: string) => {
    setFilters({
      ...filters,
      excluded_companies: filters.excluded_companies.filter((c) => c !== company),
    });
  };

  const addDegree = () => {
    if (degreeInput.trim() && !filters.degrees.includes(degreeInput.trim())) {
      setFilters({
        ...filters,
        degrees: [...filters.degrees, degreeInput.trim()],
      });
      setDegreeInput("");
    }
  };

  const removeDegree = (degree: string) => {
    setFilters({
      ...filters,
      degrees: filters.degrees.filter((d) => d !== degree),
    });
  };

  const addLanguage = () => {
    if (
      languageInput.trim() &&
      !filters.languages.includes(languageInput.trim())
    ) {
      setFilters({
        ...filters,
        languages: [...filters.languages, languageInput.trim()],
      });
      setLanguageInput("");
    }
  };

  const removeLanguage = (language: string) => {
    setFilters({
      ...filters,
      languages: filters.languages.filter((l) => l !== language),
    });
  };

  const addUniversity = () => {
    if (
      universityInput.trim() &&
      !filters.universities.includes(universityInput.trim())
    ) {
      setFilters({
        ...filters,
        universities: [...filters.universities, universityInput.trim()],
      });
      setUniversityInput("");
    }
  };

  const removeUniversity = (uni: string) => {
    setFilters({
      ...filters,
      universities: filters.universities.filter((u) => u !== uni),
    });
  };

  const addFieldOfStudy = () => {
    if (
      fieldOfStudyInput.trim() &&
      !filters.fields_of_study.includes(fieldOfStudyInput.trim())
    ) {
      setFilters({
        ...filters,
        fields_of_study: [...filters.fields_of_study, fieldOfStudyInput.trim()],
      });
      setFieldOfStudyInput("");
    }
  };

  const removeFieldOfStudy = (field: string) => {
    setFilters({
      ...filters,
      fields_of_study: filters.fields_of_study.filter((f) => f !== field),
    });
  };

  const addCertification = () => {
    if (
      certificationInput.trim() &&
      !filters.certifications.includes(certificationInput.trim())
    ) {
      setFilters({
        ...filters,
        certifications: [...filters.certifications, certificationInput.trim()],
      });
      setCertificationInput("");
    }
  };

  const removeCertification = (cert: string) => {
    setFilters({
      ...filters,
      certifications: filters.certifications.filter((c) => c !== cert),
    });
  };

  const addNoticePeriod = () => {
    if (
      noticePeriodInput.trim() &&
      !filters.notice_period_values.includes(noticePeriodInput.trim())
    ) {
      setFilters({
        ...filters,
        notice_period_values: [...filters.notice_period_values, noticePeriodInput.trim()],
      });
      setNoticePeriodInput("");
    }
  };

  const removeNoticePeriod = (notice: string) => {
    setFilters({
      ...filters,
      notice_period_values: filters.notice_period_values.filter((n) => n !== notice),
    });
  };

  const resetFilters = () => {
    setFilters({
      skills: [],
      skills_match_all: false,
      min_experience_years: 0,
      max_experience_years: 50,
      industry: "",
      country: "",
      countryCode: "",
      state: "",
      stateCode: "",
      city: "",
      job_titles: [],
      companies: [],
      education_level: "",
      degrees: [],
      languages: [],
      language_proficiency: "",
      open_to_work_only: false,
      is_currently_employed: undefined,
      page: 1,
      page_size: 20,
      sort_by: "relevance",
      sort_order: "desc",
      excluded_companies: [],
      universities: [],
      fields_of_study: [],
      certifications: [],
      under_notice_period: undefined,
      notice_period_values: [],
      has_github: undefined,
      has_linkedin: undefined,
      min_projects_count: 0,
      has_volunteer_experience: undefined,
      last_active_days: 0,
      bucket_id: 0,
      not_in_any_bucket: false,
      exclude_bucket_ids: [],
    });
    setSkillInput("");
    setJobTitleInput("");
    setCompanyInput("");
    setExcludedCompanyInput("");
    setDegreeInput("");
    setUniversityInput("");
    setFieldOfStudyInput("");
    setCertificationInput("");
    setNoticePeriodInput("");
    setLanguageInput("");
  };

  // Bucket functions
  const handleCreateBucket = async () => {
    if (!newBucketName.trim()) {
      showToast("Please enter a bucket name", "error");
      return;
    }

    setIsCreatingBucket(true);
    try {
      const newBucket = await api.createBucket({
        name: newBucketName.trim(),
        color: "#3B82F6",
      });
      setBuckets([...buckets, newBucket]);
      setNewBucketName("");
      setShowCreateBucket(false);
      showToast("Bucket created successfully!", "success");
    } catch (error: any) {
      console.error("Failed to create bucket:", error);
      showToast(error?.message || "Failed to create bucket", "error");
    } finally {
      setIsCreatingBucket(false);
    }
  };

  const handleAddToBucket = async () => {
    if (!selectedBucketId) {
      showToast("Please select a bucket", "error");
      return;
    }
    if (selectedResumes.size === 0) {
      showToast("Please select resumes to add", "error");
      return;
    }

    // Buckets are resume-based; intro (No-CV) candidates have no resume_id.
    const selectedRows = (searchResults?.results || []).filter((r) =>
      selectedResumes.has(rowKey(r)),
    );
    const resumeIds = selectedRows
      .filter((r) => !r.is_intro_only && r.resume_id != null)
      .map((r) => r.resume_id as number);
    const introSkipped = selectedRows.filter((r) => r.is_intro_only).length;

    if (resumeIds.length === 0) {
      showToast(
        introSkipped > 0
          ? "No-CV candidates can't be added to buckets."
          : "Please select resumes to add",
        "error",
      );
      return;
    }

    setAddingToBucket(true);
    try {
      const response = await api.addResumesToBucket(selectedBucketId, {
        resume_ids: resumeIds,
      });

      let message = `${response.data.added_count} resumes added to bucket successfully!`;
      if (introSkipped > 0) {
        message += ` ${introSkipped} No-CV candidate${introSkipped > 1 ? "s" : ""} skipped.`;
      }
      showToast(message, "success");
      setShowBucketModal(false);
      setSelectedResumes(new Set());

      // Refresh buckets to update counts
      const refreshed = await api.listBuckets({ include_archived: false });
      setBuckets(refreshed.buckets);
    } catch (error: any) {
      console.error("Failed to add resumes to bucket:", error);
      showToast(error?.message || "Failed to add resumes to bucket", "error");
    } finally {
      setAddingToBucket(false);
    }
  };

  const handleNavigateNext = async () => {
    if (!searchResults?.results || isNavigating) return;

    if (currentResumeIndex < searchResults.results.length - 1) {
      const nextIndex = currentResumeIndex + 1;
      const nextResume = searchResults.results[nextIndex];

      setIsNavigating(true);
      setCurrentResumeIndex(nextIndex);
      await navigateToResult(nextResume);
      setIsNavigating(false);
    }
  };

  const handleNavigatePrevious = async () => {
    if (!searchResults?.results || isNavigating) return;

    if (currentResumeIndex > 0) {
      const prevIndex = currentResumeIndex - 1;
      const prevResume = searchResults.results[prevIndex];

      setIsNavigating(true);
      setCurrentResumeIndex(prevIndex);
      await navigateToResult(prevResume);
      setIsNavigating(false);
    }
  };

  // Open the modal for a given result, handling both resume and intro rows
  // in either locked or unlocked state.
  const navigateToResult = async (result: CVSearchResult) => {
    const isUnlocked =
      unlockedResumes.has(rowKey(result)) || result.is_unlocked;

    if (result.is_intro_only) {
      if (isUnlocked) {
        await handleViewIntro(result);
      } else {
        setCurrentResumeIsIntro(true);
        setCurrentResumeIsLocked(true);
        setLockedResumeInfo({
          name: result.full_name || result.resume_name || "Intro Candidate",
          intro_cv_info_id: result.intro_cv_info_id,
          is_intro: true,
          created_at: result.created_at,
          updated_at: result.updated_at,
        });
        setResumeDetailData(null);
        setIntroDetailData(null);
      }
      return;
    }

    setCurrentResumeIsIntro(false);
    if (isUnlocked && result.resume_id != null) {
      await handleDownloadResume(result.resume_id);
    } else {
      setCurrentResumeIsLocked(true);
      setLockedResumeInfo({
        name: result.resume_name || "Untitled Resume",
        resume_id: result.resume_id,
        created_at: result.created_at,
        updated_at: result.updated_at,
      });
      setResumeDetailData(null);
    }
  };

  const handleUnlockFromModal = async () => {
    if (lockedResumeInfo?.is_intro && lockedResumeInfo?.intro_cv_info_id != null) {
      const result = searchResults?.results.find(
        (r) => r.intro_cv_info_id === lockedResumeInfo.intro_cv_info_id,
      );
      if (result) await handleUnlockIntro(result);
      return;
    }
    if (!lockedResumeInfo?.resume_id) return;
    await handleUnlockResume(lockedResumeInfo.resume_id);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">
            Search Candidate
          </h1>
        </div>

        <div className="flex flex-col items-end gap-2">
          {creditsStatus && creditsBalance && (
            <div className="w-full max-w-[320px]">
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-base font-bold text-gray-900 dark:text-white">
                  {creditsBalance.credits_remaining}/
                  {creditsBalance.total_credits || creditsBalance.credits_remaining}
                </span>
                <span className="text-[10px] text-gray-900 dark:text-gray-100 font-medium">
                  Available Credits
                </span>
                <span className="text-[10px] text-gray-500 dark:text-gray-400 ml-1">
                  {creditsStatus.active_unlocks} active unlocks
                </span>
              </div>
              <div className="w-full h-1 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden border border-gray-100 dark:border-gray-600">
                <div
                  className="h-full bg-blue-500 rounded-full transition-all duration-1000 ease-out"
                  style={{
                    width: `${Math.min(
                      100,
                      (creditsBalance.credits_remaining /
                        (creditsBalance.total_credits ||
                          creditsBalance.credits_remaining ||
                          1)) *
                        100,
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 w-full max-w-[320px]">
            <button
              onClick={() => setShowAdvancedFilters(true)}
              className="flex-1 py-3 bg-white dark:bg-gray-800 border border-[#E1E8F1] dark:border-gray-600 text-gray-900 dark:text-white rounded-md font-medium transition-colors flex items-center justify-center gap-1.5 text-xs  hover:bg-gray-50 dark:hover:bg-gray-700"
            >
              <Filter className="w-3.5 h-3.5 fill-current" />
              Advanced Filter
            </button>
            <button
              onClick={() => fetchSearchHistory()}
              className="flex-1 py-3 bg-[#4B5563] hover:bg-[#374151] text-white rounded-md font-medium transition-colors flex items-center justify-center gap-1.5 text-xs "
            >
              <History className="w-3.5 h-3.5" />
              History
            </button>
          </div>
        </div>
      </div>

      {/* Credits exhausted — prompt to buy more / upgrade */}
      {creditsStatus && creditsStatus.credits_remaining < 1 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 dark:border-amber-700 dark:bg-amber-900/30 p-4">
          <div className="flex items-start gap-3">
            <Coins className="w-5 h-5 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                You&apos;re out of credits
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-200 mt-0.5">
                Buy more credits or upgrade your CV-search plan to unlock candidate
                contact details and CVs.
              </p>
            </div>
          </div>
          {onBuyCredits && (
            <button
              type="button"
              onClick={onBuyCredits}
              className="flex-shrink-0 px-4 py-2 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors"
            >
              Buy credits
            </button>
          )}
        </div>
      )}

      {/* Search Card */}
      <div className="bg-white dark:bg-gray-800 rounded-md border border-[#E1E8F1] dark:border-gray-700 p-4 ">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          {/* Keyword Search - Full width on mobile, 4 cols on desktop */}
          <div className="md:col-span-4">
            <label className="block text-xs font-bold text-gray-900 dark:text-gray-100 mb-1">
              Keyword Search
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-300 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyPress={(e) => e.key === "Enter" && handleSearch()}
                placeholder="Search by skills, title, company..."
                className="w-full h-[42px] pl-9 pr-3 py-2 bg-white dark:bg-gray-900 border border-[#E1E8F1] dark:border-gray-700 rounded-md text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>
          </div>

          {/* Country - 3 cols */}
          <div className="md:col-span-3">
            <label className="block text-xs font-bold text-gray-900 dark:text-gray-100 mb-1">
              Country
            </label>
            <CountrySearch
              country={filters.country}
              renderInput={({ value, onChange, onFocus, onBlur, onKeyDown }) => (
                <input
                  type="text"
                  value={value}
                  onChange={onChange}
                  onFocus={onFocus}
                  onBlur={onBlur}
                  onKeyDown={onKeyDown}
                  placeholder="e.g. India"
                  className="w-full h-[42px] px-3 py-2 bg-white dark:bg-gray-900 border border-[#E1E8F1] dark:border-gray-700 rounded-md text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
              )}
              onChange={(c) =>
                setFilters({
                  ...filters,
                  country: c ? c.name : "",
                  countryCode: c ? c.code : "",
                  state: "",
                  stateCode: "",
                  city: "",
                })
              }
            />
          </div>

          {/* State - 3 cols */}
          <div className="md:col-span-3">
            <label className="block text-xs font-bold text-gray-900 dark:text-gray-100 mb-1">
              State
            </label>
            <StateSearch
              state={filters.state}
              countryCode={filters.countryCode}
              renderInput={({ value, onChange, onFocus, onBlur, onKeyDown }) => (
                <input
                  type="text"
                  value={value}
                  onChange={onChange}
                  onFocus={onFocus}
                  onBlur={onBlur}
                  onKeyDown={onKeyDown}
                  placeholder="e.g. Maharashtra"
                  className="w-full h-[42px] px-3 py-2 bg-white dark:bg-gray-900 border border-[#E1E8F1] dark:border-gray-700 rounded-md text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
              )}
              onChange={(s) =>
                setFilters({
                  ...filters,
                  state: s ? s.name : "",
                  stateCode: s ? s.code : "",
                  city: "",
                })
              }
            />
          </div>

          {/* Search Button - 2 cols */}
          <div className="md:col-span-2">
            <button
              onClick={() => handleSearch()}
              disabled={loading}
              className="w-full h-[42px] bg-primary-blue hover:bg-primary-blue-hover text-white rounded-md font-medium transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm hover:shadow active:scale-95 text-sm"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              CV Search
            </button>
          </div>
        </div>

        {/* Collapsible Section */}
        {showMoreFilters && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end mt-3 animate-in slide-in-from-top-2 duration-200">
            {/* City */}
            <div className="md:col-span-4">
              <label className="block text-xs font-bold text-gray-900 dark:text-gray-100 mb-1">
                City / Location
              </label>
              <CitySearch
                city={filters.city}
                countryCode={filters.countryCode}
                stateCode={filters.stateCode}
                renderInput={({ value, onChange, onFocus, onBlur, onKeyDown }) => (
                  <input
                    type="text"
                    value={value}
                    onChange={onChange}
                    onFocus={onFocus}
                    onBlur={onBlur}
                    onKeyDown={onKeyDown}
                    placeholder="e.g. Mumbai"
                    className="w-full h-[42px] px-3 py-2 bg-white dark:bg-gray-900 border border-[#E1E8F1] dark:border-gray-700 rounded-md text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  />
                )}
                onChange={(c) =>
                  setFilters({ ...filters, city: c ? c.name : "" })
                }
              />
            </div>

            {/* Experience */}
            <div className="md:col-span-4">
              <label className="block text-xs font-bold text-gray-900 dark:text-gray-100 mb-1">
                Experience (years)
              </label>
              <div className="flex gap-2">
                <div className="flex-1 text-center">
                  <input
                    type="number"
                    min="0"
                    value={filters.min_experience_years || ""}
                    onChange={(e) => setFilters({ ...filters, min_experience_years: parseInt(e.target.value) || 0 })}
                    placeholder="Min"
                    className="w-full h-[42px] px-3 py-2 text-center bg-white dark:bg-gray-900 border border-[#E1E8F1] dark:border-gray-700 rounded-md text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  />
                </div>
                <div className="flex-1 text-center">
                  <input
                    type="number"
                    min="0"
                    value={filters.max_experience_years === 50 ? "" : filters.max_experience_years}
                    onChange={(e) => setFilters({ ...filters, max_experience_years: parseInt(e.target.value) || 50 })}
                    placeholder="Max"
                    className="w-full h-[42px] px-3 py-2 text-center bg-white dark:bg-gray-900 border border-[#E1E8F1] dark:border-gray-700 rounded-md text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Action Buttons if Resumes Selected */}
            <div className="md:col-span-4 flex flex-col gap-1">
              <div className="flex gap-2">
              <button
                onClick={handleBulkUnlock}
                disabled={loading || !creditsStatus || creditsStatus.credits_remaining < selectedResumes.size || selectedResumes.size === 0}
                className="flex-1 h-[42px] bg-green-600 hover:bg-green-700 text-white rounded-md font-bold transition-all disabled:opacity-50 flex items-center justify-center gap-1.5 text-xs shadow-sm"
              >
                <Unlock className="w-3.5 h-3.5" />
                Unlock {selectedResumes.size}
              </button>
              <button
                onClick={() => setShowBucketModal(true)}
                disabled={selectedResumes.size === 0}
                className="flex-1 h-[42px] bg-purple-600 hover:bg-purple-700 text-white rounded-md font-bold transition-all disabled:opacity-50 flex items-center justify-center gap-1.5 text-xs shadow-sm"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Add to Bucket
              </button>
              </div>
              {creditsStatus &&
                selectedResumes.size > 0 &&
                creditsStatus.credits_remaining >= 1 &&
                creditsStatus.credits_remaining < selectedResumes.size && (
                  <p className="flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    <Coins className="w-3 h-3 flex-shrink-0" /> Not enough credits
                    for {selectedResumes.size} — you have{" "}
                    {creditsStatus.credits_remaining}.
                  </p>
                )}
            </div>
          </div>
        )}

        {/* Quick toggle: surfaces open-to-work candidates (incl. No-CV intro profiles) */}
        <div className="flex items-center gap-2 mt-3">
          <button
            type="button"
            onClick={() => {
              const next = !filters.open_to_work_only;
              setFilters((prev) => ({ ...prev, open_to_work_only: next, page: 1 }));
              handleSearch({ open_to_work_only: next, page: 1 });
            }}
            aria-pressed={filters.open_to_work_only}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              filters.open_to_work_only
                ? "bg-emerald-600 border-emerald-600 text-white shadow-sm"
                : "bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:border-emerald-500"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                filters.open_to_work_only ? "bg-white" : "bg-emerald-500"
              }`}
            />
            Open to work only
          </button>
          <span className="text-[11px] text-gray-500 dark:text-gray-400">
            Includes “No CV” onboarding candidates
          </span>
        </div>

        <div className="flex justify-center mt-3">
          <button
            onClick={() => setShowMoreFilters(!showMoreFilters)}
            className="group flex flex-col items-center gap-0.5 text-xs font-bold text-gray-900 dark:text-gray-100 hover:text-primary-blue dark:hover:text-blue-400 transition-colors"
          >
            Show {showMoreFilters ? "less" : "more"}
            {showMoreFilters ? (
              <ChevronUp className="w-4 h-4 text-gray-900 dark:text-gray-100 group-hover:text-primary-blue dark:group-hover:text-blue-400 transition-transform" strokeWidth={3} />
            ) : (
              <ChevronDown className="w-4 h-4 text-gray-900 dark:text-gray-100 group-hover:text-primary-blue dark:group-hover:text-blue-400 transition-transform" strokeWidth={3} />
            )}
          </button>
        </div>
      </div>

      {/* Advanced Filters Modal */}
      {showAdvancedFilters && (
        <AdvancedFilters
          filters={filters}
          setFilters={setFilters}
          onClose={() => setShowAdvancedFilters(false)}
          onApply={() => {
            handleSearch();
            setShowAdvancedFilters(false);
          }}
          onReset={resetFilters}
          buckets={buckets}
        />
      )}
      {/* Old Modal Code (Hidden) */}
      {false && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200   dark:border-gray-700">
            <div className="flex items-center justify-between px-6 py-4 bg-[#2F4269] border-b border-gray-800 rounded-t-xl">
              <h3 className="text-lg font-semibold text-white">
                Advanced Filters
              </h3>
              <button
                onClick={() => setShowAdvancedFilters(false)}
                className="text-white/70 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
              {/* Skills */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Skills
                </label>
                <div className="flex gap-2 mb-2">
                  <div className="flex-1">
                    <SkillSearch
                      skill={skillInput}
                      onChange={(s) => {
                        if (s) {
                          if (s.id > 0) {
                            // Selected from list - add immediately
                            if (s.skillName && !filters.skills.includes(s.skillName)) {
                              setFilters(prev => ({
                                ...prev,
                                skills: [...prev.skills, s.skillName]
                              }));
                              setSkillInput("");
                            }
                          } else {
                            // Typing
                            setSkillInput(s.skillName);
                          }
                        } else {
                          setSkillInput("");
                        }
                      }}
                      placeholder="Add skill (e.g., React, Python)"
                      renderInput={({ value, onChange, onFocus, onBlur, onKeyDown }) => (
                        <input
                          type="text"
                          value={value}
                          onChange={onChange}
                          onFocus={onFocus}
                          onBlur={onBlur}
                          onKeyDown={(e) => {
                            onKeyDown(e);
                            if (e.key === "Enter" && !e.defaultPrevented) {
                              addSkill();
                            }
                          }}
                          placeholder="Add skill (e.g., React, Python)"
                          className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      )}
                    />
                  </div>
                  <button
                    onClick={addSkill}
                    className="px-4 py-2 bg-primary-blue text-white rounded-lg hover:bg-blue-700"
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {filters.skills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 rounded-full text-sm"
                    >
                      {skill}
                      <button
                        onClick={() => removeSkill(skill)}
                        className="hover:text-primary-blue"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <label className="flex items-center gap-2 mt-2">
                  <input
                    type="checkbox"
                    checked={filters.skills_match_all}
                    onChange={(e) =>
                      setFilters({
                        ...filters,
                        skills_match_all: e.target.checked,
                      })
                    }
                    className="rounded border-gray-300 dark:border-gray-600"
                  />
                  <span className="text-sm text-gray-600 dark:text-gray-400">
                    Match all skills (AND)
                  </span>
                </label>
              </div>

              {/* Industry */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Industry
                </label>
                <div className="mb-2">
                  <IndustrySearch
                    industry={filters.industry}
                    onChange={(ind) => setFilters(prev => ({ ...prev, industry: ind ? ind.name : "" }))}
                    placeholder="Select Industry"
                    renderInput={({ value, onChange, onFocus, onBlur, onKeyDown }) => (
                      <input
                        type="text"
                        value={value}
                        onChange={onChange}
                        onFocus={onFocus}
                        onBlur={onBlur}
                        onKeyDown={onKeyDown}
                        placeholder="Select Industry"
                        className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    )}
                  />
                </div>
              </div>

              {/* Job Titles */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Job Titles
                </label>
                <div className="flex gap-2 mb-2">
                  <div className="flex-1">
                    <JobSearch
                      title={jobTitleInput}
                      onChange={(val: JobTitle | null) => {
                        if (val) {
                          if (val.id > 0) {
                            if (!filters.job_titles.includes(val.title)) {
                              setFilters((prev) => ({
                                ...prev,
                                job_titles: [...prev.job_titles, val.title],
                              }));
                            }
                            setJobTitleInput("");
                          } else {
                            setJobTitleInput(val.title);
                          }
                        } else {
                          setJobTitleInput("");
                        }
                      }}
                      placeholder="Add job title (e.g., Software Engineer)"
                    />
                  </div>
                  <button
                    onClick={addJobTitle}
                    className="px-4 py-2 bg-primary-blue text-white rounded-lg hover:bg-blue-700"
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {filters.job_titles.map((title) => (
                    <span
                      key={title}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200 rounded-full text-sm"
                    >
                      {title}
                      <button
                        onClick={() => removeJobTitle(title)}
                        className="hover:text-green-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Companies */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Companies
                </label>
                <div className="flex gap-2 mb-2">
                  <div className="flex-1">
                    <CompanySearch
                      company={companyInput}
                      onChange={(val: Company | null) => {
                        if (val) {
                          if (val.id > 0) {
                            if (!filters.companies.includes(val.name)) {
                              setFilters((prev) => ({
                                ...prev,
                                companies: [...prev.companies, val.name],
                              }));
                            }
                            setCompanyInput("");
                          } else {
                            setCompanyInput(val.name);
                          }
                        } else {
                          setCompanyInput("");
                        }
                      }}
                      placeholder="Add company (e.g., Google, Microsoft)"
                    />
                  </div>
                  <button
                    onClick={addCompany}
                    className="px-4 py-2 bg-primary-blue text-white rounded-lg hover:bg-blue-700"
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {filters.companies.map((company) => (
                    <span
                      key={company}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-purple-100 dark:bg-purple-900 text-purple-800 dark:text-purple-200 rounded-full text-sm"
                    >
                      {company}
                      <button
                        onClick={() => removeCompany(company)}
                        className="hover:text-purple-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Excluded Companies */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Exclude Companies
                </label>
                <div className="flex gap-2 mb-2">
                  <div className="flex-1">
                    <CompanySearch
                      company={excludedCompanyInput}
                      onChange={(val: Company | null) => {
                        if (val) {
                          if (val.id > 0) {
                            if (!filters.excluded_companies.includes(val.name)) {
                              setFilters((prev) => ({
                                ...prev,
                                excluded_companies: [...prev.excluded_companies, val.name],
                              }));
                            }
                            setExcludedCompanyInput("");
                          } else {
                            setExcludedCompanyInput(val.name);
                          }
                        } else {
                          setExcludedCompanyInput("");
                        }
                      }}
                      placeholder="Exclude company (e.g., Competitor Inc)"
                    />
                  </div>
                  <button
                    onClick={addExcludedCompany}
                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {filters.excluded_companies.map((company) => (
                    <span
                      key={company}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200 rounded-full text-sm"
                    >
                      {company}
                      <button
                        onClick={() => removeExcludedCompany(company)}
                        className="hover:text-red-900 dark:hover:text-red-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Education Level */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Education Level
                </label>
                <select
                  value={filters.education_level}
                  onChange={(e) =>
                    setFilters({
                      ...filters,
                      education_level: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Any</option>
                  <option value="high_school">High School</option>
                  <option value="associate">Associate</option>
                  <option value="bachelor">Bachelor's</option>
                  <option value="master">Master's</option>
                  <option value="phd">PhD</option>
                </select>
              </div>

              {/* Degrees */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Degrees
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={degreeInput}
                    onChange={(e) => setDegreeInput(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === "Enter" && (e.preventDefault(), addDegree())
                    }
                    placeholder="Add degree (e.g., MBA, B.Tech)"
                    className="flex-1 px-3 py-2 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    onClick={addDegree}
                    className="px-4 py-2 bg-primary-blue text-white rounded-lg hover:bg-blue-700"
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {filters.degrees.map((degree) => (
                    <span
                      key={degree}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-200 rounded-full text-sm"
                    >
                      {degree}
                      <button
                        onClick={() => removeDegree(degree)}
                        className="hover:text-yellow-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Fields of Study */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Fields of Study
                </label>
                <div className="flex gap-2 mb-2">
                  <div className="flex-1">
                    <DegreeSearch
                      degree={fieldOfStudyInput}
                      onChange={(val: FieldOfStudy | null) => {
                        if (val) {
                          setFilters((prev) => {
                            if (!prev.fields_of_study.includes(val.name)) {
                              return { ...prev, fields_of_study: [...prev.fields_of_study, val.name] };
                            }
                            return prev;
                          });
                          setFieldOfStudyInput("");
                        } else {
                          setFieldOfStudyInput("");
                        }
                      }}
                      placeholder="Add field (e.g., Computer Science)"
                    />
                  </div>
                  <button
                    onClick={addFieldOfStudy}
                    className="px-4 py-2 bg-primary-blue text-white rounded-lg hover:bg-blue-700"
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {filters.fields_of_study.map((field) => (
                    <span
                      key={field}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-indigo-100 dark:bg-indigo-900 text-indigo-800 dark:text-indigo-200 rounded-full text-sm"
                    >
                      {field}
                      <button
                        onClick={() => removeFieldOfStudy(field)}
                        className="hover:text-indigo-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Universities */}
              {/* <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Universities
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={universityInput}
                    onChange={(e) => setUniversityInput(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === "Enter" && (e.preventDefault(), addUniversity())
                    }
                    placeholder="Add university"
                    className="flex-1 px-3 py-2 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    onClick={addUniversity}
                    className="px-4 py-2 bg-primary-blue text-white rounded-lg hover:bg-blue-700"
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {filters.universities.map((uni) => (
                    <span
                      key={uni}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-cyan-100 dark:bg-cyan-900 text-cyan-800 dark:text-cyan-200 rounded-full text-sm"
                    >
                      {uni}
                      <button
                        onClick={() => removeUniversity(uni)}
                        className="hover:text-cyan-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div> */}

              {/* Certifications */}
              {/* <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Certifications
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={certificationInput}
                    onChange={(e) => setCertificationInput(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === "Enter" && (e.preventDefault(), addCertification())
                    }
                    placeholder="Add certification"
                    className="flex-1 px-3 py-2 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    onClick={addCertification}
                    className="px-4 py-2 bg-primary-blue text-white rounded-lg hover:bg-blue-700"
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {filters.certifications.map((cert) => (
                    <span
                      key={cert}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-teal-100 dark:bg-teal-900 text-teal-800 dark:text-teal-200 rounded-full text-sm"
                    >
                      {cert}
                      <button
                        onClick={() => removeCertification(cert)}
                        className="hover:text-teal-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div> */}

              {/* Languages */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Languages
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={languageInput}
                    onChange={(e) => setLanguageInput(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === "Enter" && (e.preventDefault(), addLanguage())
                    }
                    placeholder="Add language (e.g., English, Spanish)"
                    className="flex-1 px-3 py-2 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    onClick={addLanguage}
                    className="px-4 py-2 bg-primary-blue text-white rounded-lg hover:bg-blue-700"
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 mb-2">
                  {filters.languages.map((language) => (
                    <span
                      key={language}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-indigo-100 dark:bg-indigo-900 text-indigo-800 dark:text-indigo-200 rounded-full text-sm"
                    >
                      {language}
                      <button
                        onClick={() => removeLanguage(language)}
                        className="hover:text-indigo-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <select
                  value={filters.language_proficiency}
                  onChange={(e) =>
                    setFilters({
                      ...filters,
                      language_proficiency: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Any Proficiency</option>
                  <option value="basic">Basic</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                  <option value="fluent">Fluent</option>
                  <option value="native">Native</option>
                </select>
              </div>

              {/* Notice Period */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Notice Period
                </label>
                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="checkbox"
                    checked={!!filters.under_notice_period}
                    onChange={(e) => setFilters({ ...filters, under_notice_period: e.target.checked })}
                    className="rounded border-gray-300 text-primary-blue focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">Currently Serving Notice Period</span>
                </div>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={noticePeriodInput}
                    onChange={(e) => setNoticePeriodInput(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === "Enter" && (e.preventDefault(), addNoticePeriod())
                    }
                    placeholder="Add notice period value (e.g., 15 Days, Immediate)"
                    className="flex-1 px-3 py-2 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    onClick={addNoticePeriod}
                    className="px-4 py-2 bg-primary-blue text-white rounded-lg hover:bg-blue-700"
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {filters.notice_period_values.map((val) => (
                    <span
                      key={val}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-orange-100 dark:bg-orange-900 text-orange-800 dark:text-orange-200 rounded-full text-sm"
                    >
                      {val}
                      <button
                        onClick={() => removeNoticePeriod(val)}
                        className="hover:text-orange-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Experience & Activity */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                    Min Projects
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={filters.min_projects_count}
                    onChange={(e) => setFilters({ ...filters, min_projects_count: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                    Last Active Days
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={filters.last_active_days}
                    onChange={(e) => setFilters({ ...filters, last_active_days: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Social & Other */}
              <div className="space-y-2">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={!!filters.has_github}
                    onChange={(e) => setFilters({ ...filters, has_github: e.target.checked })}
                    className="rounded border-gray-300 text-primary-blue focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">Has GitHub</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={!!filters.has_linkedin}
                    onChange={(e) => setFilters({ ...filters, has_linkedin: e.target.checked })}
                    className="rounded border-gray-300 text-primary-blue focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">Has LinkedIn</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={!!filters.has_volunteer_experience}
                    onChange={(e) => setFilters({ ...filters, has_volunteer_experience: e.target.checked })}
                    className="rounded border-gray-300 text-primary-blue focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">Volunteer Experience</span>
                </label>
              </div>

              {/* Bucket Filters */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Filter by Bucket
                </label>
                <select
                  value={filters.bucket_id}
                  onChange={(e) => setFilters({ ...filters, bucket_id: parseInt(e.target.value) || 0 })}
                  className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 mb-2"
                >
                  <option value={0}>Any (Ignore Bucket)</option>
                  {buckets.map(b => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={filters.not_in_any_bucket}
                    onChange={(e) => setFilters({ ...filters, not_in_any_bucket: e.target.checked })}
                    className="rounded border-gray-300 text-primary-blue focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">Not in any bucket</span>
                </label>
              </div>

              {/* Employment Status Filters */}
              <div className="space-y-2">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={filters.open_to_work_only}
                    onChange={(e) =>
                      setFilters({
                        ...filters,
                        open_to_work_only: e.target.checked,
                      })
                    }
                    className="rounded border-gray-300 dark:border-gray-600"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">
                    Open to work only
                  </span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={filters.is_currently_employed === true}
                    onChange={(e) =>
                      setFilters({
                        ...filters,
                        is_currently_employed: e.target.checked
                          ? true
                          : undefined,
                      })
                    }
                    className="rounded border-gray-300 dark:border-gray-600"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">
                    Currently employed
                  </span>
                </label>
              </div>

              {/* Sort Controls */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                    Sort By
                  </label>
                  <select
                    value={filters.sort_by}
                    onChange={(e) =>
                      setFilters({ ...filters, sort_by: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="relevance">Relevance</option>
                    <option value="recent_activity">Recent Activity</option>
                    <option value="experience">Experience</option>
                    <option value="education">Education</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                    Sort Order
                  </label>
                  <select
                    value={filters.sort_order}
                    onChange={(e) =>
                      setFilters({
                        ...filters,
                        sort_order: e.target.value as "asc" | "desc",
                      })
                    }
                    className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="desc">Descending</option>
                    <option value="asc">Ascending</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="px-6 py-1 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 flex justify-end gap-3 rounded-b-xl">
              <button
                onClick={() => setShowAdvancedFilters(false)}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  handleSearch();
                  setShowAdvancedFilters(false);
                }}
                className="px-6 py-2 bg-primary-blue hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow-sm hover:shadow transition-all"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div >
      )}


      {/* Results Section */}
      {
        searchResults && (
          <div className="space-y-4">
            <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-4">
              {searchResults.results.map((result) => {
                const key = rowKey(result);
                const isIntro = !!result.is_intro_only;
                const isUnlocked =
                  result.is_unlocked || unlockedResumes.has(key);
                return (
                <div
                  key={key}
                  className="group relative rounded-xl border border-gray-200 dark:border-gray-700
                 bg-white dark:bg-[#282727]
                 p-4 shadow-sm
                 hover:shadow-xl hover:-translate-y-0.5
                 transition-all duration-200
                 flex flex-col"
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100 leading-tight truncate">
                          {result.full_name}
                        </h3>
                        <p className="text-xs font-medium text-primary-blue dark:text-blue-400 truncate">
                          {result.professional_title}
                        </p>
                        {isIntro && (
                          <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold
                           bg-amber-50 text-amber-700 border border-amber-200
                           dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-900/50">
                            <FileX className="w-3 h-3" />
                            No CV
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Select */}
                    <label className="flex items-center gap-1.5 text-[10px] text-gray-500 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={selectedResumes.has(key)}
                        onChange={() => toggleSelectResume(key)}
                        className="w-3.5 h-3.5 rounded border-gray-300"
                      />
                      Select
                    </label>
                  </div>

                  {/* Meta Info */}
                  <div className="grid grid-cols-2 gap-y-2 gap-x-2 text-xs text-gray-600 dark:text-gray-400 mb-3">
                    <div className="flex items-center gap-1.5 truncate">
                      <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      <span className="truncate">{result.location}</span>
                    </div>
                    {result.experience_years != null && (
                      <div className="flex items-center gap-1.5 truncate">
                        <Briefcase className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span className="truncate">{result.experience_years} yrs</span>
                      </div>
                    )}
                    {result.highest_education && (
                      <div className="flex items-center gap-1.5 truncate">
                        <GraduationCap className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span className="truncate">{result.highest_education}</span>
                      </div>
                    )}
                    {result.current_company && (
                      <div className="flex items-center gap-1.5 col-span-2 truncate">
                        <Award className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span className="truncate">{result.current_company}</span>
                      </div>
                    )}
                    {result.notice_period && (
                      <div className="flex items-center gap-1.5 col-span-2 truncate">
                        <CalendarClock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span className="truncate">{result.notice_period}</span>
                      </div>
                    )}
                  </div>

                  {/* Skills */}
                  {result.skills && result.skills.length > 0 && (
                    <div className="mb-4">
                      <p className="text-[10px] font-semibold tracking-wide text-gray-500 dark:text-gray-400 uppercase mb-1.5">
                        Skills
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {result.skills.slice(0, 4).map((skill, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded-full text-[10px] font-medium
                           bg-blue-50 text-blue-700
                           dark:bg-blue-900/30 dark:text-blue-300 border border-blue-100 dark:border-blue-900/50"
                          >
                            {skill}
                          </span>
                        ))}
                        {result.skills.length > 4 && (
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-medium
                               bg-gray-100 dark:bg-gray-800
                               text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700"
                          >
                            +{result.skills.length - 4}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Intro candidates have no resume-derived skills/experience */}
                  {isIntro && (
                    <div className="mb-4">
                      <p className="text-[10px] text-gray-400 dark:text-gray-500 italic">
                        Onboarding profile — unlock to reveal full contact details.
                      </p>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="mt-auto">
                    {isUnlocked ? (
                      <>
                      <button
                        onClick={() =>
                          isIntro
                            ? handleViewIntro(result)
                            : result.resume_id != null &&
                              handleDownloadResume(result.resume_id)
                        }
                        disabled={loadingResumeDetail.has(key)}
                        className="w-full px-3 py-1.5 rounded-lg text-xs font-semibold
                       bg-emerald-600 hover:bg-emerald-700
                       text-white shadow-sm transition flex items-center justify-center gap-1.5
                       disabled:opacity-50"
                      >
                        {loadingResumeDetail.has(key) ? (
                          <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                        {isIntro ? "View Profile" : "View CV"}
                      </button>
                      {canInvite && (
                        <button
                          onClick={() => setInviting([{ name: result.full_name || "this candidate", user_id: result.user_id ?? undefined, resume_id: result.resume_id ?? undefined }])}
                          className="mt-1.5 w-full px-3 py-1.5 rounded-lg text-xs font-semibold border border-primary-blue text-primary-blue
                         hover:bg-blue-50 dark:hover:bg-blue-900/20 transition flex items-center justify-center gap-1.5"
                        >
                          <MailPlus className="w-3.5 h-3.5" /> Invite to apply
                        </button>
                      )}
                      </>
                    ) : (
                      <button
                        onClick={() =>
                          isIntro
                            ? handleUnlockIntro(result)
                            : result.resume_id != null &&
                              handleUnlockResume(result.resume_id)
                        }
                        disabled={
                          unlockingIds.has(key) ||
                          !creditsStatus ||
                          creditsStatus.credits_remaining < 1
                        }
                        className="w-full px-3 py-1.5 rounded-lg text-xs font-semibold
                       bg-gradient-to-r from-primary-blue to-indigo-600
                       hover:from-blue-700 hover:to-indigo-700
                       text-white shadow-sm transition
                       disabled:opacity-50 flex items-center justify-center gap-1.5"
                      >
                        {unlockingIds.has(key) ? (
                          <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5" />
                        )}
                        {isIntro ? "Unlock Profile (1)" : "Unlock (1)"}
                      </button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>

            {/* Pagination */}
            {searchResults.total_pages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-6">
                <button
                  onClick={() => {
                    const newPage = Math.max(1, filters.page - 1);
                    handleSearch({ page: newPage });
                  }}
                  disabled={filters.page === 1}
                  className="p-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <span className="text-sm text-gray-600 dark:text-gray-400">
                  Page {filters.page} of {searchResults.total_pages}
                </span>
                <button
                  onClick={() => {
                    const newPage = Math.min(
                      searchResults.total_pages,
                      filters.page + 1,
                    );
                    handleSearch({ page: newPage });
                  }}
                  disabled={filters.page === searchResults.total_pages}
                  className="p-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>
        )
      }

      {/* Bucket Modal */}
      {
        showBucketModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white dark:bg-[#282727] rounded-xl shadow-xl max-w-md w-full max-h-[80vh] overflow-hidden flex flex-col">
              {/* Modal Header */}
              <div className="px-6 py-4 bg-[#2F4269] border-b border-gray-800 rounded-t-xl">
                <h2 className="text-xl font-semibold text-white">
                  Add to Bucket
                </h2>
                <p className="text-sm text-white/70 mt-1">
                  {selectedResumes.size} resume
                  {selectedResumes.size > 1 ? "s" : ""} selected
                </p>
              </div>

              {/* Modal Body */}
              <div className="p-6 overflow-y-auto flex-1">
                {!showCreateBucket ? (
                  <div className="space-y-4">
                    {/* Bucket List */}
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                        Select a bucket
                      </label>
                      {buckets.length > 0 ? (
                        <div className="space-y-2 max-h-60 overflow-y-auto">
                          {buckets.map((bucket) => (
                            <label
                              key={bucket.id}
                              className="flex items-center gap-3 p-3 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer"
                            >
                              <input
                                type="radio"
                                name="bucket"
                                value={bucket.id}
                                checked={selectedBucketId === bucket.id}
                                onChange={() => setSelectedBucketId(bucket.id)}
                                className="w-4 h-4 text-primary-blue"
                              />
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  {bucket.color && (
                                    <div
                                      className="w-3 h-3 rounded-full"
                                      style={{ backgroundColor: bucket.color }}
                                    />
                                  )}
                                  <span className="font-medium text-gray-900 dark:text-gray-100">
                                    {bucket.name}
                                  </span>
                                </div>
                                <span className="text-xs text-gray-500">
                                  {bucket.item_count} items
                                </span>
                              </div>
                            </label>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-gray-500 text-center py-4">
                          No buckets yet. Create one to organize your resumes.
                        </p>
                      )}
                    </div>

                    {/* Create New Bucket Button */}
                    <button
                      onClick={() => setShowCreateBucket(true)}
                      className="w-full px-4 py-2 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-300 hover:border-blue-500 hover:text-primary-blue dark:hover:text-blue-400 transition-colors flex items-center justify-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      Create New Bucket
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Bucket Name
                      </label>
                      <input
                        type="text"
                        value={newBucketName}
                        onChange={(e) => setNewBucketName(e.target.value)}
                        placeholder="e.g., Senior Developers"
                        className="w-full px-4 py-2 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        autoFocus
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setShowCreateBucket(false)}
                        className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleCreateBucket}
                        disabled={isCreatingBucket}
                        className="flex-1 px-4 py-2 bg-primary-blue text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                      >
                        {isCreatingBucket ? "Creating..." : "Create"}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 flex gap-3">
                <button
                  onClick={() => {
                    setShowBucketModal(false);
                    setShowCreateBucket(false);
                    setSelectedBucketId(null);
                    setNewBucketName("");
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  Cancel
                </button>
                {!showCreateBucket && (
                  <button
                    onClick={handleAddToBucket}
                    disabled={!selectedBucketId || addingToBucket}
                    className="flex-1 px-4 py-2 bg-primary-blue text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                  >
                    {addingToBucket ? "Adding..." : "Add to Bucket"}
                  </button>
                )}
              </div>
            </div>
          </div>
        )
      }
      {/* Search History Modal */}
      {
        showHistoryModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-6xl max-h-[90vh] flex flex-col animate-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between px-6 py-4 bg-[#2F4269] border-b border-gray-800 rounded-t-xl">
                <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                  <History className="w-5 h-5" />
                  Search History
                </h3>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 text-white text-sm cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={historyFavoritesOnly}
                      onChange={(e) => fetchSearchHistory(1, historyPageSize, historySortBy, e.target.checked)}
                      className="rounded border-gray-600 bg-gray-700 text-blue-500 focus:ring-blue-500 w-4 h-4"
                    />
                    Favorites Only
                  </label>
                  <select
                    value={historySortBy}
                    onChange={(e) => fetchSearchHistory(1, historyPageSize, e.target.value, historyFavoritesOnly)}
                    className="bg-gray-800 border border-gray-700 text-white text-sm rounded-lg focus:ring-blue-500 block p-2"
                  >
                    <option value="last_used">Last Used</option>
                    <option value="created">Created</option>
                    <option value="use_count">Most Used</option>
                    <option value="name">Name A-Z</option>
                  </select>
                  <button
                    onClick={() => setShowHistoryModal(false)}
                    className="text-white/70 hover:text-white transition-colors ml-2"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                {historyLoading ? (
                  <div className="flex justify-center p-8">
                    <div className="w-8 h-8 border-4 border-primary-blue border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : historyError ? (
                  <div className="text-center text-red-500 py-8">
                    {historyError}
                  </div>
                ) : !searchHistory || searchHistory.length === 0 ? (
                  <div className="text-center text-gray-500 dark:text-gray-400 py-8">
                    No search history found.
                  </div>
                ) : (
                  <div className="space-y-4 grid grid-cols-2 gap-4">
                    {searchHistory.map((item) => (
                      <div
                        key={item.id}
                        className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg hover:border-blue-500 transition-colors bg-gray-50 dark:bg-gray-900/50 cursor-pointer"
                        onClick={() => handleLoadHistoryItem(item.id)}
                      >
                        <div className="flex justify-between items-start gap-4">
                          <div className="flex-1">
                            {/* Search Name/Title */}
                            <div className="flex items-center gap-2 mb-2">
                              {editingSearchId === item.id ? (
                                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                  <input
                                    type="text"
                                    value={editingSearchName}
                                    onChange={(e) => setEditingSearchName(e.target.value)}
                                    className="px-2 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                                    placeholder="Enter custom name (or leave empty)"
                                    autoFocus
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") handleRenameSearch(item.id, editingSearchName);
                                      if (e.key === "Escape") setEditingSearchId(null);
                                    }}
                                  />
                                  <button onClick={() => handleRenameSearch(item.id, editingSearchName)} className="p-1 rounded bg-blue-100 text-blue-600 hover:bg-blue-200">
                                    <Check className="w-4 h-4" />
                                  </button>
                                  <button onClick={() => setEditingSearchId(null)} className="p-1 rounded bg-gray-200 text-gray-600 hover:bg-gray-300">
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <h4 className="font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                                    {item.custom_name || item.search_name || "Untitled Search"}
                                  </h4>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingSearchId(item.id);
                                      setEditingSearchName(item.custom_name || "");
                                    }}
                                    className="p-1 text-gray-400 hover:text-blue-500 transition-colors"
                                    title="Rename search"
                                  >
                                    <Edit2 className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                            </div>

                            {/* Filter badges */}
                            <div className="flex flex-wrap gap-2 mb-3">
                              {item.search_filters &&
                                Object.entries(item.search_filters).map(
                                  ([key, value]) => {
                                    // Skip internal/pagination fields
                                    if (
                                      !value ||
                                      key === "page" ||
                                      key === "limit" ||
                                      key === "page_size" ||
                                      key === "sort_by" ||
                                      key === "sort_order" ||
                                      key === "skills_match_all" ||
                                      key === "not_in_any_bucket" ||
                                      key === "open_to_work_only"
                                    )
                                      return null;

                                    // Format the display value
                                    let displayValue = String(value);
                                    if (Array.isArray(value)) {
                                      displayValue = value.join(", ");
                                    } else if (typeof value === "boolean") {
                                      displayValue = value ? "Yes" : "No";
                                    }

                                    return (
                                      <span
                                        key={key}
                                        className="px-2 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs rounded-full"
                                      >
                                        {key.replace(/_/g, " ")}: {displayValue}
                                      </span>
                                    );
                                  },
                                )}
                            </div>

                            {/* Metadata */}
                            <div className="flex flex-wrap items-center gap-4 text-sm text-gray-500 dark:text-gray-400">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {apiDate(item.created_at).toLocaleDateString()}
                              </span>
                              <span>{item.latest_result_count} results</span>
                              <span>
                                Used {item.use_count}{" "}
                                {item.use_count === 1 ? "time" : "times"}
                              </span>
                              {item.result_count_change != null &&
                                item.result_count_change !== 0 && (
                                  <span
                                    className={`flex items-center gap-1 ${item.result_count_change > 0
                                      ? "text-green-600 dark:text-green-400"
                                      : "text-red-600 dark:text-red-400"
                                      }`}
                                  >
                                    <TrendingUp className="w-3 h-3" />
                                    {item.result_count_change > 0 ? "+" : ""}
                                    {item.result_count_change}
                                  </span>
                                )}
                            </div>
                          </div>

                          {/* Actions */}
                          <div className="flex gap-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleFavorite(item);
                              }}
                              className={`p-2 rounded-lg transition-colors ${item.is_favorite ? "text-yellow-500 hover:bg-yellow-50 dark:hover:bg-yellow-900/20" : "text-gray-400 hover:text-yellow-500 hover:bg-yellow-50 dark:hover:bg-yellow-900/20"}`}
                              title={item.is_favorite ? "Remove from favorites" : "Add to favorites"}
                            >
                              <Star className={`w-4 h-4 ${item.is_favorite ? "fill-current" : ""}`} />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleShowTrend(item.id);
                              }}
                              className="p-2 text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/20 rounded-lg transition-colors"
                              title="View Trend"
                            >
                              <TrendingUp className="w-4 h-4" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRerunSearch(item.id);
                              }}
                              className="px-3 py-1.5 bg-primary-blue hover:bg-blue-700 text-white text-sm rounded-lg flex items-center gap-1 transition-colors"
                            >
                              <RotateCw className="w-3 h-3" />
                              Rerun
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Pagination */}
              {searchHistory.length > 0 && (
                <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 flex flex-wrap items-center justify-between rounded-b-xl gap-4">
                  <span className="text-sm text-gray-600 dark:text-gray-400">
                    Showing {(historyPage - 1) * historyPageSize + 1} to {Math.min(historyPage * historyPageSize, historyTotalCount)} of {historyTotalCount}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      disabled={historyPage === 1}
                      onClick={() => fetchSearchHistory(historyPage - 1, historyPageSize, historySortBy, historyFavoritesOnly)}
                      className="p-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4 text-gray-700 dark:text-gray-300" />
                    </button>
                    <select
                      value={historyPageSize}
                      onChange={(e) => fetchSearchHistory(1, Number(e.target.value), historySortBy, historyFavoritesOnly)}
                      className="p-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-sm text-gray-700 dark:text-gray-300 focus:ring-blue-500"
                    >
                      <option value="10">10 / page</option>
                      <option value="20">20 / page</option>
                      <option value="50">50 / page</option>
                      <option value="100">100 / page</option>
                    </select>
                    <button
                      disabled={historyPage * historyPageSize >= historyTotalCount}
                      onClick={() => fetchSearchHistory(historyPage + 1, historyPageSize, historySortBy, historyFavoritesOnly)}
                      className="p-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 transition-colors"
                    >
                      <ChevronRight className="w-4 h-4 text-gray-700 dark:text-gray-300" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      }

      {/* Trend Modal */}
      {
        showTrendModal && trendData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-2xl animate-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between px-6 py-4 bg-[#2F4269] border-b border-gray-800 rounded-t-xl">
                <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-white" />
                  Search Result Trend
                </h3>
                <button
                  onClick={() => setShowTrendModal(false)}
                  className="text-white/70 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6">
                {trendLoading ? (
                  <div className="flex justify-center p-8">
                    <div className="w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex justify-between items-center mb-4">
                      <span className="text-sm text-gray-500">
                        Total Records: {trendData.total_records}
                      </span>
                    </div>
                    <div className="relative h-64 border-l border-b border-gray-300 dark:border-gray-600">
                      <div className="absolute inset-0 flex items-end justify-around px-2">
                        {trendData.history?.map((point, index) => {
                          const history = trendData.history || [];
                          const maxCount = Math.max(
                            ...history.map((h) => h.result_count),
                            1,
                          );
                          const height = (point.result_count / maxCount) * 100;
                          return (
                            <div
                              key={index}
                              className="flex flex-col items-center group w-8"
                            >
                              <div
                                className="w-full bg-purple-500 rounded-t transition-all group-hover:bg-purple-600 relative"
                                style={{ height: `${height}%` }}
                              >
                                <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10">
                                  {point.result_count} results
                                  <br />
                                  {new Date(
                                    point.recorded_at,
                                  ).toLocaleDateString()}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <div className="flex justify-between text-xs text-gray-500 mt-2 px-2">
                      {trendData.history?.length > 0 && (
                        <>
                          <span>
                            {new Date(
                              trendData.history[0].recorded_at,
                            ).toLocaleDateString()}
                          </span>
                          <span>
                            {new Date(
                              trendData.history[trendData.history.length - 1]
                                .recorded_at,
                            ).toLocaleDateString()}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      }
      {/* Invite to apply: mounted at the page level so it opens from any result card. */}
      {inviting && <InviteDialog people={inviting} onClose={() => setInviting(null)} />}
      <ResumeDetailModal
        isOpen={showResumeModal}
        onClose={() => {
          setShowResumeModal(false);
          setResumeDetailData(null);
          setIntroDetailData(null);
          setCurrentResumeIsIntro(false);
        }}
        resumeData={resumeDetailData}
        introData={introDetailData}
        isIntro={currentResumeIsIntro}
        onDownloadPDF={handleDownloadPDF}
        onNavigateNext={handleNavigateNext}
        onNavigatePrevious={handleNavigatePrevious}
        hasNext={
          searchResults?.results
            ? currentResumeIndex < searchResults.results.length - 1
            : false
        }
        hasPrevious={currentResumeIndex > 0}
        currentIndex={currentResumeIndex}
        totalCount={searchResults?.results?.length || 0}
        isNavigating={isNavigating}
        isLocked={currentResumeIsLocked}
        onUnlock={handleUnlockFromModal}
        unlocking={
          searchResults?.results?.[currentResumeIndex]
            ? unlockingIds.has(
              rowKey(searchResults.results[currentResumeIndex]),
            )
            : false
        }
        lockedResumeInfo={lockedResumeInfo}
      />
    </div >
  );
}
