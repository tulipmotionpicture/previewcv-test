import type { AtsStage, AtsTemplate, StageEmailMode, StageGap } from "@/types/ats";
import { CANDIDATE_NOTIFIED_STATUSES, applicationStatusLabel } from "@/lib/applicationStatus";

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

/** The standard stages where the company chooses what candidates are told (the backend's
 * STANDARD_EMAIL_STAGES). Applied and Withdrawn are the candidate's own doing. */
export const STANDARD_TOLD = STANDARD_STAGES.filter((s) => s.key !== "applied" && s.key !== "withdrawn");
export const canSetTold = (status: string) => STANDARD_TOLD.some((s) => s.key === status);

/** Statuses with a standard (platform) email a stage can send again. */
export const STANDARD_EMAIL_STATUSES: ReadonlySet<string> = new Set(["under_review", "shortlisted", "interview_scheduled"]);

/** True when moving someone into this stage emails them on its own (a stage with an email set). */
export const hasStageEmail = (s: Pick<AtsStage, "email_mode" | "email_template_id">) =>
  s.email_mode === "standard" || (s.email_mode === "template" && !!s.email_template_id);

/** True when a move into this stage would tell someone now in ``status`` (so it can be switched off). */
export const moveTells = (status: string, to: AtsStage) =>
  hasStageEmail(to) || (to.maps_to_status !== status && CANDIDATE_NOTIFIED_STATUSES.has(to.maps_to_status));

/** Whether "Tell the candidate" starts ticked for a move into this stage. */
export const tellsByDefault = (to: Pick<AtsStage, "email_mode">) => to.email_mode !== "never";

/** Moves that open the move window first: the candidate would be told, or a reason is needed. */
export const needsMoveDialog = (status: string, to: AtsStage) =>
  to.maps_to_status === "rejected" || moveTells(status, to);

/** The email setting as one select value: "off", "never", "standard" or "template:<id>". */
export const emailValue = (mode?: StageEmailMode | null, templateId?: number | null) =>
  mode === "template" && templateId ? `template:${templateId}` : mode === "standard" || mode === "never" ? mode : "off";

export const parseEmailValue = (v: string): { email_mode: StageEmailMode; email_template_id: number | null } =>
  v.startsWith("template:")
    ? { email_mode: "template", email_template_id: Number(v.slice(9)) }
    : { email_mode: v === "standard" || v === "never" ? v : "off", email_template_id: null };

/** The setting as it works in a stage whose candidates see ``status``: no standard email where that
 * status has none, and "only if their status changes" is "never" where no one is told about it. */
export function effectiveEmail(value: string, status: string) {
  const v = value === "standard" && !STANDARD_EMAIL_STATUSES.has(status) ? "off" : value;
  return v === "off" && !CANDIDATE_NOTIFIED_STATUSES.has(status) ? "never" : v;
}

/** The choices for what a stage tells candidates, for a stage whose candidates see ``status``. */
export function emailOptions(status: string, templates: AtsTemplate[]): { value: string; label: string }[] {
  const out = [{ value: "never", label: "Never tell the candidate" }];
  if (CANDIDATE_NOTIFIED_STATUSES.has(status)) {
    out.unshift({ value: "off", label: "Tell them only if their status changes" });
  }
  if (STANDARD_EMAIL_STATUSES.has(status)) {
    out.push({ value: "standard", label: `Always send the standard email: ${applicationStatusLabel(status)}` });
  }
  templates.forEach((t) => out.push({ value: `template:${t.id}`, label: `Always send the template: ${t.name}` }));
  return out;
}

/** "Asha moved to Interview. Owner: Priya." */
export const movedMessage = (name: string | null | undefined, stage: string, owner?: { name: string | null } | null) =>
  `${name || "Candidate"} moved to ${stage}${owner?.name ? `. Owner: ${owner.name}` : ""}`;

/** Fill the placeholders the dialog knows; the server fills the rest when it sends. */
export function fillTemplate(body: string, values: { fullName?: string | null; stage?: string }) {
  const full = values.fullName || "";
  return body.replace(/\{\{\s*(first_name|candidate_name|stage)\s*\}\}/g, (_, k: string) =>
    k === "first_name" ? full.split(" ")[0] : k === "candidate_name" ? full : values.stage || "",
  );
}
