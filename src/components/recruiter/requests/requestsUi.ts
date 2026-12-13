import type { ExperienceLevel, JobDetails, JobType, OrgPerson, OrgTree, OrgUnit, Requisition } from "@/lib/orgApi";

export const CURRENCIES = ["INR", "AED", "SAR", "QAR", "KWD", "BHD", "OMR", "USD", "EUR", "GBP", "SGD"];

/** Gulf salaries are quoted per month; elsewhere per year. */
const MONTHLY = new Set(["AED", "SAR", "QAR", "KWD", "BHD", "OMR"]);
export const periodFor = (currency: string): NonNullable<Requisition["salary_period"]> =>
  MONTHLY.has(currency) ? "month" : "year";

/** A starting currency from the browser's time zone; the user can change it. */
export function guessCurrency(): string {
  let zone = "";
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    /* ignore */
  }
  const byZone: Record<string, string> = {
    "Asia/Dubai": "AED", "Asia/Riyadh": "SAR", "Asia/Qatar": "QAR", "Asia/Kuwait": "KWD", "Asia/Bahrain": "BHD",
    "Asia/Muscat": "OMR", "Asia/Kolkata": "INR", "Asia/Calcutta": "INR", "Asia/Singapore": "SGD", "Europe/London": "GBP",
  };
  if (byZone[zone]) return byZone[zone];
  if (zone.startsWith("Europe/")) return "EUR";
  return "USD";
}

export const WORK_MODES: { value: NonNullable<Requisition["work_mode"]>; label: string }[] = [
  { value: "onsite", label: "On site" },
  { value: "hybrid", label: "Hybrid" },
  { value: "remote", label: "Remote" },
];

export const EMPLOYMENT_TYPES: { value: NonNullable<Requisition["employment_type"]>; label: string }[] = [
  { value: "full_time", label: "Full time" },
  { value: "part_time", label: "Part time" },
  { value: "contract", label: "Contract" },
  { value: "internship", label: "Internship" },
  { value: "temporary", label: "Temporary" },
];

/** Same options and labels as the Create job form. */
export const JOB_TYPES: { value: JobType; label: string }[] = [
  { value: "full_time", label: "Full Time" },
  { value: "part_time", label: "Part Time" },
  { value: "contract", label: "Contract" },
  { value: "internship", label: "Internship" },
  { value: "freelance", label: "Freelance" },
  { value: "temporary", label: "Temporary" },
];

export const EXPERIENCE_LEVELS: { value: ExperienceLevel; label: string }[] = [
  { value: "entry", label: "Entry Level (0-1 years)" },
  { value: "junior", label: "Junior (1-3 years)" },
  { value: "mid", label: "Mid Level (3-5 years)" },
  { value: "senior", label: "Senior (5-10 years)" },
  { value: "lead", label: "Lead (10+ years)" },
  { value: "director", label: "Director" },
  { value: "executive", label: "Executive" },
];

/** "City, State, Country" from the job part of a request. */
export const placeOf = (d: Pick<JobDetails, "city" | "state" | "country">) =>
  [d.city, d.state, d.country].map((x) => (x || "").trim()).filter(Boolean).join(", ");

/** Rich text with no words in it (tags and spaces only). */
export const isHtmlEmpty = (html?: string | null) =>
  !html || !html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();

export const PRIORITIES: { value: Requisition["priority"]; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

export const PRIORITY_PILL: Record<Requisition["priority"], string> = {
  low: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300",
  normal: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200",
  high: "bg-amber-50 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
  urgent: "bg-red-50 text-red-700 dark:bg-red-900/40 dark:text-red-200",
};

export const labelOf = <T extends string>(list: { value: T; label: string }[], v?: T | null) =>
  list.find((x) => x.value === v)?.label || "";

export const departments = (tree: OrgTree | null): OrgUnit[] =>
  (tree?.units || []).filter((u) => u.kind === "department" && !u.archived).sort((a, b) => a.name.localeCompare(b.name));

export const teamsOf = (tree: OrgTree | null, departmentId: number | null): OrgUnit[] =>
  departmentId
    ? (tree?.units || []).filter((u) => u.kind === "team" && !u.archived && u.parent_id === departmentId)
      .sort((a, b) => a.name.localeCompare(b.name))
    : [];

export const activePeople = (tree: OrgTree | null): OrgPerson[] =>
  (tree?.people || []).filter((p) => p.status === "active").sort((a, b) => a.name.localeCompare(b.name));

export function experienceLabel(r: Pick<Requisition, "experience_min" | "experience_max">): string {
  const { experience_min: lo, experience_max: hi } = r;
  if (lo == null && hi == null) return "";
  if (lo != null && hi != null) return lo === hi ? `${lo} years` : `${lo} - ${hi} years`;
  return lo != null ? `${lo}+ years` : `Up to ${hi} years`;
}

/** Turns the plain text the job writer returns into simple HTML, the same way the Create job form does
 * (paragraphs, and "- " or "• " lines as bullet lists). */
export function textToHtml(text?: string | null): string {
  if (!text) return "";
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  let html = "";
  let inList = false;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) {
      if (inList) {
        html += "</ul>";
        inList = false;
      }
      continue;
    }
    if (/^[-•]\s+/.test(line)) {
      if (!inList) {
        html += "<ul>";
        inList = true;
      }
      html += `<li>${esc(line.replace(/^[-•]\s+/, ""))}</li>`;
    } else {
      if (inList) {
        html += "</ul>";
        inList = false;
      }
      html += `<p>${esc(line)}</p>`;
    }
  }
  return inList ? `${html}</ul>` : html;
}

