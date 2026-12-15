"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight, Bot, ExternalLink, FileText, Maximize2, Minimize2, UserRound, X } from "lucide-react";
import type { AiReport, AtsProfile, Interview } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { api } from "@/lib/api";
import { InsightPanel, RecommendationBadge, ScoreRing, SkillsSummary, TierBadge } from "../ScoreParts";
import { AiReportDialog } from "../AiReportDialog";
import ApplicationAnswers from "../ApplicationAnswers";
import { errorMessage } from "../atsUi";

type Tab = "overview" | "ai" | "resume";

/** Where each interviewer keeps the panel: theirs alone, remembered between interviews. */
const PREFS_KEY = "ats-room-candidate-panel";
interface Prefs {
  side: "left" | "right";
  large: boolean;
  tab: Tab;
}
function loadPrefs(): Prefs {
  try {
    return { side: "left", large: false, tab: "overview", ...JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") };
  } catch {
    return { side: "left", large: false, tab: "overview" };
  }
}

/**
 * The candidate at a glance, floating over the call for the interviewer who opened it:
 * shortlisting overview, the AI screening's result and the CV itself.
 */
export default function CandidateOverlay({ iv, onClose }: { iv: Interview; onClose: () => void }) {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [profile, setProfile] = useState<AtsProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [screening, setScreening] = useState<Interview | null | undefined>(undefined);
  const [report, setReport] = useState<AiReport | null>(null);
  const [cvUrl, setCvUrl] = useState<string | null | undefined>(undefined);
  const [fullReport, setFullReport] = useState(false);

  const set = (p: Partial<Prefs>) =>
    setPrefs((cur) => {
      const next = { ...cur, ...p };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        /* private mode: just don't remember */
      }
      return next;
    });

  useEffect(() => {
    atsApi.profile(iv.application_id).then(setProfile).catch((e) => setProfileError(errorMessage(e, "Couldn't load the candidate.")));
    atsApi
      .interviews({ application_id: iv.application_id })
      .then((list) => {
        // The latest AI screening with a report (or the latest one at all).
        const ai = list.filter((x) => x.kind === "ai_screening").reverse();
        const pick = ai.find((x) => x.ai?.status === "done") ?? ai[0] ?? null;
        setScreening(pick);
        if (pick?.ai?.status === "done") atsApi.aiReport(pick.id).then(setReport).catch(() => {});
      })
      .catch(() => setScreening(null));
  }, [iv.application_id]);

  // The CV link is signed and short-lived: fetch it only when the tab is opened.
  useEffect(() => {
    if (prefs.tab !== "resume" || cvUrl !== undefined) return;
    api
      .getApplicationResumeDownloadUrl(iv.application_id)
      .then((r) => setCvUrl(r.download_url || null))
      .catch(() => setCvUrl(null));
  }, [prefs.tab, cvUrl, iv.application_id]);

  const size = prefs.large ? "h-[88%] w-[min(880px,94%)]" : "max-h-[70%] w-[min(380px,92%)]";
  const tabs: [Tab, string, typeof UserRound][] = [
    ["overview", "Overview", UserRound],
    ["ai", "AI screening", Bot],
    ["resume", "CV", FileText],
  ];
  const rep = report?.report;

  return (
    <div
      className={`absolute top-3 z-20 flex flex-col overflow-hidden rounded-xl border border-white/10 bg-white text-gray-900 shadow-2xl dark:bg-[#1f1e1e] dark:text-gray-100 ${size} ${
        prefs.side === "left" ? "left-3" : "right-3"
      }`}
      role="dialog"
      aria-label={`About ${iv.candidate.name ?? "the candidate"}`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-3 py-2 dark:border-gray-700">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{iv.candidate.name ?? "Candidate"}</p>
          <p className="truncate text-[11px] text-gray-500">
            {[iv.job_title, iv.stage && `Stage: ${iv.stage}`, iv.candidate.email].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 text-gray-500">
          <button
            title={prefs.side === "left" ? "Move to the right" : "Move to the left"}
            aria-label="Move panel"
            onClick={() => set({ side: prefs.side === "left" ? "right" : "left" })}
            className="rounded p-1 hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>
          <button
            title={prefs.large ? "Smaller" : "Larger"}
            aria-label={prefs.large ? "Make smaller" : "Make larger"}
            onClick={() => set({ large: !prefs.large })}
            className="rounded p-1 hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            {prefs.large ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button title="Hide" aria-label="Hide candidate panel" onClick={onClose} className="rounded p-1 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex border-b border-gray-100 text-xs dark:border-gray-700" role="tablist">
        {tabs.map(([key, label, Icon]) => (
          <button
            key={key}
            role="tab"
            aria-selected={prefs.tab === key}
            onClick={() => set({ tab: key })}
            className={`flex flex-1 items-center justify-center gap-1 py-2 ${
              prefs.tab === key ? "border-b-2 border-primary-blue font-medium text-primary-blue" : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      <div className={`min-h-0 flex-1 ${prefs.tab === "resume" ? "flex flex-col" : "overflow-y-auto p-3"} text-sm`}>
        {prefs.tab === "overview" &&
          (profileError ? (
            <p className="text-gray-500">{profileError}</p>
          ) : !profile ? (
            <div className="h-32 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <ScoreRing s={profile} size={44} />
                <div className="space-y-1">
                  <TierBadge tier={profile.relevance_tier} insufficient={profile.insufficient_data} />
                  <SkillsSummary s={profile} />
                </div>
                <RecommendationBadge rec={profile.team_recommendation} />
              </div>
              {rep && (
                <button
                  onClick={() => set({ tab: "ai" })}
                  className="flex w-full items-center justify-between rounded-lg bg-primary-blue/10 px-3 py-2 text-left text-xs text-primary-blue"
                >
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Bot className="h-4 w-4" /> AI screening score
                  </span>
                  <span className="text-base font-semibold tabular-nums">{rep.overall_score.toFixed(1)} / 10</span>
                </button>
              )}
              {profile.screening && <ApplicationAnswers screening={profile.screening} compact />}
              <InsightPanel s={profile} narrow={!prefs.large} />
            </div>
          ))}

        {prefs.tab === "ai" &&
          (screening === undefined ? (
            <div className="h-32 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
          ) : !screening ? (
            <p className="text-gray-500">No AI screening for this application.</p>
          ) : !rep ? (
            <p className="text-gray-500">
              {screening.ai?.status === "done" ? "Loading the report…" : "The AI screening hasn't produced a report yet."}
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-primary-blue/10 px-3 py-2 text-center">
                  <p className="text-2xl font-semibold tabular-nums text-primary-blue">{rep.overall_score.toFixed(1)}</p>
                  <p className="text-[10px] text-gray-500">out of 10</p>
                </div>
                <dl className="flex-1 space-y-0.5 text-xs">
                  {(
                    [
                      ["Technical", rep.individual_scores.technical_competence],
                      ["Communication", rep.individual_scores.communication_clarity],
                      ["Fit for the role", rep.individual_scores.role_alignment],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k} className="flex justify-between">
                      <dt className="text-gray-500">{k}</dt>
                      <dd className="font-semibold tabular-nums">{v}/10</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <p className="text-gray-700 dark:text-gray-200">{rep.summary}</p>
              {rep.evidence.some((x) => x.type === "red_flag") && (
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Worth probing</p>
                  <ul className="list-disc space-y-0.5 pl-4 text-gray-700 dark:text-gray-200">
                    {rep.evidence
                      .filter((x) => x.type === "red_flag")
                      .map((x) => (
                        <li key={x.detail}>{x.detail}</li>
                      ))}
                  </ul>
                </div>
              )}
              {rep.integrity_concerns.length > 0 && (
                <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-900/20 dark:text-amber-100">
                  Integrity: {rep.integrity_concerns.join(" ")}
                </p>
              )}
              <button onClick={() => setFullReport(true)} className="text-xs font-medium text-primary-blue hover:underline">
                Open the full AI report
              </button>
            </div>
          ))}

        {prefs.tab === "resume" &&
          (cvUrl === undefined ? (
            <div className="m-3 h-32 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
          ) : !cvUrl ? (
            <p className="p-3 text-gray-500">This application has no CV to show.</p>
          ) : (
            <>
              <iframe title={`CV of ${iv.candidate.name ?? "the candidate"}`} src={cvUrl} className="min-h-[320px] w-full flex-1 bg-white" />
              <a
                href={cvUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 border-t border-gray-100 px-3 py-1.5 text-xs text-primary-blue hover:underline dark:border-gray-700"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open in a new tab
              </a>
            </>
          ))}
      </div>
      {fullReport && screening && <AiReportDialog iv={screening} onClose={() => setFullReport(false)} />}
    </div>
  );
}
