"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search, ShieldCheck, SlidersHorizontal, X } from "lucide-react";
import type { Job } from "@/types/api";
import type { AtsTag, AtsTemplate, CandidateRow } from "@/types/ats";
import type { TeamPerson } from "@/types/team";
import { atsApi } from "@/lib/atsApi";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import { teamApi } from "@/lib/teamApi";
import { STATUS_PERMISSION, applicationStatusLabel } from "@/lib/applicationStatus";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import CandidateDrawer from "./CandidateDrawer";
import CandidateFacts from "./CandidateFacts";
import MoreFilters, { profileFilterCount, type ProfileFilters } from "./MoreFilters";
import RetentionDialog from "./RetentionDialog";
import { BTN_SECONDARY, CARD, INPUT, errorMessage, initials, shortDate } from "./atsUi";

const STATUSES = ["applied", "under_review", "shortlisted", "interview_scheduled", "interviewed", "offered", "accepted", "rejected", "withdrawn"];
const PAGE = 25;

/** Everyone who applied to the company, across all jobs: one row per person. */
export default function CandidatesPage({ jobs, onOpenResume }: { jobs: Job[]; onOpenResume: (applicationId: number) => void }) {
  const { can, teamsEnabled } = useRecruiterAuth();
  const toast = useToast();
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [jobId, setJobId] = useState<number | "">("");
  const [more, setMore] = useState<ProfileFilters>({});
  const [showMore, setShowMore] = useState(false);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<CandidateRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [openId, setOpenId] = useState<number | null>(null);
  const [tags, setTags] = useState<AtsTag[]>([]);
  const [templates, setTemplates] = useState<AtsTemplate[]>([]);
  const [people, setPeople] = useState<TeamPerson[]>([]);

  useEffect(() => {
    const t = setTimeout(() => setQ(qInput.trim()), 350);
    return () => clearTimeout(t);
  }, [qInput]);
  useEffect(() => {
    atsApi.tags().then(setTags).catch(() => {});
    if (can("applicants.message")) atsApi.templates().then(setTemplates).catch(() => {});
    if (teamsEnabled) teamApi.directory().then(setPeople).catch(() => {});
  }, [can, teamsEnabled]);

  const filters = useMemo(
    () => ({ q: q || undefined, status: status || undefined, job_id: jobId || undefined, ...more }),
    [q, status, jobId, more],
  );
  useEffect(() => setPage(1), [filters]);

  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  });
  const load = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!opts?.quiet) setRows(null);
    try {
      const r = await atsApi.candidates({ ...filters, page, limit: PAGE });
      setRows(r.items);
      setTotal(r.pagination.total);
      setTotalPages(r.pagination.total_pages);
    } catch (e) {
      toastRef.current.error(errorMessage(e, "Couldn't load candidates"));
      setRows([]);
    }
  }, [filters, page]);
  useEffect(() => {
    load();
  }, [load]);
  useLiveUpdates((e) => ["application", "interview", "message", "note"].includes(e.t), () => load({ quiet: true }));

  const moreCount = profileFilterCount(more);
  const anyFilter = Boolean(qInput || status || jobId || moreCount);
  const members = people.filter((p) => p.member_id);

  const [retentionOpen, setRetentionOpen] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Candidates</h1>
          <p className="text-sm text-[#60768D] dark:text-gray-400">
            Everyone who applied to your jobs, in one place. Open someone to see the application, or a job to work its pipeline.
          </p>
        </div>
        <button className={BTN_SECONDARY} onClick={() => setRetentionOpen(true)} title="How long closed applications are kept">
          <ShieldCheck className="h-4 w-4" /> Data retention
        </button>
      </div>
      {retentionOpen && <RetentionDialog canEdit={can("settings.retention")} onClose={() => setRetentionOpen(false)} />}

      <div className={`${CARD} flex flex-wrap items-center gap-2 p-3`}>
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input className={`${INPUT} w-full pl-9`} placeholder="Search name or email" value={qInput} onChange={(e) => setQInput(e.target.value)} />
        </div>
        <select aria-label="Job" className={INPUT} value={jobId} onChange={(e) => setJobId(e.target.value ? Number(e.target.value) : "")}>
          <option value="">All jobs</option>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.title}
            </option>
          ))}
        </select>
        <select aria-label="Status" className={INPUT} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {applicationStatusLabel(s)}
            </option>
          ))}
        </select>
        <button
          className={`${BTN_SECONDARY} ${moreCount ? "border-primary-blue text-primary-blue" : ""}`}
          aria-expanded={showMore}
          onClick={() => setShowMore((v) => !v)}
        >
          <SlidersHorizontal className="h-4 w-4" /> More filters{moreCount ? ` (${moreCount})` : ""}
        </button>
        {anyFilter && (
          <button
            className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
            onClick={() => {
              setQInput("");
              setStatus("");
              setJobId("");
              setMore({});
            }}
          >
            <X className="h-4 w-4" /> Clear
          </button>
        )}
      </div>
      {showMore && (
        <MoreFilters
          value={more}
          onApply={(next) => {
            setMore(next);
            setShowMore(false);
          }}
          onClose={() => setShowMore(false)}
        />
      )}

      <div className={`${CARD} overflow-hidden`}>
        <table className="w-full text-sm">
          <thead className="bg-[#1E3A5F] text-left text-xs uppercase tracking-wide text-white">
            <tr>
              <th className="px-4 py-3">Candidate</th>
              <th className="px-4 py-3">Applications</th>
              <th className="px-4 py-3">Last applied</th>
            </tr>
          </thead>
          <tbody className={`divide-y divide-gray-100 dark:divide-gray-700 ${rows === null ? "opacity-60" : ""}`}>
            {rows?.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-10 text-center text-gray-500">
                  {anyFilter ? "Nobody matches these filters." : "No applications yet."}
                </td>
              </tr>
            )}
            {(rows ?? []).map((c) => (
              <tr key={c.user_id} className="align-top hover:bg-gray-50 dark:hover:bg-gray-800/40">
                <td className="px-4 py-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-blue/10 text-xs font-semibold text-primary-blue">
                      {initials(c.name)}
                    </span>
                    <div className="min-w-0">
                      <button className="font-semibold text-gray-900 hover:text-primary-blue dark:text-gray-100" onClick={() => setOpenId(c.applications[0]?.id ?? null)}>
                        {c.name || c.email}
                      </button>
                      <p className="truncate text-xs text-[#60768D] dark:text-gray-400">
                        {[c.current_title, [c.city, c.country].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || c.email}
                      </p>
                      <CandidateFacts f={c} />
                      {c.tags.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {c.tags.slice(0, 4).map((t) => (
                            <span key={t} className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <ul className="space-y-1">
                    {c.applications.map((a) => (
                      <li key={a.id}>
                        <button onClick={() => setOpenId(a.id)} className="text-left text-sm hover:text-primary-blue">
                          <span className="font-medium text-gray-800 dark:text-gray-100">{a.job.title}</span>
                          <span className="text-xs text-gray-500">
                            {" "}
                            · {a.stage || applicationStatusLabel(a.status)}
                            {a.rejection_reason ? ` (${a.rejection_reason.label})` : ""}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-500">{shortDate(c.last_applied_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-100 px-4 py-2 text-sm dark:border-gray-700">
            <span className="text-gray-500">
              {total} candidate{total === 1 ? "" : "s"}
            </span>
            <div className="flex gap-2">
              <button className="rounded-md border border-gray-200 px-3 py-1 disabled:opacity-40 dark:border-gray-600" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </button>
              <span className="py-1 text-gray-500">
                {page} / {totalPages}
              </span>
              <button className="rounded-md border border-gray-200 px-3 py-1 disabled:opacity-40 dark:border-gray-600" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {openId && (
        <CandidateDrawer
          applicationId={openId}
          tags={tags}
          templates={templates}
          members={members}
          onClose={() => setOpenId(null)}
          onChanged={load}
          onOpenResume={() => onOpenResume(openId)}
          canMoveTo={(card, stage) =>
            stage.maps_to_status === card.status
              ? can("applicants.screen")
              : stage.maps_to_status !== "applied" && can(STATUS_PERMISSION[stage.maps_to_status] || "applicants.decide")
          }
          jobs={jobs}
        />
      )}
    </div>
  );
}
