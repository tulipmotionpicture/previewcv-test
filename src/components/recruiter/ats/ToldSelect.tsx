import type { AtsTemplate } from "@/types/ats";
import { INPUT } from "./atsUi";
import { effectiveEmail, emailOptions } from "./stageRules";

interface Props {
  stageName: string;
  /** What candidates see at this stage. */
  status: string;
  /** "off", "never", "standard" or "template:<id>" (see stageRules); "" where ``unset`` is offered. */
  value: string;
  templates: AtsTemplate[];
  /** A first choice that sets nothing ("As each job has it"). */
  unset?: string;
  onChange: (value: string) => void;
}

const HELP =
  "What the candidate gets (email and app notification) when moved into this stage. You can change it for each move.";
const OWN_MESSAGE: Record<string, string> = {
  interview_scheduled: " Booking an interview sends its own invitation.",
  offered: " Sending an offer letter has its own email.",
};

/** What candidates are told when they're moved into a stage. */
export default function ToldSelect({ stageName, status, value, templates, unset, onChange }: Props) {
  return (
    <select
      aria-label={`What ${stageName} tells candidates`}
      className={`${INPUT} max-w-[290px]`}
      value={value === "" ? "" : effectiveEmail(value, status)}
      title={HELP + (OWN_MESSAGE[status] ?? "")}
      onChange={(e) => onChange(e.target.value)}
    >
      {unset && <option value="">{unset}</option>}
      {emailOptions(status, templates).map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
      {value.startsWith("template:") && !templates.some((t) => `template:${t.id}` === value) && (
        <option value={value}>Template (no longer available)</option>
      )}
    </select>
  );
}
