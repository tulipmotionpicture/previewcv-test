"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ClipboardList, Download, KanbanSquare, ListChecks, MessageSquare, MessagesSquare, Search, Settings2, SlidersHorizontal, Table2, Users, X } from "lucide-react";
import type { Job } from "@/types/api";
import type { AtsCard, AtsSort, AtsStage, AtsTag, AtsTemplate, AtsTier, SavedFilter } from "@/types/ats";
import type { TeamPerson } from "@/types/team";
import { atsApi } from "@/lib/atsApi";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import { teamApi } from "@/lib/teamApi";
import { canMoveToStage } from "@/lib/applicationStatus";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import PipelineBoard from "./PipelineBoard";
import ApplicantTable from "./ApplicantTable";
import CandidateDrawer from "./CandidateDrawer";
import MoveDialog, { type MoveOptions, type PendingMove } from "./MoveDialog";
import { movedMessage, needsMoveDialog } from "./stageRules";
import StageEditor from "./StageEditor";
import HiringTeamDialog from "./HiringTeamDialog";
import TemplatesManager from "./TemplatesManager";
import BulkBar from "./BulkBar";
import MoreFilters, { profileFilterCount, type ProfileFilters } from "./MoreFilters";
import SavedFiltersMenu from "./SavedFiltersMenu";
import InvitationsButton from "./InvitationsButton";
import ScreeningQuestionsDialog from "./ScreeningQuestionsDialog";
import JobQuestionKitDialog from "./JobQuestionKitDialog";
import { BTN_SECONDARY, CARD, INPUT, errorMessage } from "./atsUi";
import { downloadCvs } from "./cvDownload";
import JobDiscussionDrawer from "@/components/recruiter/jobs-org/JobDiscussionDrawer";

interface Props {
  jobs: Job[];
  initialJobId: number | null;
  /** Opens the existing full profile + resume viewer. */
  onOpenResume: (applicationId: number) => void;
  onUpgrade: () => void;
}

const COLUMN_PAGE = 20;
const TABLE_PAGE = 20;
const TIERS: { key: AtsTier | ""; label: string }[] = [
  { key: "", label: "All tiers" },
  { key: "excellent", label: "Excellent" },
  { key: "good", label: "Good" },
  { key: "fair", label: "Fair" },
  { key: "weak", label: "Weak" },
];

