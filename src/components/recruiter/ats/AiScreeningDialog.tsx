"use client";

import { useEffect, useState } from "react";
import { Bot } from "lucide-react";
import type { AiAvailability, Interview } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";
import { useInterviewCreditCost } from "./InterviewCreditCost";

const LANGUAGES = ["auto", "English", "Hindi", "Tamil", "Telugu", "Kannada", "Malayalam", "Marathi", "Bengali", "Gujarati", "Punjabi", "Arabic"];

interface Props {
  applicationId: number;
  candidateName: string;
  limits: AiAvailability;
  onClose: () => void;
  onSent: (iv: Interview) => void;
}

/** Send an AI screening: a short video interview the candidate takes with an AI interviewer before a deadline. */
export default function AiScreeningDialog({ applicationId, candidateName, limits, onClose, onSent }: Props) {
  const toast = useToast();
  const [days, setDays] = useState(limits.default_deadline_days);
  const [minutes, setMinutes] = useState(Math.min(15, limits.max_minutes));
  const [language, setLanguage] = useState("auto");
  const [focus, setFocus] = useState("");
  const [busy, setBusy] = useState(false);
  const minuteOptions = [10, 15, 20, 25, 30, 45].filter((m) => m <= limits.max_minutes);
  const cost = useInterviewCreditCost("ai_screening", minutes);

  const send = async () => {
    setBusy(true);
    try {
      const iv = await atsApi.sendAiScreening(applicationId, {
        deadline_days: days,
        minutes,
        language,
        focus: focus.trim() || undefined,
      });
      toast.success(`${candidateName} has been invited to the AI screening.`);
      onSent(iv);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't send the AI screening"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="ai-title">
      <div className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 text-sm shadow-xl dark:bg-[#282727]">
        <div>
          <h2 id="ai-title" className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
            <Bot className="h-5 w-5 text-primary-blue" /> AI screening · {candidateName}
          </h2>
          <p className="mt-1 text-gray-600 dark:text-gray-300">
            An AI interviewer asks questions built from their CV and this job, follows up, and checks they&apos;re really the
            candidate. You get a scored report, the transcript and the recording. The AI never rejects anyone: you decide.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label className="block font-medium text-gray-700 dark:text-gray-200">
            Take it within
            <select className={`${INPUT} mt-1 w-full`} value={days} onChange={(e) => setDays(Number(e.target.value))}>
              {[1, 2, 3, 5, 7, 10, 14].map((d) => (
                <option key={d} value={d}>
                  {d} day{d === 1 ? "" : "s"}
                </option>
              ))}
            </select>
          </label>
          <label className="block font-medium text-gray-700 dark:text-gray-200">
            Length
            <select className={`${INPUT} mt-1 w-full`} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
              {minuteOptions.map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </label>
          <label className="block font-medium text-gray-700 dark:text-gray-200">
            Language
            <select className={`${INPUT} mt-1 w-full`} value={language} onChange={(e) => setLanguage(e.target.value)}>
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {l === "auto" ? "Their choice" : l}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block font-medium text-gray-700 dark:text-gray-200">
          Also ask about (optional)
          <textarea
            className={`${INPUT} mt-1 w-full`}
            rows={3}
            maxLength={1000}
            placeholder="e.g. Experience with Kafka; willingness to work night shifts"
            value={focus}
            onChange={(e) => setFocus(e.target.value)}
          />
        </label>
        <p className="text-xs text-gray-500">They&apos;re emailed and notified in the app. The interview is recorded with their consent.</p>
        {cost.node}
        <div className="flex justify-end gap-2">
          <button className={BTN_SECONDARY} onClick={onClose}>
            Cancel
          </button>
          <button className={BTN_PRIMARY} disabled={busy || cost.blocked} onClick={send}>
            {busy ? "Sending…" : "Send AI screening"}
          </button>
        </div>
      </div>
    </div>
  );
}

let cached: Promise<AiAvailability | null> | null = null;

/** Whether AI screening / AI notes are on (null while loading or when AI is off). Cached per page load. */
export function useAiAvailability(): AiAvailability | null {
  const [v, setV] = useState<AiAvailability | null>(null);
  useEffect(() => {
    cached = cached ?? atsApi.aiAvailability().catch(() => null);
    cached.then(setV);
  }, []);
  return v;
}
