"use client";

import { useEffect, useState } from "react";
import { Mail, X } from "lucide-react";
import type { EmailSettings } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, errorMessage } from "./atsUi";

const ROWS: { key: keyof EmailSettings; label: string; hint: string }[] = [
  { key: "interviews", label: "Interviews", hint: "When you're added to an interview, it moves or is cancelled, and reminders" },
  { key: "scorecards", label: "Scorecard reminders", hint: "When your scorecard is still open after an interview" },
  { key: "applications", label: "Applications and offers", hint: "New applications (company owner), withdrawals, replies, and offers accepted, declined or expired" },
];

/** Your own ATS email settings. In-app and push notifications always arrive. */
export default function EmailSettingsDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [value, setValue] = useState<EmailSettings | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    atsApi.emailSettings().then(setValue).catch((e) => toast.error(errorMessage(e)));
  }, [toast]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="email-settings-title">
      <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-[#282727]">
        <div className="flex items-start justify-between">
          <h2 id="email-settings-title" className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
            <Mail className="h-5 w-5 text-primary-blue" /> My email notifications
          </h2>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Choose which emails you get. You&apos;ll still see everything in the notification bell and on your phone.
        </p>
        <ul className="mt-4 space-y-3">
          {ROWS.map((r) => (
            <li key={r.key}>
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4"
                  disabled={!value}
                  checked={value?.[r.key] ?? true}
                  onChange={(e) => value && setValue({ ...value, [r.key]: e.target.checked })}
                />
                <span>
                  <span className="block text-sm font-medium text-gray-800 dark:text-gray-100">{r.label}</span>
                  <span className="text-xs text-gray-500">{r.hint}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <div className="mt-5 flex justify-end gap-2">
          <button className={BTN_SECONDARY} onClick={onClose}>
            Cancel
          </button>
          <button
            className={BTN_PRIMARY}
            disabled={!value || saving}
            onClick={async () => {
              if (!value) return;
              setSaving(true);
              try {
                await atsApi.saveEmailSettings(value);
                toast.success("Email settings saved");
                onClose();
              } catch (e) {
                toast.error(errorMessage(e, "Couldn't save"));
                setSaving(false);
              }
            }}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
