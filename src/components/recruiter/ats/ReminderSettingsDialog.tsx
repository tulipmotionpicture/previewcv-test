"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import type { ReminderRuleKey, ReminderRules, ReminderSettings } from "@/types/ats";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage, shortDate } from "./atsUi";

type Field = "days" | "hours" | "escalate_hours";
const RULES: { key: ReminderRuleKey; title: string; who: string; fields: { f: Field; before: string; after: string }[] }[] = [
  { key: "approvals", title: "Job request approvals", who: "The approver", fields: [{ f: "days", before: "When a request has waited", after: "days for someone's approval" }] },
  { key: "unreviewed", title: "Applicants not looked at", who: "The job's hiring manager (or the account owner)", fields: [{ f: "days", before: "When applicants have waited", after: "days for a first look" }] },
  {
    key: "scorecards", title: "Missing scorecards", who: "The interviewer, then the job's hiring manager", fields: [
      { f: "hours", before: "Remind the interviewer again after", after: "hours" },
      { f: "escalate_hours", before: "Tell the hiring manager after", after: "hours" },
    ],
  },
  {
    key: "confirm", title: "Interviewers who haven't accepted", who: "The interviewer; a day before, whoever scheduled it",
    fields: [{ f: "hours", before: "Ask the interviewer again after", after: "hours" }],
  },
  {
    key: "decision", title: "Decisions after the scorecards", who: "The job's hiring manager (else the owner), then the owner",
    fields: [{ f: "days", before: "When all scorecards have been in for", after: "days without a decision" }],
  },
  {
    key: "assigned", title: "Candidates their owner hasn't moved", who: "The candidate's owner, then the job's hiring manager",
    fields: [{ f: "days", before: "When an owned candidate has waited", after: "days for a next step" }],
  },
  { key: "replies", title: "Candidate messages without a reply", who: "The applicant's owner, else the hiring manager", fields: [{ f: "days", before: "When a candidate has waited", after: "days for a reply" }] },
  { key: "pick_time", title: "Interview time not picked", who: "The candidate; the team when every offered time has passed", fields: [{ f: "days", before: "Remind the candidate after", after: "days" }] },
  { key: "ai_screening", title: "AI interview not taken", who: "The candidate, a day before the deadline", fields: [] },
  { key: "screening_questions", title: "Screening questions unanswered", who: "The candidate", fields: [{ f: "days", before: "Remind the candidate after", after: "days" }] },
];

/** The company's automatic reminders: on or off, and after how long. */
export default function ReminderSettingsDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [data, setData] = useState<ReminderSettings | null>(null);
  const [rules, setRules] = useState<ReminderRules | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    atsApi
      .reminderSettings()
      .then((d) => {
        setData(d);
        setRules(d.rules);
      })
      .catch((e) => toast.error(errorMessage(e, "Couldn't load reminder settings")));
  }, [toast]);

  const set = (key: ReminderRuleKey, patch: Partial<ReminderRules[ReminderRuleKey]>) =>
    setRules((r) => (r ? { ...r, [key]: { ...r[key], ...patch } } : r));

  const save = async () => {
    if (!rules) return;
    setSaving(true);
    try {
      const d = await atsApi.saveReminderSettings(rules);
      setData(d);
      setRules(d.rules);
      toast.success("Reminder settings saved");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save"));
    } finally {
      setSaving(false);
    }
  };

  const canEdit = !!data?.can_edit;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="rem-title">
      <div className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-xl bg-white p-5 text-sm shadow-xl dark:bg-[#282727]">
        <h2 id="rem-title" className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
          <BellRing className="h-5 w-5 text-primary-blue" /> Automatic reminders
        </h2>
        <p className="text-gray-600 dark:text-gray-300">
          PreviewCV nudges people when something has been waiting too long, by email, notification and push. Each nudge is sent
          once per thing. {canEdit ? "" : "Only people with the Hiring settings permission can change these."}
        </p>
        {!rules ? (
          <p className="text-gray-500">Loading…</p>
        ) : (
          <ul className="divide-y divide-[#E1E8F1] rounded-lg border border-[#E1E8F1] dark:divide-gray-700 dark:border-gray-700">
            {RULES.map((r) => {
              const v = rules[r.key];
              if (!v) return null; // an older server without this rule
              return (
                <li key={r.key} className="space-y-2 p-3">
                  <label className="flex items-start gap-2">
                    <input type="checkbox" className="mt-0.5" checked={v.on} disabled={!canEdit} onChange={(e) => set(r.key, { on: e.target.checked })} />
                    <span>
                      <span className="font-medium text-gray-900 dark:text-gray-100">{r.title}</span>
                      <span className="block text-xs text-gray-500">To: {r.who}</span>
                    </span>
                  </label>
                  {v.on && r.fields.map(({ f, before, after }) => (
                    <div key={f} className="ml-6 flex flex-wrap items-center gap-2 text-gray-700 dark:text-gray-200">
                      {before}
                      <input type="number" min={1} className={`${INPUT} w-20`} value={v[f] ?? ""} disabled={!canEdit}
                        aria-label={`${r.title}: ${before} ${after}`}
                        onChange={(e) => set(r.key, { [f]: Number(e.target.value) })} />
                      {after}
                    </div>
                  ))}
                </li>
              );
            })}
          </ul>
        )}
        {data?.updated_at && (
          <p className="text-xs text-gray-500">
            Updated {shortDate(data.updated_at)}
            {data.updated_by_name ? ` by ${data.updated_by_name}` : ""}.
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button className={BTN_SECONDARY} onClick={onClose}>{canEdit ? "Cancel" : "Close"}</button>
          {canEdit && <button className={BTN_PRIMARY} disabled={saving || !rules} onClick={save}>Save</button>}
        </div>
      </div>
    </div>
  );
}
