"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Lock, X } from "lucide-react";
import type { AtsProfile, AtsStage, AtsTemplate, Interview } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { teamApi } from "@/lib/teamApi";
import OfferDialog from "@/components/recruiter/offers/OfferDialog";
import { RECOMMENDABLE_STATUSES, canMoveToStage, recommendationLabel } from "@/lib/applicationStatus";
import { hiringSignal, suggestedStatus } from "@/lib/hiringSignal";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import TeamVerdict from "./TeamVerdict";
import MoveDialog, { type MoveOptions } from "./MoveDialog";
import { movedMessage, needsMoveDialog } from "./stageRules";
import { AiReportDialog } from "./AiReportDialog";
import ScorecardsDialog from "./ScorecardsDialog";
import { profileToCard } from "./profileCard";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";

/** Stages a hiring decision moves between; earlier screening stages stay on the pipeline board. */
const DECISION_STATUSES = new Set(["interview_scheduled", "interviewed", "offered", "accepted", "rejected"]);

interface Props {
  applicationId: number;
  onClose: () => void;
  /** After the candidate moved, so lists can show the new stage. */
  onChanged?: () => void;
}

/** Everything the interview panel said about a candidate, and the next step for whoever may take it. */
export default function DecisionDialog({ applicationId, onClose, onChanged }: Props) {
  const { can, teamsEnabled } = useRecruiterAuth();
  const toast = useToast();
  const [p, setP] = useState<AtsProfile | null>(null);
  const [interviews, setInterviews] = useState<Interview[] | null>(null);
  const [templates, setTemplates] = useState<AtsTemplate[]>([]);
  const [confirming, setConfirming] = useState<AtsStage | null>(null);
  // Offer chosen: the offer letter opens; sending it moves the candidate and tells them.
  const [offering, setOffering] = useState(false);
  const [cards, setCards] = useState<Interview | null>(null);
  const [report, setReport] = useState<Interview | null>(null);
  const [busy, setBusy] = useState(false);
  const [recTo, setRecTo] = useState("");
  const [recWhy, setRecWhy] = useState("");

  const load = useCallback(async () => {
    try {
      const [profile, ivs] = await Promise.all([atsApi.profile(applicationId), atsApi.interviews({ application_id: applicationId })]);
      setP(profile);
      setInterviews(ivs);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't load this candidate"));
      onClose();
    }
  }, [applicationId]); // toast/onClose change every render

  useEffect(() => {
    load();
    if (can("applicants.message")) atsApi.templates().then(setTemplates).catch(() => {});
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !confirming && !offering && !cards && !report && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, confirming, offering, cards, report]);

  useLiveUpdates((e) => e.app === applicationId, load);

  const signal = useMemo(() => (interviews ? hiringSignal(interviews) : null), [interviews]);
  const current = p?.stages.find((s) => s.id === p.stage_id);
  const suggested = p && signal ? suggestedStatus(signal, p.status) : null;
  const choices = (p?.stages ?? []).filter((s) => s.id !== p?.stage_id && DECISION_STATUSES.has(s.maps_to_status));
  const allowed = (s: AtsStage) => !!p && canMoveToStage(can, p.status, s);
  const lockedOut = choices.length > 0 && choices.some((s) => !allowed(s));
  const recommendable = choices.filter((s) => RECOMMENDABLE_STATUSES.has(s.maps_to_status));
  const rec = p?.team_recommendation;
  const teamRec = p && rec?.status ? recommendationLabel({ ...rec, status: rec.status }, p.status) : null;
  const name = p?.applicant?.full_name || "this candidate";

  const move = async (to: AtsStage, opts: MoveOptions = {}) => {
    if (!p) return;
    setBusy(true);
    try {
      const r = await atsApi.move(p.id, to.id, opts);
      toast.success(movedMessage(p.applicant?.full_name, to.name, r.new_owner));
      await load();
      onChanged?.();
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't move the candidate"));
    } finally {
      setBusy(false);
    }
  };

  const pick = (to: AtsStage) => {
    if (!p || !allowed(to)) return;
    if (to.maps_to_status === "offered" && p.status !== "offered") {
      if (!can("offers.manage")) return setConfirming(to); // no right to write the letter: just the move
      setOffering(true);
      return;
    }
    if (needsMoveDialog(p.status, to)) setConfirming(to);
    else void move(to);
  };

  const recommend = async () => {
    if (!p || !recTo) return;
    setBusy(true);
    try {
      await teamApi.addNote({
        target_type: "application",
        target_id: p.id,
        kind: "recommendation",
        recommended_status: recTo,
        body: recWhy.trim() || "Recommended from the team verdict.",
      });
      toast.success("Recommendation sent to the people who make the decision");
      setRecTo("");
      setRecWhy("");
      await load();
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't send the recommendation"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Team verdict">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727]">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-700">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-gray-900 dark:text-gray-100">Team verdict · {p?.applicant?.full_name || "Candidate"}</h2>
            <p className="truncate text-xs text-gray-500">
              {p ? `${p.job.title} · now in ${current?.name ?? "—"}` : "Loading…"}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-4">
          {!p || !interviews ? (
            <div className="h-40 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
          ) : (
            <>
              <TeamVerdict interviews={interviews} onOpenScorecards={setCards} onOpenAiReport={can("interviews.reports") ? setReport : undefined} />

              <section>
                <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Next step</h3>
                {teamRec && (
                  <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-0.5 text-xs text-violet-800 dark:bg-violet-900/30 dark:text-violet-200">
                    {teamRec}
                  </p>
                )}
                {choices.length === 0 ? (
                  <p className="mt-1 text-xs text-gray-500">This job&apos;s pipeline has no interview or decision stages to move to.</p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {choices.map((s) => {
                      const ok = allowed(s);
                      const isSuggested = s.maps_to_status === suggested;
                      const reject = s.maps_to_status === "rejected";
                      return (
                        <button
                          key={s.id}
                          disabled={!ok || busy}
                          onClick={() => pick(s)}
                          title={ok ? `Move ${name} to ${s.name}` : `Your role can't move candidates to ${s.name}`}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed ${
                            !ok
                              ? "border-gray-200 text-gray-400 dark:border-gray-700"
                              : isSuggested
                                ? reject
                                  ? "border-red-600 bg-red-600 text-white hover:bg-red-700"
                                  : "border-primary-blue bg-primary-blue text-white hover:bg-primary-blue-hover"
                                : reject
                                  ? "border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-900/20"
                                  : "border-gray-300 text-gray-800 hover:border-primary-blue hover:text-primary-blue dark:border-gray-600 dark:text-gray-100"
                          }`}
                        >
                          {!ok ? <Lock className="h-3.5 w-3.5" /> : <ArrowRight className="h-3.5 w-3.5" />}
                          {s.name}
                          {isSuggested && ok && <span className="rounded bg-white/20 px-1 text-[10px] font-semibold uppercase tracking-wide">Suggested</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
                {suggested && choices.some((s) => s.maps_to_status === suggested && allowed(s)) && (
                  <p className="mt-1.5 text-xs text-gray-500">
                    &ldquo;Suggested&rdquo; follows the team verdict. You make the call.
                  </p>
                )}

                {lockedOut && (
                  <div className="mt-3 rounded-lg border border-gray-200 p-3 text-xs dark:border-gray-700">
                    <p className="text-gray-600 dark:text-gray-300">
                      <Lock className="mr-1 inline h-3.5 w-3.5" />
                      Your role can&apos;t make some of these moves. Only teammates allowed to make hiring decisions can move candidates to an
                      offer, hired or rejected.
                    </p>
                    {teamsEnabled && recommendable.some((s) => !allowed(s)) && (
                      <div className="mt-2 space-y-2">
                        <p className="font-medium text-gray-800 dark:text-gray-100">Recommend a step instead. The decision makers are notified.</p>
                        <div className="flex flex-wrap gap-2">
                          <select aria-label="Recommended step" className={`${INPUT} w-44`} value={recTo} onChange={(e) => setRecTo(e.target.value)}>
                            <option value="">Choose a step…</option>
                            {recommendable
                              .filter((s) => !allowed(s))
                              .map((s) => (
                                <option key={s.id} value={s.maps_to_status}>
                                  {s.name}
                                </option>
                              ))}
                          </select>
                          <input
                            aria-label="Why"
                            className={`${INPUT} min-w-[12rem] flex-1`}
                            maxLength={1000}
                            placeholder="Why? (optional)"
                            value={recWhy}
                            onChange={(e) => setRecWhy(e.target.value)}
                          />
                          <button className={BTN_PRIMARY} disabled={!recTo || busy} onClick={recommend}>
                            Recommend
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        <div className="flex justify-end border-t border-gray-100 p-3 dark:border-gray-700">
          <button className={BTN_SECONDARY} onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      {offering && p && (
        <OfferDialog
          applicationId={p.id}
          onClose={() => {
            setOffering(false);
            void load();
          }}
          onChanged={() => {
            void load();
            onChanged?.();
          }}
        />
      )}
      {confirming && p && (
        <MoveDialog
          jobId={p.job.id}
          move={{ card: profileToCard(p), from: current, to: confirming }}
          templates={templates}
          canMessage={can("applicants.message")}
          onCancel={() => setConfirming(null)}
          onConfirm={(opts) => {
            const to = confirming;
            setConfirming(null);
            void move(to, opts);
          }}
        />
      )}
      {cards && <ScorecardsDialog iv={cards} onClose={() => setCards(null)} />}
      {report && <AiReportDialog iv={report} onClose={() => setReport(null)} />}
    </div>
  );
}
