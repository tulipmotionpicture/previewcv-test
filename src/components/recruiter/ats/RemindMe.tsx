"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import type { ReminderItem } from "@/types/ats";
import { apiDate } from "@/lib/postedDate";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";
import { askForDesktopAlerts } from "./ReminderAlert";

type Target = { type: "application" | "job" | "requisition"; id: number } | null;

const at = (d: Date, h: number, m = 0) => {
  const x = new Date(d);
  x.setHours(h, m, 0, 0);
  return x;
};
const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

/** Quick picks in the person's own time zone. */
function quickTimes(): { label: string; when: Date }[] {
  const now = new Date();
  const out: { label: string; when: Date }[] = [];
  if (now.getHours() < 15) out.push({ label: "Later today (5 pm)", when: at(now, 17) });
  out.push({ label: "Tomorrow at 9", when: at(addDays(now, 1), 9) });
  out.push({ label: "In 3 days", when: at(addDays(now, 3), 9) });
  const monday = addDays(now, ((8 - now.getDay()) % 7) || 7);
  out.push({ label: "Next Monday at 9", when: at(monday, 9) });
  return out;
}

const localInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const reminderTime = (iso: string) =>
  apiDate(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** The form: a note and when. Used by "Remind me" and on Hiring Home. */
export function ReminderForm({
  target,
  initialNote = "",
  onSaved,
  onCancel,
}: {
  target: Target;
  initialNote?: string;
  onSaved: (r: ReminderItem) => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const quick = quickTimes();
  const [note, setNote] = useState(initialNote);
  const [when, setWhen] = useState(localInput(quick[0].when));
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const d = new Date(when);
    if (!note.trim()) return toast.error("Add a note so you know what it's about.");
    if (Number.isNaN(d.getTime()) || d.getTime() < Date.now()) return toast.error("Pick a time in the future.");
    setSaving(true);
    askForDesktopAlerts(); // so it can alert even when this tab is in the background
    try {
      const r = await atsApi.addReminder({
        note: note.trim(),
        remind_at: d.toISOString(),
        ...(target ? { target_type: target.type, target_id: target.id } : {}),
      });
      toast.success(`Reminder set for ${reminderTime(r.remind_at)}`);
      onSaved(r);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't set the reminder"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 text-sm">
      <label className="block">
        <span className="text-gray-600 dark:text-gray-300">Note</span>
        <textarea className={`${INPUT} mt-1 w-full`} rows={2} maxLength={1000} value={note} autoFocus
          placeholder="e.g. Call about notice period" onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-1.5">
        {quick.map((q) => (
          <button key={q.label} type="button" onClick={() => setWhen(localInput(q.when))}
            className={`rounded-full border px-2.5 py-1 text-xs ${when === localInput(q.when)
              ? "border-primary-blue bg-blue-50 text-primary-blue dark:bg-blue-900/30"
              : "border-gray-200 text-gray-600 dark:border-gray-600 dark:text-gray-300"}`}>
            {q.label}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="text-gray-600 dark:text-gray-300">When</span>
        <input type="datetime-local" className={`${INPUT} mt-1 w-full`} value={when} onChange={(e) => setWhen(e.target.value)} />
      </label>
      <p className="text-xs text-gray-500">At that time PreviewCV plays a sound and shows an alert if it&apos;s open, and sends a notification, a push to your phone and an email.</p>
      <div className="flex gap-2">
        <button className={BTN_PRIMARY} disabled={saving} onClick={save}>Set reminder</button>
        <button className={BTN_SECONDARY} disabled={saving} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

/** "Remind me" on a candidate, job or job request; shows the next open reminder on it. */
export default function RemindMe({ type, id, label = "Remind me" }: { type: "application" | "job" | "requisition"; id: number; label?: string }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState<ReminderItem[] | null>(null);

  const load = useCallback(() => {
    atsApi.reminders({ target_type: type, target_id: id }).then(setMine).catch(() => setMine(null));
  }, [type, id]);
  useEffect(() => {
    load();
  }, [load]);

  if (mine === null) return null; // older backend: hide
  const next = mine[0];

  const done = async (r: ReminderItem) => {
    try {
      await atsApi.doneReminder(r.id);
      toast.success("Reminder done");
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="relative">
      <button className={`${BTN_SECONDARY} whitespace-nowrap`} onClick={() => setOpen((o) => !o)} aria-expanded={open}
        title={next ? `Reminder: ${next.note}` : "Get a reminder about this"}>
        <BellRing className={`h-4 w-4 ${next ? "text-primary-blue" : ""}`} />
        {next ? reminderTime(next.remind_at) : label}
      </button>
      {open && (
        <div className="absolute right-0 z-[80] mt-2 w-80 rounded-xl border border-[#E1E8F1] bg-white p-4 shadow-xl dark:border-gray-700 dark:bg-[#282727]">
          {mine.length > 0 && (
            <ul className="mb-3 space-y-2 border-b border-[#E1E8F1] pb-3 text-sm dark:border-gray-700">
              {mine.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block text-gray-900 dark:text-gray-100">{r.note}</span>
                    <span className="text-xs text-gray-500">{reminderTime(r.remind_at)}</span>
                  </span>
                  <button className="shrink-0 text-xs text-primary-blue hover:underline" onClick={() => done(r)}>Done</button>
                </li>
              ))}
            </ul>
          )}
          <ReminderForm target={{ type, id }} onCancel={() => setOpen(false)} onSaved={() => { setOpen(false); load(); }} />
        </div>
      )}
    </div>
  );
}
