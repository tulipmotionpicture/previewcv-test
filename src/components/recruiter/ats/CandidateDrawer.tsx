"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRightLeft, Bot, FileText, Mail, MapPin, Phone, Send, Video, X } from "lucide-react";
import type { Job } from "@/types/api";
import MoveJobDialog from "./MoveJobDialog";
import MoveDialog from "./MoveDialog";
import type { AtsCard, AtsProfile, AtsStage, AtsTag, AtsTemplate, Interview } from "@/types/ats";
import type { TeamPerson } from "@/types/team";
import { atsApi } from "@/lib/atsApi";
import { applicationStatusLabel } from "@/lib/applicationStatus";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import TeamNotesPanel from "@/components/recruiter/TeamNotesPanel";
import RemindMe from "./RemindMe";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import CandidateFacts from "./CandidateFacts";
import OfferTab from "@/components/recruiter/offers/OfferTab";
import InterviewList from "./InterviewList";
import TeamVerdict from "./TeamVerdict";
import { profileToCard } from "./profileCard";
import ScheduleInterviewDialog from "./ScheduleInterviewDialog";
import AiScreeningDialog, { useAiAvailability } from "./AiScreeningDialog";
import ApplicationAnswers from "./ApplicationAnswers";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, dateTime, errorMessage, initials, shortDate, stageColor } from "./atsUi";
import { InsightPanel, RecommendationBadge, ScoreRing, SkillsSummary, TierBadge } from "./ScoreParts";
import { movedMessage, needsMoveDialog } from "./stageRules";

interface Props {
  applicationId: number;
  tags: AtsTag[];
  templates: AtsTemplate[];
  members: TeamPerson[];
  onClose: () => void;
  onChanged: () => void;
  onOpenResume: () => void;
  canMoveTo: (card: AtsCard, stage: AtsStage) => boolean;
  /** The company's jobs, for "Move to another job". */
  jobs?: Job[];
  /** Opened by picking the Offer stage: start on the Offer tab with the offer open. */
  startOffer?: boolean;
}

type Tab = "overview" | "interviews" | "offer" | "messages" | "history" | "notes";

const SUGGESTION_LABEL = {
  pending: "Waiting for their answer",
  accepted: "They applied",
  declined: "No thanks",
  closed: "Job closed",
} as const;
const SUGGESTION_PILL = {
  pending: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-200",
  accepted: "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-200",
  declined: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300",
  closed: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300",
} as const;

