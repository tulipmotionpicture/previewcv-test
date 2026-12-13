"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { REQUEST_STATUS, requestsApi, type OrgTree, type Requisition } from "@/lib/orgApi";
import RemindMe from "../ats/RemindMe";
import { useToast } from "@/context/ToastContext";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import TeamNotesPanel from "../TeamNotesPanel";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, dateTime, errorMessage, shortDate } from "../ats/atsUi";
import RequestForm from "./RequestForm";
import {
  DECISION_LABEL, EMPLOYMENT_TYPES, EXPERIENCE_LEVELS, JOB_TYPES, PRIORITIES, PRIORITY_PILL, WORK_MODES, activePeople,
  describeEvent, experienceLabel, isHtmlEmpty, labelOf, placeOf,
} from "./requestsUi";

interface Props {
  id: number;
  tree: OrgTree | null;
  anyDepartment: boolean;
  onClose: () => void;
  /** Something changed: refresh the list. */
  onChanged: () => void;
  /** Open another request (a backfill just drafted from this one). */
  onOpenRequest?: (id: number) => void;
}

const RECRUITER_ROLES = new Set(["recruiter", "admin", "hiring_manager"]);
const DONE = new Set(["approved", "on_hold", "converted", "filled"]);

const fullDate = (v?: string | null) => {
  if (!v) return "";
  const d = new Date(v.length === 10 ? `${v}T00:00:00` : v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

/** One job request: its details, approvals, history and discussion, with the actions the user may take. */
export default function RequestDetail({ id, tree, anyDepartment, onClose, onChanged, onOpenRequest }: Props) {
  const toast = useToast();
  const router = useRouter();
  const [r, setR] = useState<Requisition | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [comment, setComment] = useState("");

  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  const load = useCallback(() => {
    requestsApi
      .get(id)
      .then(setR)
      .catch((e) => {
        toast.error(errorMessage(e, "Couldn't open the request"));
        closeRef.current();
      });
  }, [id, toast]);

  useEffect(() => {
    load();
  }, [load]);

  useLiveUpdates((e) => e.t === "requisition" && e.req === id, load, { enabled: !editing && !busy });

  const people = useMemo(() => activePeople(tree), [tree]);
  const recruiters = people.filter((p) => RECRUITER_ROLES.has(p.role));
  const others = people.filter((p) => !RECRUITER_ROLES.has(p.role));

  const act = async (fn: () => Promise<Requisition>, done: string) => {
    setBusy(true);
    try {
      setR(await fn());
      toast.success(done);
      onChanged();
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const decide = async (decision: "approve" | "reject" | "request_changes") => {
    const text = comment.trim();
    if (decision !== "approve" && !text) {
      toast.error("Say why, so they know what to change.");
      return;
    }
    const msg = { approve: "Approved", reject: "Rejected", request_changes: "Sent back for changes" }[decision];
    if (await act(() => requestsApi.decide(id, decision, text || undefined), msg)) setComment("");
  };

  const hold = () => {
    const reason = window.prompt("Put this request on hold? Reason (optional):", "");
    if (reason !== null) act(() => requestsApi.hold(id, reason.trim() || undefined), "Put on hold");
  };

  const cancel = () => {
    const reason = window.prompt("Cancel this request? It can't be reopened. Reason (optional):", "");
    if (reason !== null) act(() => requestsApi.cancel(id, reason.trim() || undefined), "Request cancelled");
  };

  const backfill = async () => {
    if (!r) return;
    const who = window.prompt(
      "Someone hired through this request left? A new draft request is made with the same details for you to check and send for approval.\n\nWho is being replaced (optional):",
      "",
    );
    if (who === null) return;
    setBusy(true);
    try {
      const created = await requestsApi.backfill(id, 1, who.trim() || undefined);
      toast.success(`Backfill ${created.number} drafted`);
      onChanged();
      if (onOpenRequest) onOpenRequest(created.id);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const recall = () => {
    if (window.confirm("Take this request back from approval so you can change it?")) {
      act(() => requestsApi.recall(id), "Recalled");
    }
  };

  const status = r ? REQUEST_STATUS[r.status] : null;

  const fact = (label: string, value: React.ReactNode) =>
    value ? (
      <div>
        <dt className="text-xs text-gray-500">{label}</dt>
        <dd className="mt-0.5 text-sm text-gray-900 dark:text-gray-100">{value}</dd>
      </div>
    ) : null;

  const section = (title: string, children: React.ReactNode) => (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</h3>
      {children}
    </section>
  );

  const chips = (items: string[]) => (
    <div className="flex flex-wrap gap-1.5">
      {items.map((s) => (
        <span key={s} className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">{s}</span>
      ))}
    </div>
  );

  const richText = (html?: string | null) => (html && !isHtmlEmpty(html) ? (
    <div className="prose prose-sm max-w-none rounded-lg border border-gray-100 p-4 dark:prose-invert dark:border-gray-700"
      dangerouslySetInnerHTML={{ __html: html }} />
  ) : null);

  // The job part: job_details, or the older request fields for requests made before it existed.
  const details = r?.job_details;
  const job = !r ? null : details ? {
    type: labelOf(JOB_TYPES, details.job_type),
    level: labelOf(EXPERIENCE_LEVELS, details.experience_level),
    place: [details.street_address, placeOf(details), details.postal_code].map((x) => (x || "").trim()).filter(Boolean).join(", "),
    remote: details.is_remote ? (r.work_mode === "hybrid" ? "Hybrid" : "Remote-friendly") : labelOf(WORK_MODES, r.work_mode),
    description: details.description,
    responsibilities: details.responsibilities,
    requirements: details.requirements,
    required: details.required_skills || [],
    preferred: details.preferred_skills || [],
    categories: details.categories || [],
  } : {
    type: labelOf(EMPLOYMENT_TYPES, r.employment_type),
    level: experienceLabel(r),
    place: r.location || "",
    remote: labelOf(WORK_MODES, r.work_mode),
    description: r.jd_html,
    responsibilities: null,
    requirements: null,
    required: r.skills,
    preferred: [] as string[],
    categories: [] as string[],
  };

  const roundApprovals = (r?.approvals || []).filter((a) => a.round === r?.round);
  const history = [...(r?.events || [])].reverse();

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-2 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="request-title">
      <div className="flex max-h-[95vh] w-full max-w-6xl flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727]">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-700">
          <div className="min-w-0">
            <h2 id="request-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">
              {r ? `${r.number} · ${r.title}` : "Job request"}
            </h2>
            {r && status && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-500">
                <span className={`rounded-full px-2 py-0.5 text-xs ${status.pill}`}>{status.label}</span>
                {r.priority !== "normal" && (
                  <span className={`rounded-full px-2 py-0.5 text-xs ${PRIORITY_PILL[r.priority]}`}>
                    {labelOf(PRIORITIES, r.priority)} priority
                  </span>
                )}
                {r.status === "submitted" && r.awaiting.length > 0 && <span>Waiting for {r.awaiting.join(", ")}</span>}
              </div>
            )}
          </div>
          <div className="flex items-start gap-2">
            <RemindMe type="requisition" id={id} />
            <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {!r ? (
            <p className="text-sm text-gray-500">Loading...</p>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
              <div className="min-w-0 space-y-6">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                  {fact("Department", r.department ? `${r.department}${r.team ? ` (${r.team})` : ""}` : "Not set")}
                  {fact("Openings", r.status === "converted" || r.status === "filled"
                    ? `${r.filled_count ?? 0} of ${r.openings} filled`
                    : String(r.openings))}
                  {r.time_to_fill_days != null && fact("Time to fill", `${r.time_to_fill_days} day${r.time_to_fill_days === 1 ? "" : "s"}`)}
                  {fact("Salary", r.salary)}
                  {fact("Reason", r.reason === "replacement" ? `Replacement${r.replacing ? ` for ${r.replacing}` : ""}` : "New role")}
                  {fact("Target start", fullDate(r.target_start_date))}
                  {fact("Hiring manager", r.hiring_manager)}
                  {fact("Recruiter", r.recruiter)}
                  {fact("Requested by", `${r.requested_by}${r.created_at ? `, ${fullDate(r.created_at)}` : ""}`)}
                </dl>

                {r.justification && section("Why it's needed", (
                  <p className="whitespace-pre-line text-sm text-gray-700 dark:text-gray-200">{r.justification}</p>
                ))}

                {job && section("The job", (
                  <div className="space-y-4">
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                      {fact("Job title", r.title)}
                      {fact("Job type", job.type)}
                      {fact("Experience", job.level)}
                      {fact("Location", job.place)}
                      {fact("Work mode", job.remote)}
                    </dl>
                    <div>
                      <h4 className="mb-1 text-xs font-medium text-gray-500">Description</h4>
                      {richText(job.description) || <p className="text-sm text-gray-500">No description yet.</p>}
                    </div>
                    {richText(job.responsibilities) && (
                      <div>
                        <h4 className="mb-1 text-xs font-medium text-gray-500">Responsibilities</h4>
                        {richText(job.responsibilities)}
                      </div>
                    )}
                    {richText(job.requirements) && (
                      <div>
                        <h4 className="mb-1 text-xs font-medium text-gray-500">Requirements</h4>
                        {richText(job.requirements)}
                      </div>
                    )}
                    {job.required.length > 0 && (
                      <div>
                        <h4 className="mb-1 text-xs font-medium text-gray-500">{details ? "Required skills" : "Skills"}</h4>
                        {chips(job.required)}
                      </div>
                    )}
                    {job.preferred.length > 0 && (
                      <div>
                        <h4 className="mb-1 text-xs font-medium text-gray-500">Preferred skills</h4>
                        {chips(job.preferred)}
                      </div>
                    )}
                    {job.categories.length > 0 && (
                      <div>
                        <h4 className="mb-1 text-xs font-medium text-gray-500">Categories</h4>
                        {chips(job.categories)}
                      </div>
                    )}
                  </div>
                ))}

                <div className="border-t border-gray-100 pt-5 dark:border-gray-700">
                  <TeamNotesPanel targetType="requisition" targetId={r.id} />
                </div>
              </div>

              <div className="space-y-6">
                {r.awaiting_me && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 dark:border-blue-900 dark:bg-blue-900/20">
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">Waiting for your decision</p>
                    <textarea rows={3} maxLength={2000} className={`${INPUT} mt-2 w-full`} value={comment}
                      placeholder="Comment (needed to reject or ask for changes)"
                      onChange={(e) => setComment(e.target.value)} />
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button className={BTN_PRIMARY} disabled={busy} onClick={() => decide("approve")}>Approve</button>
                      <button className={BTN_SECONDARY} disabled={busy} onClick={() => decide("request_changes")}>Ask for changes</button>
                      <button className={`${BTN_SECONDARY} text-red-600 dark:text-red-400`} disabled={busy} onClick={() => decide("reject")}>
                        Reject
                      </button>
                    </div>
                  </div>
                )}

                {r.status === "converted" && r.job_posting_id && (
                  <div className="rounded-lg bg-indigo-50 p-3 text-sm dark:bg-indigo-900/30">
                    <p className="font-medium text-indigo-800 dark:text-indigo-200">Job created</p>
                    <Link href={`/recruiter/dashboard?tab=pipeline&job=${r.job_posting_id}`}
                      className="text-primary-blue hover:underline">
                      Open the job&apos;s hiring pipeline
                    </Link>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {r.can_convert && (
                    <button className={BTN_PRIMARY} disabled={busy}
                      onClick={() => router.push(`/recruiter/dashboard?tab=createJob&fromRequest=${r.id}`)}>
                      Create job
                    </button>
                  )}
                  {r.can_submit && (
                    <button className={BTN_PRIMARY} disabled={busy}
                      onClick={() => (r.department_id
                        ? act(() => requestsApi.submit(id), "Sent for approval")
                        : toast.error("Pick the department this request is for. Edit the request first."))}>
                      Send for approval
                    </button>
                  )}
                  {r.can_edit && <button className={BTN_SECONDARY} disabled={busy} onClick={() => setEditing(true)}>Edit</button>}
                  {r.can_recall && <button className={BTN_SECONDARY} disabled={busy} onClick={recall}>Recall</button>}
                  {r.can_manage && r.status === "approved" && (
                    <button className={BTN_SECONDARY} disabled={busy} onClick={hold}>Put on hold</button>
                  )}
                  {r.can_manage && r.status === "on_hold" && (
                    <button className={BTN_SECONDARY} disabled={busy}
                      onClick={() => act(() => requestsApi.resume(id), "Resumed")}>Resume</button>
                  )}
                  {r.can_backfill && (
                    <button className={BTN_SECONDARY} disabled={busy} onClick={backfill}>Request a backfill</button>
                  )}
                  {r.can_cancel && (
                    <button className={`${BTN_SECONDARY} text-red-600 dark:text-red-400`} disabled={busy} onClick={cancel}>
                      Cancel request
                    </button>
                  )}
                </div>

                {r.can_manage && (
                  <label className="block text-sm">
                    <span className="text-gray-600 dark:text-gray-300">Recruiter</span>
                    <select className={`${INPUT} mt-1 w-full`} value={r.recruiter_member_id ?? ""} disabled={busy}
                      onChange={(e) => {
                        const v = Number(e.target.value) || null;
                        act(() => requestsApi.assign(id, v), v ? "Recruiter assigned" : "Recruiter removed");
                      }}>
                      <option value="">Nobody yet</option>
                      {r.recruiter_member_id && !people.some((p) => p.member_id === r.recruiter_member_id) && (
                        <option value={r.recruiter_member_id}>{r.recruiter || "Current recruiter"}</option>
                      )}
                      {recruiters.length > 0 && (
                        <optgroup label="Recruiters and admins">
                          {recruiters.map((p) => <option key={p.member_id} value={p.member_id}>{p.name}</option>)}
                        </optgroup>
                      )}
                      {others.length > 0 && (
                        <optgroup label="Everyone else">
                          {others.map((p) => <option key={p.member_id} value={p.member_id}>{p.name}</option>)}
                        </optgroup>
                      )}
                    </select>
                  </label>
                )}

                {section("Approval", r.approval_plan && r.approval_plan.length > 0 ? (
                  <ol className="space-y-2">
                    {r.approval_plan.map((step, i) => {
                      const current = r.status === "submitted" && r.current_step === i;
                      const passed = DONE.has(r.status) || (r.status === "submitted" && r.current_step != null && r.current_step > i);
                      return (
                        <li key={i} className={`rounded-lg border p-2.5 text-sm ${current
                          ? "border-primary-blue bg-primary-blue/5"
                          : "border-gray-100 dark:border-gray-700"}`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-gray-900 dark:text-gray-100">
                              Step {i + 1}
                              {step.finance && <span className="ml-1 font-normal text-[#60768D] dark:text-gray-400">(finance: salary above the threshold)</span>}
                            </span>
                            <span className="text-xs text-gray-500">
                              {current ? "Now" : passed ? "Done" : ""}
                              {step.approvers.length > 1 && ` · ${step.mode === "all" ? "Everyone must approve" : "Any one can approve"}`}
                            </span>
                          </div>
                          <ul className="mt-1 space-y-0.5">
                            {step.approvers.map((a) => {
                              const d = roundApprovals.find((x) => x.step === i && (x.approver_key ? x.approver_key === a.key : x.approver === a.name));
                              return (
                                <li key={a.key} className="flex justify-between gap-2 text-gray-700 dark:text-gray-300">
                                  <span>{a.name}</span>
                                  {d && <span className="text-xs text-gray-500">{DECISION_LABEL[d.decision] || d.decision}</span>}
                                </li>
                              );
                            })}
                          </ul>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <p className="text-sm text-gray-500">
                    The approvers are worked out when the request is sent for approval, from its department&apos;s approval chain.
                  </p>
                ))}

                {(r.approvals || []).length > 0 && section("Decisions", (
                  <ul className="space-y-2 text-sm">
                    {[...(r.approvals || [])].reverse().map((a, i) => (
                      <li key={i} className="rounded-lg bg-gray-50 p-2.5 dark:bg-gray-800/50">
                        <div className="flex flex-wrap justify-between gap-x-2">
                          <span className="font-medium text-gray-900 dark:text-gray-100">
                            {a.approver}: {DECISION_LABEL[a.decision] || a.decision}
                          </span>
                          <span className="text-xs text-gray-500">{dateTime(a.at)}</span>
                        </div>
                        <p className="text-xs text-gray-500">
                          {(r.round || 1) > 1 ? `Round ${a.round} · ` : ""}Step {a.step + 1}
                        </p>
                        {a.comment && <p className="mt-1 whitespace-pre-line text-gray-700 dark:text-gray-300">{a.comment}</p>}
                      </li>
                    ))}
                  </ul>
                ))}

                {history.length > 0 && section("History", (
                  <ol className="space-y-2.5 border-l border-gray-200 pl-3 text-sm dark:border-gray-700">
                    {history.map((e, i) => {
                      const { text, note } = describeEvent(e);
                      return (
                        <li key={i}>
                          <p className="text-gray-800 dark:text-gray-200">{text}</p>
                          {note && <p className="whitespace-pre-line text-gray-500">{note}</p>}
                          <p className="text-xs text-gray-400">{dateTime(e.at)}</p>
                        </li>
                      );
                    })}
                  </ol>
                ))}

                {r.updated_at && <p className="text-xs text-gray-400">Last updated {shortDate(r.updated_at)}</p>}
              </div>
            </div>
          )}
        </div>
      </div>

      {editing && r && (
        <RequestForm
          tree={tree}
          request={r}
          anyDepartment={anyDepartment}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            setEditing(false);
            setR(saved);
            onChanged();
          }}
        />
      )}
    </div>
  );
}