const FIELD_NAMES: Record<string, string> = {
  openings: "openings",
  salary_min: "minimum salary",
  salary_max: "maximum salary",
  currency: "currency",
  salary_period: "salary period",
};

const fieldList = (v: unknown) =>
  Array.isArray(v) ? v.map((f) => FIELD_NAMES[String(f)] || String(f).replace(/_/g, " ")).join(", ") : "";

/** One line of the history, in plain words. */
export function describeEvent(e: { kind: string; by: string; detail: Record<string, unknown> | null }): {
  text: string;
  note?: string;
} {
  const d = e.detail || {};
  const str = (k: string) => (typeof d[k] === "string" && d[k] ? (d[k] as string) : undefined);
  const by = e.by || "Someone";
  switch (e.kind) {
    case "created":
      return str("backfill_of")
        ? { text: d.automatic ? `Drafted automatically as a backfill for ${str("backfill_of")}` : `${by} drafted it as a backfill for ${str("backfill_of")}` }
        : { text: `${by} created the request` };
    case "submitted": {
      const round = typeof d.round === "number" && d.round > 1 ? ` (round ${d.round})` : "";
      const reason = str("reason");
      return {
        text: `${by} sent it for approval${round}`,
        note: reason?.startsWith("Changed after approval:")
          ? `Changed after approval: ${fieldList(reason.replace("Changed after approval:", "").split(",").map((s) => s.trim()))}`
          : reason,
      };
    }
    case "edited": {
      const fields = fieldList(d.fields);
      return { text: `${by} edited it`, note: fields ? `Changed ${fields}` : undefined };
    }
    case "recalled":
      return { text: `${by} took it back to make changes` };
    case "approved":
      if (typeof d.step === "number") return { text: `${by} approved step ${d.step}`, note: str("comment") };
      return { text: "Approved by everyone needed", note: str("note") };
    case "resumed":
      return { text: `${by} took it off hold` };
    case "rejected":
      return { text: `${by} rejected it${typeof d.step === "number" ? ` at step ${d.step}` : ""}`, note: str("comment") };
    case "changes_requested":
      return { text: `${by} asked for changes`, note: str("comment") };
    case "on_hold":
      return { text: `${by} put it on hold`, note: str("reason") };
    case "cancelled":
      return { text: `${by} cancelled it`, note: str("reason") };
    case "assigned":
      return { text: str("recruiter") ? `${by} assigned ${str("recruiter")} as the recruiter` : `${by} removed the recruiter` };
    case "converted":
      return { text: `${by} created the job${str("job_title") ? ` "${str("job_title")}"` : ""}` };
    case "hires": {
      const n = typeof d.hires === "number" ? d.hires : 0;
      return { text: `${n} ${n === 1 ? "person" : "people"} hired so far` };
    }
    case "filled":
      return { text: "All openings filled" };
    case "reopened":
      return { text: "A hire backed out, so an opening is open again" };
    case "backfill":
      return {
        text: d.automatic
          ? `A hire backed out after the job closed: backfill ${str("backfill") ?? ""} drafted`
          : `${by} asked for a backfill (${str("backfill") ?? "new request"})`,
      };
    default:
      return { text: `${by}: ${e.kind.replace(/_/g, " ")}` };
  }
}

export const DECISION_LABEL: Record<string, string> = {
  approved: "Approved",
  rejected: "Rejected",
  changes_requested: "Asked for changes",
};
