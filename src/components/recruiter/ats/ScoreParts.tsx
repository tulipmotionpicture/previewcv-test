"use client";

import { CheckCircle2, Sparkles, ThumbsDown, ThumbsUp, XCircle, Briefcase } from "lucide-react";
import type { ScoreBreakdown, ScoreFields, TeamRecommendation } from "@/types/ats";
import { applicationStatusLabel } from "@/lib/applicationStatus";

const TIER_STYLE: Record<string, { ring: string; label: string }> = {
  excellent: { ring: "#16a34a", label: "text-green-700 bg-green-50 dark:text-green-300 dark:bg-green-900/30" },
  good: { ring: "#2563eb", label: "text-blue-700 bg-blue-50 dark:text-blue-300 dark:bg-blue-900/30" },
  fair: { ring: "#f59e0b", label: "text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-900/30" },
  weak: { ring: "#ef4444", label: "text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-900/30" },
};

export const tierLabel = (tier?: string | null) => (tier ? tier[0].toUpperCase() + tier.slice(1) : "");

/** Score out of 100 as a ring, coloured by tier. "Limited data" when the CV couldn't be scored. */
export function ScoreRing({ s, size = 40 }: { s: Pick<ScoreFields, "relevance_score" | "relevance_tier" | "insufficient_data">; size?: number }) {
  if (s.insufficient_data || s.relevance_score == null) {
    return (
      <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-500 dark:bg-gray-800 dark:text-gray-400" title="The CV didn't have enough to score">
        Limited data
      </span>
    );
  }
  const score = Math.round(s.relevance_score);
  const style = TIER_STYLE[s.relevance_tier || ""] || TIER_STYLE.weak;
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} title={`${score}/100 · ${tierLabel(s.relevance_tier)}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={3} className="stroke-gray-100 dark:stroke-gray-700" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={3} stroke={style.ring} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} />
      </svg>
      <span className="absolute text-[11px] font-bold" style={{ color: style.ring }}>{score}</span>
    </span>
  );
}

export function TierBadge({ tier, insufficient }: { tier?: string | null; insufficient?: boolean }) {
  if (insufficient || !tier) return null;
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${(TIER_STYLE[tier] || TIER_STYLE.weak).label}`}>{tierLabel(tier)}</span>;
}

/** "3/6 skills · 4.2 yrs" and a red "Missing N required" pill. */
export function SkillsSummary({ s, compact = false }: { s: ScoreFields; compact?: boolean }) {
  const matched = s.matched_required_skills.length;
  const missing = s.missing_required_skills.length;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-gray-600 dark:text-gray-300">
      {s.required_total > 0 && (
        <span className="inline-flex items-center gap-1">
          <CheckCircle2 className="h-3.5 w-3.5 text-green-600" /> {matched}/{s.required_total} skills
        </span>
      )}
      <span className="inline-flex items-center gap-1">
        <Briefcase className="h-3.5 w-3.5 text-gray-400" /> {s.years_experience ?? 0} yrs
      </span>
      {missing > 0 && (
        <span className="inline-flex items-center gap-1 rounded bg-red-50 px-1.5 py-0.5 text-red-700 dark:bg-red-900/30 dark:text-red-300" title={s.missing_required_skills.join(", ")}>
          <XCircle className="h-3 w-3" /> Missing {missing}{compact ? "" : " required"}
        </span>
      )}
    </span>
  );
}