/** Everything about one candidate for this job, in a side panel. */
export default function CandidateDrawer({
  applicationId, tags, templates, members, onClose, onChanged, onOpenResume, canMoveTo, jobs = [], startOffer = false,
}: Props) {
  const [movingJob, setMovingJob] = useState(false);
  // A move that needs the move dialog: Rejected (a reason), or Offer without a letter.
  const [confirmTo, setConfirmTo] = useState<AtsStage | null>(null);
  // Bumped to open the offer on the Offer tab.
  const [offerStart, setOfferStart] = useState(startOffer ? 1 : 0);
  const startOfferRef = useRef(startOffer);
  const { can, teamsEnabled } = useRecruiterAuth();
  const canRef = useRef(can);
  canRef.current = can;
  const toast = useToast();
  const [p, setP] = useState<AtsProfile | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [busy, setBusy] = useState(false);
  const [newTag, setNewTag] = useState("");
  const [draft, setDraft] = useState("");
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [scheduling, setScheduling] = useState(false);
  const [sendingAi, setSendingAi] = useState(false);
  const aiAvail = useAiAvailability();

  // The parent re-creates these on every board refresh; refs keep the panel from
  // resetting (tab, draft) each time.
  const onCloseRef = useRef(onClose);
  const toastRef = useRef(toast);
  useEffect(() => {
    onCloseRef.current = onClose;
    toastRef.current = toast;
  });

  const loadInterviews = useCallback(async () => {
    try {
      setInterviews(await atsApi.interviews({ application_id: applicationId }));
    } catch {
      setInterviews([]);
    }
  }, [applicationId]);

  const load = useCallback(async () => {
    loadInterviews();
    try {
      setP(await atsApi.profile(applicationId));
    } catch (e) {
      toastRef.current.error(errorMessage(e, "Couldn't open this candidate"));
      onCloseRef.current();
    }
  }, [applicationId]);

  // This candidate changed elsewhere (stage, interview, scorecard, reply, note).
  useLiveUpdates((e) => e.app === applicationId, load);

  // A different candidate: start fresh.
  useEffect(() => {
    setP(null);
    setTab(startOfferRef.current && canRef.current("offers.view") ? "offer" : "overview");
    setDraft("");
    load();
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const run = async <T,>(fn: () => Promise<T>, ok?: string | ((result: T) => string)) => {
    setBusy(true);
    try {
      const result = await fn();
      if (ok) toast.success(typeof ok === "string" ? ok : ok(result));
      await load();
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const card: AtsCard | null = p ? profileToCard(p) : null;

  const stage = p?.stages.find((s) => s.id === p.stage_id);
  const offerStage = p?.stages.find((s) => s.maps_to_status === "offered");
  const name = p?.applicant?.full_name || "Candidate";
  const unusedTags = tags.filter((t) => !p?.tags.some((x) => x.id === t.id));

  return (
    <div className="fixed inset-0 z-[60] flex justify-end" role="dialog" aria-modal="true" aria-label={`Candidate ${name}`}>
      <button className="absolute inset-0 bg-black/30" aria-label="Close" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-[60rem] flex-col bg-white shadow-2xl dark:bg-[#1f1e1e]">
        {!p || !card ? (
          <div className="flex flex-1 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-primary-blue" />
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="border-b border-gray-100 p-5 dark:border-gray-700">
              <div className="flex items-start gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#2F4269] text-sm font-semibold text-white">
                  {initials(name)}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-lg font-semibold text-gray-900 dark:text-gray-100">{name}</h2>
                  <p className="truncate text-sm text-[#60768D] dark:text-gray-400">
                    {p.resume?.current_title ? `${p.resume.current_title} · ` : ""}Applied for {p.job.title} on {shortDate(p.applied_at)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600 dark:text-gray-300">
                    {p.applicant?.email && (
                      <a href={`mailto:${p.applicant.email}`} className="inline-flex items-center gap-1 hover:text-primary-blue">
                        <Mail className="h-3.5 w-3.5" /> {p.applicant.email}
                      </a>
                    )}
                    {p.applicant?.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5" /> {p.applicant.phone_code ? `${p.applicant.phone_code} ` : ""}
                        {p.applicant.phone}
                      </span>
                    )}
                    {(p.applicant?.city || p.applicant?.country) && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" /> {[p.applicant?.city, p.applicant?.country].filter(Boolean).join(", ")}
                      </span>
                    )}
                  </div>
                  {p.applicant && <CandidateFacts f={p.applicant} />}
                </div>
                <RemindMe type="application" id={p.id} />
                <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Stage, owner, resume */}
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="text-xs font-medium text-gray-500">
                  Stage
                  <select
                    className={`mt-1 w-full rounded-lg border-0 px-3 py-2 text-sm font-medium ${stageColor(stage?.color).pill}`}
                    value={p.stage_id ?? ""}
                    disabled={busy}
                    onChange={(e) => {
                      const to = p.stages.find((s) => s.id === Number(e.target.value));
                      if (!to) return;
                      if (to.maps_to_status === "offered" && p.status !== "offered") {
                        if (!can("offers.manage")) {
                          setConfirmTo(to); // no right to write the letter: just the move
                          return;
                        }
                        // They reach Offer when the letter is sent: open the offer instead.
                        setTab("offer");
                        setOfferStart((n) => n + 1);
                        return;
                      }
                      if (needsMoveDialog(p.status, to)) {
                        setConfirmTo(to); // needs a reason, or tells the candidate
                        return;
                      }
                      run(() => atsApi.move(p.id, to.id), (r) => movedMessage(p.applicant?.full_name, to.name, r.new_owner));
                    }}
                  >
                    {p.stages
                      .filter((s) => s.id === p.stage_id || canMoveTo(card, s))
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                </label>
                {teamsEnabled && can("applicants.assign") ? (
                  <label className="text-xs font-medium text-gray-500">
                    Owner
                    <select
                      className={`${INPUT} mt-1 w-full`}
                      value={p.assigned_member?.id ?? ""}
                      disabled={busy}
                      onChange={(e) =>
                        run(() => atsApi.assign(p.id, e.target.value ? Number(e.target.value) : null), "Owner updated")
                      }
                    >
                      <option value="">Unassigned</option>
                      {members.map((m) => (
                        <option key={m.key} value={m.member_id!}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <div />
                )}
              </div>

              {/* Tags */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {p.tags.map((t) => (
                  <span key={t.id} className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-700 dark:bg-gray-800 dark:text-gray-200">
                    {t.name}
                    {can("applicants.assign") && (
                      <button aria-label={`Remove tag ${t.name}`} onClick={() => run(() => atsApi.removeTag(p.id, t.id))}>
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                ))}
                {can("applicants.assign") && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const v = newTag.trim();
                      if (!v) return;
                      const existing = tags.find((t) => t.name.toLowerCase() === v.toLowerCase());
                      setNewTag("");
                      run(() => atsApi.addTags(p.id, existing ? { tag_ids: [existing.id] } : { names: [v] }));
                    }}
                  >
                    <input
                      list="ats-tag-options"
                      className="w-28 rounded-md border border-dashed border-gray-300 bg-transparent px-2 py-0.5 text-xs dark:border-gray-600"
                      placeholder="+ Add tag"
                      maxLength={40}
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                    />
                    <datalist id="ats-tag-options">
                      {unusedTags.map((t) => (
                        <option key={t.id} value={t.name} />
                      ))}
                    </datalist>
                  </form>
                )}
              </div>

              <div className="mt-3 flex gap-2">
                <button className={`${BTN_SECONDARY} flex-1 justify-center`} onClick={onOpenResume}>
                  <FileText className="h-4 w-4" /> View resume and full profile
                </button>
                {can("applicants.screen") && jobs.length > 1 && (
                  <button className={BTN_SECONDARY} onClick={() => setMovingJob(true)} title="Suggest another of your jobs; they decide">
                    <ArrowRightLeft className="h-4 w-4" /> Suggest another job
                  </button>
                )}
              </div>
              {confirmTo && card && (
                <MoveDialog
                  jobId={p.job.id}
                  move={{ card, from: p.stages.find((s) => s.id === p.stage_id), to: confirmTo }}
                  templates={templates}
                  canMessage={can("applicants.message")}
                  onCancel={() => setConfirmTo(null)}
                  onConfirm={(opts) => {
                    const to = confirmTo;
                    setConfirmTo(null);
                    run(() => atsApi.move(p.id, to.id, opts), (r) => movedMessage(p.applicant?.full_name, to.name, r.new_owner));
                  }}
                />
              )}
              {!!p.job_suggestions?.length && (
                <ul className="mt-2 space-y-1">
                  {p.job_suggestions.map((sg) => (
                    <li key={sg.id} className="flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                      <span>
                        Suggested <span className="font-medium text-gray-700 dark:text-gray-200">{sg.job.title}</span>{" "}
                        {shortDate(sg.at)} by {sg.by}
                      </span>
                      <span className={`rounded-md px-1.5 py-0.5 text-[11px] ${SUGGESTION_PILL[sg.status]}`}>
                        {SUGGESTION_LABEL[sg.status]}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {p.status === "rejected" && p.rejection_reason && (
                <p className="mt-2 text-xs text-gray-500">
                  Rejected: <span className="font-medium text-gray-700 dark:text-gray-200">{p.rejection_reason.label}</span>
                  <span className="text-gray-400"> (private)</span>
                </p>
              )}
              {movingJob && (
                <MoveJobDialog
                  applicationId={p.id}
                  candidateName={p.applicant?.full_name || "This candidate"}
                  currentJob={p.job}
                  jobs={jobs}
                  excludeJobIds={p.other_applications.map((o) => o.job.id)}
                  onClose={() => setMovingJob(false)}
                  onMoved={() => {
                    setMovingJob(false);
                    onChanged();
                    load();
                  }}
                />
              )}
            </div>

            {/* Tabs */}
            <div className="flex gap-1 border-b border-gray-100 px-5 dark:border-gray-700" role="tablist">
              {(["overview", "interviews", ...(can("offers.view") ? ["offer"] : []), "messages", "history", ...(teamsEnabled && can("notes.view") ? ["notes"] : [])] as Tab[]).map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={`-mb-px border-b-2 px-3 py-2.5 text-sm capitalize ${
                    tab === t ? "border-primary-blue font-medium text-primary-blue" : "border-transparent text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
                  }`}
                >
                  {t === "notes" ? "Team notes" : t}
                  {t === "messages" && p.messages.length > 0 ? ` (${p.messages.length})` : ""}
                  {t === "interviews" && interviews.length > 0 ? ` (${interviews.length})` : ""}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {tab === "overview" && (
                <div className="space-y-5 text-sm">
                  <div className="flex flex-wrap items-center gap-3">
                    <ScoreRing s={p} size={48} />
                    <div className="space-y-1">
                      <TierBadge tier={p.relevance_tier} insufficient={p.insufficient_data} />
                      <SkillsSummary s={p} />
                    </div>
                    <RecommendationBadge rec={p.team_recommendation} />
                  </div>
                  <InsightPanel s={p} />
                  {p.screening && <ApplicationAnswers screening={p.screening} />}
                  {p.custom_message && (
                    <div>
                      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">Their note with the application</h3>
                      <p className="whitespace-pre-line rounded-lg bg-gray-50 p-3 text-gray-700 dark:bg-gray-800/60 dark:text-gray-300">
                        {p.custom_message}
                      </p>
                    </div>
                  )}
                  {p.other_applications.length > 0 && (
                    <div>
                      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">Also applied to</h3>
                      <ul className="space-y-1">
                        {p.other_applications.map((o) => (
                          <li key={o.id} className="flex justify-between text-gray-700 dark:text-gray-300">
                            <span>{o.job.title}</span>
                            <span className="text-xs text-gray-500">
                              {applicationStatusLabel(o.status)} · {shortDate(o.applied_at)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {tab === "interviews" && (
                <div className="space-y-3">
                  {can("applicants.interview") && (
                    <div className="flex gap-2">
                      <button className={`${BTN_PRIMARY} flex-1 justify-center`} onClick={() => setScheduling(true)}>
                        <Video className="h-4 w-4" /> Schedule interview
                      </button>
                      {aiAvail?.screening && can("interviews.ai") && (
                        <button className={`${BTN_SECONDARY} flex-1 justify-center`} onClick={() => setSendingAi(true)}>
                          <Bot className="h-4 w-4" /> AI screening
                        </button>
                      )}
                    </div>
                  )}
                  <TeamVerdict interviews={interviews} compact />
                  <InterviewList
                    interviews={interviews}
                    onChanged={can("applicants.interview") ? loadInterviews : undefined}
                    onCancel={
                      can("applicants.interview")
                        ? (iv) => {
                            const reason = window.prompt(`Cancel "${iv.round_name}" with ${name}? They'll be emailed. Reason (optional):`, "");
                            if (reason === null) return;
                            run(() => atsApi.cancelInterview(iv.id, reason || undefined), "Interview cancelled");
                          }
                        : undefined
                    }
                  />
                </div>
              )}

              {tab === "offer" && can("offers.view") && (
                <OfferTab
                  applicationId={p.id}
                  startOffer={offerStart}
                  onChanged={() => {
                    load();
                    onChanged();
                  }}
                  onMoveWithoutLetter={
                    offerStage && card && p.status !== "offered" && p.status !== "accepted" && canMoveTo(card, offerStage)
                      ? () => setConfirmTo(offerStage)
                      : undefined
                  }
                />
              )}

              {tab === "messages" && (
                <div className="flex h-full flex-col">
                  <div className="flex-1 space-y-3">
                    {p.messages.length === 0 && <p className="text-sm text-gray-500">No messages sent yet.</p>}
                    {p.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-lg p-3 text-sm ${
                          m.from_candidate
                            ? "ml-6 border border-emerald-200 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-900/20"
                            : "mr-6 bg-blue-50/60 dark:bg-blue-900/20"
                        }`}
                      >
                        <p className="whitespace-pre-line text-gray-800 dark:text-gray-100">{m.body}</p>
                        <p className="mt-1.5 text-xs text-gray-500">
                          {m.from_candidate ? `${m.by} (candidate) replied` : m.by} · {dateTime(m.at)}
                        </p>
                      </div>
                    ))}
                  </div>
                  {can("applicants.message") && (
                    <form
                      className="mt-4 border-t border-gray-100 pt-4 dark:border-gray-700"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const body = draft.trim();
                        if (!body) return;
                        run(async () => {
                          await atsApi.sendMessage(p.id, { body });
                          setDraft("");
                        }, "Message sent");
                      }}
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-xs text-gray-500">The candidate gets this by email and push.</span>
                        {templates.length > 0 && (
                          <select
                            aria-label="Use a template"
                            className="bg-transparent text-xs text-primary-blue"
                            value=""
                            onChange={(e) => {
                              const t = templates.find((x) => x.id === Number(e.target.value));
                              if (t) setDraft(t.body);
                            }}
                          >
                            <option value="">Use a template…</option>
                            {templates.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                      <textarea
                        className={`${INPUT} w-full`}
                        rows={4}
                        maxLength={2000}
                        placeholder="Write to the candidate. {{first_name}}, {{job_title}} and {{company_name}} are filled in."
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                      />
                      <div className="mt-2 flex justify-end">
                        <button className={BTN_PRIMARY} disabled={busy || !draft.trim()}>
                          <Send className="h-4 w-4" /> Send
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {tab === "history" && (
                <ol className="space-y-3 border-l border-gray-200 pl-4 dark:border-gray-700">
                  {p.history.map((h) => (
                    <li key={h.id} className="relative text-sm">
                      <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary-blue" />
                      <p className="text-gray-800 dark:text-gray-100">
                        {h.from_stage ? `${h.from_stage} → ` : ""}
                        <strong>{h.to_stage || applicationStatusLabel(h.to_status)}</strong>
                      </p>
                      {h.reason && <p className="text-gray-600 dark:text-gray-300">“{h.reason}”</p>}
                      <p className="text-xs text-gray-500">
                        {h.by} · {dateTime(h.at)}
                      </p>
                    </li>
                  ))}
                  <li className="relative text-sm">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-gray-300" />
                    <p className="text-gray-800 dark:text-gray-100">Applied</p>
                    <p className="text-xs text-gray-500">{dateTime(p.applied_at)}</p>
                  </li>
                </ol>
              )}

              {tab === "notes" && <TeamNotesPanel targetType="application" targetId={p.id} />}
            </div>
          </>
        )}
      </aside>
      {sendingAi && p && aiAvail && (
        <AiScreeningDialog
          applicationId={p.id}
          candidateName={name}
          limits={aiAvail}
          onClose={() => setSendingAi(false)}
          onSent={() => {
            setSendingAi(false);
            setTab("interviews");
            loadInterviews();
            onChanged();
          }}
        />
      )}
      {scheduling && p && (
        <ScheduleInterviewDialog
          applicationId={p.id}
          candidateName={name}
          onClose={() => setScheduling(false)}
          onScheduled={() => {
            setScheduling(false);
            setTab("interviews");
            load();
            onChanged();
          }}
        />
      )}
    </div>
  );
}
