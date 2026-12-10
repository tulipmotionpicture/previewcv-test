import type { AtsCard, AtsProfile } from "@/types/ats";

/** The pipeline card for a candidate's full profile, for dialogs that take a card (moves). */
export function profileToCard(p: AtsProfile): AtsCard {
  return {
    id: p.id, status: p.status, stage_id: p.stage_id, applied_at: p.applied_at, source: p.source, viewed: true,
    applicant: { id: p.applicant?.id ?? 0, full_name: p.applicant?.full_name ?? null, email: p.applicant?.email ?? null,
      city: p.applicant?.city ?? null, country: p.applicant?.country ?? null, current_title: p.resume?.current_title ?? null },
    relevance_score: p.relevance_score, relevance_tier: p.relevance_tier, years_experience: p.years_experience,
    insufficient_data: p.insufficient_data, score_breakdown: p.score_breakdown, top_skills: p.top_skills,
    highlights: p.highlights, matched_required_skills: p.matched_required_skills,
    missing_required_skills: p.missing_required_skills, matched_preferred_skills: p.matched_preferred_skills,
    missing_preferred_skills: p.missing_preferred_skills, required_total: p.required_total,
    ai_insight: p.ai_insight, team_recommendation: p.team_recommendation,
    tags: p.tags, assigned_member: p.assigned_member,
  };
}
