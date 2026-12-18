import type { AtsStage, AtsTemplate, StageEmailMode, StageGap } from "@/types/ats";
import { applicationStatusLabel } from "@/lib/applicationStatus";

/** The nine standard stages, in their fixed order (keyed by status). */
export const STANDARD_STAGES: { key: string; name: string }[] = [
  { key: "applied", name: "Applied" },
  { key: "under_review", name: "Screening" },
  { key: "shortlisted", name: "Shortlisted" },
  { key: "interview_scheduled", name: "Interview" },
  { key: "interviewed", name: "Interviewed" },
  { key: "offered", name: "Offer" },
  { key: "accepted", name: "Hired" },
  { key: "rejected", name: "Rejected" },
  { key: "withdrawn", name: "Withdrawn" },
];

/** Where the company's own stages can go (after these standard stages: Applied to Hired), and
 * what the candidate sees in each gap. Mirrors the backend's CUSTOM_STATUS_AFTER. */
export const GAP_STATUS: Record<StageGap, string> = {
  applied: "under_review",
  under_review: "under_review",
  shortlisted: "shortlisted",
  interview_scheduled: "interview_scheduled",
  interviewed: "interviewed",
  offered: "offered",
  accepted: "accepted",
};
export const GAPS = Object.keys(GAP_STATUS) as StageGap[];

export const gapLabel = (gap: StageGap) => `After ${STANDARD_STAGES.find((s) => s.key === gap)?.name ?? gap}`;

/** Statuses with a standard (platform) email an own stage can send again. */
export const STANDARD_EMAIL_STATUSES: ReadonlySet<string> = new Set(["under_review", "shortlisted", "interview_scheduled"]);

/** True when moving someone into this stage emails them on its own (an own stage with an email set). */
export const hasStageEmail = (s: Pick<AtsStage, "standard" | "email_mode" | "email_template_id">) =>
  !s.standard && (s.email_mode === "standard" || (s.email_mode === "template" && !!s.email_template_id));

/** The email setting as one select value: "off", "standard" or "template:<id>". */
export const emailValue = (mode?: StageEmailMode | null, templateId?: number | null) =>
  mode === "template" && templateId ? `template:${templateId}` : mode === "standard" ? "standard" : "off";

export const parseEmailValue = (v: string): { email_mode: StageEmailMode; email_template_id: number | null } =>
  v.startsWith("template:")
    ? { email_mode: "template", email_template_id: Number(v.slice(9)) }
    : { email_mode: v === "standard" ? "standard" : "off", email_template_id: null };

/** The choices for an own stage's email, for a stage whose candidates see ``status``. */
export function emailOptions(status: string, templates: AtsTemplate[]): { value: string; label: string }[] {
  const out = [{ value: "off", label: "No email of its own" }];
  if (STANDARD_EMAIL_STATUSES.has(status)) {
    out.push({ value: "standard", label: `Standard email: ${applicationStatusLabel(status)}` });
  }
  templates.forEach((t) => out.push({ value: `template:${t.id}`, label: `Template: ${t.name}` }));
  return out;
}

/** Fill the placeholders the dialog knows; the server fills the rest when it sends. */
export function fillTemplate(body: string, values: { fullName?: string | null; stage?: string }) {
  const full = values.fullName || "";
  return body.replace(/\{\{\s*(first_name|candidate_name|stage)\s*\}\}/g, (_, k: string) =>
    k === "first_name" ? full.split(" ")[0] : k === "candidate_name" ? full : values.stage || "",
  );
}