/** A teammate's "recommend shortlist / reject" note. */
export function RecommendationBadge({ rec }: { rec: TeamRecommendation | null }) {
  if (!rec?.status) return null;
  const negative = rec.status === "rejected";
  const who = rec.count > 1 ? `${rec.author_name} +${rec.count - 1}` : rec.author_name;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium ${
        negative ? "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
      }`}
      title={`${rec.author_name} recommends ${applicationStatusLabel(rec.status)}`}
    >
      {negative ? <ThumbsDown className="h-3 w-3" /> : <ThumbsUp className="h-3 w-3" />}
      {applicationStatusLabel(rec.status)} · {who}
    </span>
  );
}

const FACTORS: { key: keyof ScoreBreakdown; label: string; max: number; bar: string }[] = [
  { key: "skills_match", label: "Skills", max: 25, bar: "bg-blue-500" },
  { key: "experience_match", label: "Experience", max: 20, bar: "bg-purple-500" },
  { key: "location_match", label: "Location", max: 15, bar: "bg-emerald-500" },
  { key: "job_type_match", label: "Job type", max: 10, bar: "bg-amber-500" },
  { key: "category_match", label: "Category", max: 10, bar: "bg-blue-500" },
  { key: "salary_match", label: "Salary", max: 5, bar: "bg-emerald-500" },
];

const titleCase = (v: string) => v.replace(/\b\w/g, (c) => c.toUpperCase());

/** The full shortlisting read-out: AI verdict, score breakdown, highlights, skills. */
export function InsightPanel({ s, aiLoading = false, narrow = false }: { s: ScoreFields; aiLoading?: boolean; narrow?: boolean }) {
  return (
    <div className="space-y-4 text-sm">
      {(s.ai_insight || aiLoading) && (
        <div className="flex gap-2 rounded-lg border border-indigo-100 bg-indigo-50/70 p-3 text-gray-700 dark:border-indigo-900 dark:bg-indigo-900/20 dark:text-gray-200">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
          {s.ai_insight ? <p>{s.ai_insight}</p> : <p className="text-gray-400">Writing the AI summary…</p>}
        </div>
      )}

      <div className={`grid grid-cols-1 gap-4 ${narrow ? "" : "md:grid-cols-2"}`}>
        {s.score_breakdown && !s.insufficient_data && (
          <div>
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Score breakdown</h4>
            <div className="grid grid-cols-2 gap-2">
              {FACTORS.map((f) => {
                const v = s.score_breakdown![f.key] ?? 0;
                return (
                  <div key={f.key} className="rounded-md border border-gray-100 p-2 dark:border-gray-700">
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-gray-600 dark:text-gray-300">{f.label}</span>
                      <span className="font-semibold text-gray-800 dark:text-gray-100">
                        {Math.round(v)} <span className="font-normal text-gray-400">/ {f.max}</span>
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-gray-100 dark:bg-gray-700">
                      <div className={`h-1.5 rounded-full ${f.bar}`} style={{ width: `${Math.min(100, (v / f.max) * 100)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {s.highlights.length > 0 && (
          <div>
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Highlights</h4>
            <ul className="space-y-1.5 text-[13px] text-gray-700 dark:text-gray-300">
              {s.highlights.map((h, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                  {h}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {(s.matched_required_skills.length > 0 || s.missing_required_skills.length > 0) && (
        <SkillRow label="Required">
          {s.matched_required_skills.map((k) => (
            <Chip key={`m-${k}`} kind="ok">{titleCase(k)}</Chip>
          ))}
          {s.missing_required_skills.map((k) => (
            <Chip key={`x-${k}`} kind="missing">{titleCase(k)}</Chip>
          ))}
        </SkillRow>
      )}
      {(s.matched_preferred_skills.length > 0 || s.missing_preferred_skills.length > 0) && (
        <SkillRow label="Preferred">
          {s.matched_preferred_skills.map((k) => (
            <Chip key={`pm-${k}`} kind="ok">{titleCase(k)}</Chip>
          ))}
          {s.missing_preferred_skills.map((k) => (
            <Chip key={`px-${k}`} kind="plain">{titleCase(k)}</Chip>
          ))}
        </SkillRow>
      )}
      {s.top_skills.length > 0 && (
        <SkillRow label="Top skills">
          {s.top_skills.map((k) => (
            <Chip key={`t-${k}`} kind="neutral">{titleCase(k)}</Chip>
          ))}
        </SkillRow>
      )}
    </div>
  );
}

function SkillRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-[11px] text-gray-500">{label}:</span>
      {children}
    </div>
  );
}

function Chip({ kind, children }: { kind: "ok" | "missing" | "plain" | "neutral"; children: React.ReactNode }) {
  const cls = {
    ok: "border-green-200 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-900/30 dark:text-green-300",
    missing: "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300",
    plain: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
    neutral: "border-gray-200 bg-gray-50 text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300",
  }[kind];
  return (
    <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] ${cls}`}>
      {kind === "ok" && <CheckCircle2 className="h-3 w-3" />}
      {kind === "missing" && <XCircle className="h-3 w-3" />}
      {children}
    </span>
  );
}