export default function PipelinePage({ jobs, initialJobId, onOpenResume, onUpgrade }: Props) {
  const { can, teamsEnabled } = useRecruiterAuth();
  const toast = useToast();

  const [jobId, setJobId] = useState<number | null>(initialJobId ?? jobs[0]?.id ?? null);
  const [view, setView] = useState<"board" | "table">("board");
  const [stages, setStages] = useState<AtsStage[]>([]);
  const [access, setAccess] = useState<{ applicants_per_job: number | null; total_applicants: number; is_capped: boolean } | null>(null);
  const [loading, setLoading] = useState(false);

  // Filters (server-side).
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<AtsSort>("recent");
  const [tagId, setTagId] = useState<number | "">("");
  const [assignee, setAssignee] = useState("");
  const [minScore, setMinScore] = useState(0);
  const [tier, setTier] = useState<AtsTier | "">("");
  const [more, setMore] = useState<ProfileFilters>({});
  const [showMore, setShowMore] = useState(false);
  const moreCount = profileFilterCount(more);

  // Board: cards per stage and how many each column shows.
  const [columns, setColumns] = useState<Record<number, AtsCard[]>>({});
  const [columnLimit, setColumnLimit] = useState<Record<number, number>>({});
  // Table: one page.
  const [rows, setRows] = useState<AtsCard[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [total, setTotal] = useState(0);

  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [openId, setOpenId] = useState<number | null>(null);
  // The drawer was opened by moving a card to Offer: it starts on the offer.
  const [openForOffer, setOpenForOffer] = useState(false);
  const openCard = useCallback((id: number | null) => {
    setOpenForOffer(false);
    setOpenId(id);
  }, []);
  const [pending, setPending] = useState<PendingMove | null>(null);
  const [editingStages, setEditingStages] = useState(false);
  const [editingTeam, setEditingTeam] = useState(false);
  const [editingScreening, setEditingScreening] = useState(false);
  const [editingKit, setEditingKit] = useState(false);
  const [editingTemplates, setEditingTemplates] = useState(false);
  const [downloading, setDownloading] = useState(false);

  // Team discussion about the job (job notes). Notification links add ?discussion=1.
  const canDiscuss = teamsEnabled && can("notes.view");
  const searchParams = useSearchParams();
  const discussionParam = searchParams?.get("discussion") === "1";
  // Links from tasks and emails: ?application=<id> opens that candidate.
  const applicationParam = Number(searchParams?.get("application")) || null;
  const openedFromLink = useRef<number | null>(null);
  useEffect(() => {
    if (applicationParam && openedFromLink.current !== applicationParam) {
      openedFromLink.current = applicationParam;
      openCard(applicationParam);
    }
  }, [applicationParam, openCard]);
  const [discussing, setDiscussing] = useState(false);
  useEffect(() => {
    if (discussionParam) setDiscussing(true);
  }, [discussionParam]);

  const [tags, setTags] = useState<AtsTag[]>([]);
  const [templates, setTemplates] = useState<AtsTemplate[]>([]);
  const [people, setPeople] = useState<TeamPerson[]>([]);

  useEffect(() => {
    if (initialJobId) setJobId(initialJobId);
  }, [initialJobId]);
  useEffect(() => {
    if (!jobId && jobs.length) setJobId(jobs[0].id);
  }, [jobs, jobId]);

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => setQ(qInput.trim()), 350);
    return () => clearTimeout(t);
  }, [qInput]);

  const loadLookups = useCallback(async () => {
    atsApi.tags().then(setTags).catch(() => {});
    if (can("applicants.message") || can("settings.messages") || can("settings.stages")) atsApi.templates().then(setTemplates).catch(() => {});
    if (teamsEnabled) teamApi.directory().then(setPeople).catch(() => {});
  }, [can, teamsEnabled]);
  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  const filters = useMemo(
    () => ({
      q: q || undefined,
      sort,
      tag_id: tagId ? [tagId] : undefined,
      assignee: assignee || undefined,
      min_score: minScore || undefined,
      tier: tier || undefined,
      ...more,
    }),
    [q, sort, tagId, assignee, minScore, tier, more],
  );

  const applySaved = (f: SavedFilter["filters"]) => {
    setQInput(f.q || "");
    setSort(f.sort || "recent");
    setTagId(f.tag_id?.[0] ?? "");
    setAssignee(f.assignee || "");
    setMinScore(f.min_score || 0);
    setTier(f.tier || "");
    setMore({
      location: f.location,
      skills: f.skills,
      education: f.education,
      notice_period: f.notice_period,
      keyword: f.keyword,
      current_salary_min: f.current_salary_min,
      current_salary_max: f.current_salary_max,
      expected_salary_min: f.expected_salary_min,
      expected_salary_max: f.expected_salary_max,
      screening: f.screening,
    });
  };
  const anyFilter = Boolean(qInput || tagId || assignee || minScore || tier || sort !== "recent" || moreCount);

  // Showing a toast re-creates the toast object; a ref keeps that from reloading the board.
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  });

  const requestId = useRef(0);
  const load = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!jobId) return;
    const id = ++requestId.current;
    if (!opts?.quiet) setLoading(true);
    try {
      if (view === "table") {
        // The table shows the AI verdict per applicant (cached for 7 days on the server).
        const res = await atsApi.applications(jobId, { ...filters, page, limit: TABLE_PAGE, include_insights: true });
        if (id !== requestId.current) return;
        setStages(res.stages);
        setAccess(res.access);
        setRows(res.items);
        setTotal(res.pagination.total);
        setTotalPages(res.pagination.total_pages);
      } else {
        // One call learns the stages, then one call per column.
        const first = await atsApi.applications(jobId, { ...filters, limit: 1 });
        if (id !== requestId.current) return;
        setStages(first.stages);
        setAccess(first.access);
        const lists = await Promise.all(
          first.stages.map((s) =>
            atsApi.applications(jobId, { ...filters, stage_id: s.id, limit: columnLimit[s.id] ?? COLUMN_PAGE }),
          ),
        );
        if (id !== requestId.current) return;
        const next: Record<number, AtsCard[]> = {};
        first.stages.forEach((s, i) => (next[s.id] = lists[i].items));
        setColumns(next);
      }
    } catch (e) {
      if (id === requestId.current) toastRef.current.error(errorMessage(e, "Couldn't load applicants"));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [jobId, view, filters, page, columnLimit]);

  useEffect(() => {
    load();
  }, [load]);

  // Teammates moving, tagging, messaging or interviewing candidates of this job.
  useLiveUpdates(
    (e) => ["application", "interview", "message", "note", "stages", "invitation"].includes(e.t) && (e.job == null || e.job === jobId),
    () => load({ quiet: true }),
  );

  // A new job or new filters start from the top with nothing selected.
  useEffect(() => {
    setSelected(new Set());
    setPage(1);
    setColumnLimit({});
  }, [jobId, filters, view]);

  const stageById = useMemo(() => new Map(stages.map((s) => [s.id, s])), [stages]);

  /** Can the signed-in person move a candidate to this stage? */
  const canMoveTo = useCallback(
    (card: AtsCard, stage: AtsStage) => canMoveToStage(can, card.status, stage),
    [can],
  );

  const requestMove = (card: AtsCard, stage: AtsStage) => {
    if (card.stage_id === stage.id) return;
    if (!canMoveTo(card, stage)) {
      toast.error(
        stage.maps_to_status === "applied"
          ? "Candidates can't go back to the first stage."
          : `Your role can't move candidates to ${stage.name}.`,
      );
      return;
    }
    if (stage.maps_to_status === "offered" && card.status !== "offered" && !can("offers.manage")) {
      setPending({ card, from: card.stage_id ? stageById.get(card.stage_id) : undefined, to: stage });
      return;
    }
    if (stage.maps_to_status === "offered" && card.status !== "offered") {
      // Candidates reach Offer when their letter is sent (that's also when they're told), so
      // open the offer rather than moving the card.
      setOpenForOffer(true);
      setOpenId(card.id);
      return;
    }
    const from = card.stage_id ? stageById.get(card.stage_id) : undefined;
    const move = { card, from, to: stage };
    if (needsMoveDialog(card.status, stage)) setPending(move);
    else void doMove(move, {});
  };

  const doMove = async (move: PendingMove, opts: MoveOptions) => {
    const { card, to } = move;
    // Optimistic on the board: the card jumps columns at once.
    if (view === "board") {
      setColumns((prev) => {
        const next = { ...prev };
        if (card.stage_id) next[card.stage_id] = (next[card.stage_id] || []).filter((c) => c.id !== card.id);
        next[to.id] = [{ ...card, stage_id: to.id, status: to.maps_to_status }, ...(next[to.id] || [])];
        return next;
      });
      setStages((prev) =>
        prev.map((s) =>
          s.id === to.id ? { ...s, count: (s.count ?? 0) + 1 } : s.id === card.stage_id ? { ...s, count: Math.max(0, (s.count ?? 1) - 1) } : s,
        ),
      );
    }
    try {
      const r = await atsApi.move(card.id, to.id, opts);
      toast.success(movedMessage(card.applicant.full_name, to.name, r.new_owner));
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't move the candidate"));
    } finally {
      load();
    }
  };

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const job = jobs.find((j) => j.id === jobId);
  const members = people.filter((p) => p.member_id);

  if (!jobs.length) {
    return (
      <div className={`${CARD} p-10 text-center text-sm text-gray-600 dark:text-gray-300`}>
        Post a job to start tracking applicants here.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Hiring pipeline</h1>
          <p className="text-sm text-[#60768D] dark:text-gray-400">
            Move candidates through your stages. Candidates are told when they reach a stage that notifies them.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Job"
            className={`${INPUT} max-w-[280px]`}
            value={jobId ?? ""}
            onChange={(e) => setJobId(Number(e.target.value))}
          >
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </select>
          <div className="inline-flex rounded-lg border border-gray-200 dark:border-gray-600 p-0.5" role="tablist">
            {(["board", "table"] as const).map((v) => (
              <button
                key={v}
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${
                  view === v
                    ? "bg-primary-blue text-white"
                    : "text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50"
                }`}
              >
                {v === "board" ? <KanbanSquare className="h-4 w-4" /> : <Table2 className="h-4 w-4" />}
                {v === "board" ? "Board" : "Table"}
              </button>
            ))}
          </div>
          {jobId && can("applicants.download") && (
            <button
              className={BTN_SECONDARY}
              disabled={downloading}
              onClick={async () => {
                setDownloading(true);
                await downloadCvs(jobId, undefined, toast);
                setDownloading(false);
              }}
            >
              <Download className="h-4 w-4" /> {downloading ? "Preparing…" : "All CVs"}
            </button>
          )}
          {jobId && <InvitationsButton jobId={jobId} />}
          {jobId && canDiscuss && (
            <button className={BTN_SECONDARY} onClick={() => setDiscussing(true)}>
              <MessagesSquare className="h-4 w-4" /> Discussion
            </button>
          )}
          {jobId && (
            <button className={BTN_SECONDARY} onClick={() => setEditingTeam(true)}>
              <Users className="h-4 w-4" /> Hiring team
            </button>
          )}
          {/* A hiring setting: the owner, admins, hiring managers and anyone given it. */}
          {jobId && can("settings.stages") && (
            <button className={BTN_SECONDARY} onClick={() => setEditingStages(true)}>
              <Settings2 className="h-4 w-4" /> Stages
            </button>
          )}
          {jobId && can("jobs.edit") && (
            <button className={BTN_SECONDARY} onClick={() => setEditingScreening(true)}>
              <ClipboardList className="h-4 w-4" /> Application questions
            </button>
          )}
          {jobId && can("jobs.edit") && (
            <button className={BTN_SECONDARY} onClick={() => setEditingKit(true)}>
              <ListChecks className="h-4 w-4" /> Interview kit
            </button>
          )}
          {(can("applicants.message") || can("settings.messages")) && (
            <button className={BTN_SECONDARY} onClick={() => setEditingTemplates(true)}>
              <MessageSquare className="h-4 w-4" /> Templates
            </button>
          )}
        </div>
      </div>

      {/* Plan cap */}
      {access?.is_capped && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-100">
          <span>
            Your plan shows the first {access.applicants_per_job} of {access.total_applicants} applicants for this job.
          </span>
          {can("billing.manage") && (
            <button onClick={onUpgrade} className="font-semibold underline">
              Upgrade to see everyone
            </button>
          )}
        </div>
      )}

      {/* Filters */}
      <div className={`${CARD} flex flex-wrap items-center gap-2 p-3`}>
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            className={`${INPUT} w-full pl-9`}
            placeholder="Search name or email"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
          />
        </div>
        <select aria-label="Sort" className={INPUT} value={sort} onChange={(e) => setSort(e.target.value as AtsSort)}>
          <option value="recent">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="relevance">Best match</option>
          <option value="experience">Most experienced</option>
          <option value="name">Name A–Z</option>
        </select>
        <select
          aria-label="Tag"
          className={INPUT}
          value={tagId}
          onChange={(e) => setTagId(e.target.value ? Number(e.target.value) : "")}
        >
          <option value="">Any tag</option>
          {tags.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        {teamsEnabled && (
          <select aria-label="Assigned to" className={INPUT} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="">Anyone</option>
            <option value="me">Assigned to me</option>
            <option value="none">Unassigned</option>
            {members.map((p) => (
              <option key={p.key} value={p.member_id!}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Minimum match"
          className={INPUT}
          value={minScore}
          onChange={(e) => setMinScore(Number(e.target.value))}
        >
          <option value={0}>Any match</option>
          <option value={50}>Match 50+</option>
          <option value={75}>Match 75+</option>
        </select>
        <button
          className={`${BTN_SECONDARY} ${moreCount ? "border-primary-blue text-primary-blue" : ""}`}
          aria-expanded={showMore}
          onClick={() => setShowMore((v) => !v)}
        >
          <SlidersHorizontal className="h-4 w-4" /> More filters{moreCount ? ` (${moreCount})` : ""}
        </button>
        <SavedFiltersMenu
          current={{ ...filters, tag_id: tagId ? [tagId] : undefined }}
          hasFilters={anyFilter}
          onApply={applySaved}
        />
        {anyFilter && (
          <button
            className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
            onClick={() => {
              setQInput("");
              setTagId("");
              setAssignee("");
              setMinScore(0);
              setTier("");
              setSort("recent");
              setMore({});
            }}
          >
            <X className="h-4 w-4" /> Clear
          </button>
        )}
      </div>

      {showMore && (
        <MoreFilters
          withScreening
          value={more}
          onApply={(next) => {
            setMore(next);
            setShowMore(false);
          }}
          onClose={() => setShowMore(false)}
        />
      )}

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Match tier">
        {TIERS.map((t) => (
          <button
            key={t.key || "all"}
            onClick={() => setTier(t.key)}
            aria-pressed={tier === t.key}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              tier === t.key
                ? "bg-primary-blue text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {selected.size > 0 && jobId && (
        <BulkBar
          jobId={jobId}
          count={selected.size}
          ids={[...selected]}
          stages={stages}
          tags={tags}
          templates={templates}
          members={members}
          onDone={() => {
            setSelected(new Set());
            load();
            loadLookups();
          }}
          onClear={() => setSelected(new Set())}
        />
      )}

      {view === "board" ? (
        <PipelineBoard
          stages={stages}
          columns={columns}
          loading={loading}
          selected={selected}
          onToggle={toggle}
          onOpen={openCard}
          onDrop={requestMove}
          canMoveTo={canMoveTo}
          onLoadMore={(stageId) =>
            setColumnLimit((prev) => ({ ...prev, [stageId]: (prev[stageId] ?? COLUMN_PAGE) + COLUMN_PAGE }))
          }
        />
      ) : (
        <ApplicantTable
          rows={rows}
          stages={stages}
          loading={loading}
          selected={selected}
          onToggle={toggle}
          onToggleAll={(ids, on) =>
            setSelected((prev) => {
              const next = new Set(prev);
              ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
              return next;
            })
          }
          onOpen={openCard}
          onOpenResume={onOpenResume}
          onMove={requestMove}
          canMoveTo={canMoveTo}
          page={page}
          totalPages={totalPages}
          total={total}
          onPage={setPage}
        />
      )}

      {openId && (
        <CandidateDrawer
          key={`${openId}-${openForOffer ? "offer" : "view"}`}
          applicationId={openId}
          startOffer={openForOffer}
          tags={tags}
          templates={templates}
          members={members}
          onClose={() => openCard(null)}
          onChanged={() => {
            load();
            loadLookups();
          }}
          onOpenResume={() => onOpenResume(openId)}
          canMoveTo={canMoveTo}
          jobs={jobs}
        />
      )}

      {pending && (
        <MoveDialog
          jobId={jobId}
          move={pending}
          templates={templates}
          canMessage={can("applicants.message")}
          onCancel={() => setPending(null)}
          onConfirm={(opts) => {
            const m = pending;
            setPending(null);
            void doMove(m, opts);
          }}
        />
      )}

      {editingScreening && jobId && (
        <ScreeningQuestionsDialog
          jobId={jobId}
          jobTitle={job?.title || ""}
          onClose={() => setEditingScreening(false)}
        />
      )}
      {editingKit && jobId && (
        <JobQuestionKitDialog jobId={jobId} jobTitle={job?.title || ""} onClose={() => setEditingKit(false)} />
      )}
      {editingTeam && jobId && (
        <HiringTeamDialog jobId={jobId} jobTitle={job?.title || ""} canEdit={can("jobs.team")} onClose={() => setEditingTeam(false)} />
      )}
      {editingStages && jobId && (
        <StageEditor
          jobId={jobId}
          jobTitle={job?.title || ""}
          stages={stages}
          templates={templates}
          canManageLists={can("settings.stages")}
          onClose={() => setEditingStages(false)}
          onSaved={(next) => {
            setStages(next);
            setEditingStages(false);
            load();
          }}
        />
      )}

      {discussing && canDiscuss && jobId && (
        <JobDiscussionDrawer jobId={jobId} jobTitle={job?.title || ""} onClose={() => setDiscussing(false)} />
      )}

      {editingTemplates && (
        <TemplatesManager
          templates={templates}
          canEdit={can("settings.messages")}
          onClose={() => setEditingTemplates(false)}
          onChanged={setTemplates}
        />
      )}
    </div>
  );
}
