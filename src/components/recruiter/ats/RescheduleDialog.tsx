"use client";

import { useState } from "react";
import type { Interview } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { apiDate } from "@/lib/postedDate";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";
import WhenPicker, { toLocalValue as local } from "./WhenPicker";
import EveryonesTime, { useZones } from "./EveryonesTime";
import { deviceZone } from "@/lib/timeZones";

/** Move an interview (e.g. to a time the candidate suggested). Everyone is emailed the change. */
export default function RescheduleDialog({ iv, onClose, onDone }: { iv: Interview; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const zones = useZones(iv.application_id);
  const req = iv.reschedule_request;
  const [when, setWhen] = useState(local(req?.times?.[0] ? apiDate(req.times[0]) : apiDate(iv.scheduled_at)));
  const [duration, setDuration] = useState(iv.duration_minutes);
  const [busy, setBusy] = useState(false);

  const save = async (allowConflict = false) => {
    setBusy(true);
    try {
      await atsApi.updateInterview(iv.id, {
        scheduled_at: new Date(when).toISOString(),
        duration_minutes: duration,
        timezone: deviceZone() || undefined,
        allow_conflict: allowConflict,
      });
      toast.success(`Moved. ${iv.candidate.name ?? "The candidate"} and the interviewers have been emailed.`);
      onDone();
    } catch (e) {
      const detail = (e as { detail?: { code?: string; message?: string } }).detail;
      if (detail?.code === "schedule_conflict") {
        setBusy(false);
        if (window.confirm(`${detail.message}\n\nMove it anyway?`)) await save(true);
        return;
      }
      toast.error(errorMessage(e, "Couldn't move the interview"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="resched-title">
      <div className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl dark:bg-[#282727]">
        <h2 id="resched-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">
          Change the time · {iv.round_name}
        </h2>
        {req && (
          <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-100">
            <p className="font-medium">{iv.candidate.name} asked for another time</p>
            <p className="mt-0.5">“{req.reason}”</p>
            {req.times.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {req.times.map((t) => (
                  <button
                    key={t}
                    onClick={() => setWhen(local(apiDate(t)))}
                    className="rounded-md border border-amber-300 bg-white px-2 py-0.5 text-xs hover:bg-amber-100 dark:bg-transparent"
                  >
                    {apiDate(t).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="space-y-3 text-sm">
          <WhenPicker label="New date and time" value={when} onChange={setWhen} />
          <p className="text-xs text-gray-500">Times are in your time zone ({deviceZone() || "this device's"}).</p>
          <EveryonesTime
            zones={zones}
            times={[when]}
            candidateName={iv.candidate.name ?? "the candidate"}
            people={iv.interviewers.filter((p) => p.key !== iv.my_key)}
          />
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-200">
            Length
            <select className={`${INPUT} mt-1`} value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
              {[15, 30, 45, 60, 90, 120].map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex justify-end gap-2">
          <button className={BTN_SECONDARY} onClick={onClose}>
            Cancel
          </button>
          <button className={BTN_PRIMARY} disabled={busy || !when} onClick={() => save()}>
            {busy ? "Saving…" : "Move interview"}
          </button>
        </div>
      </div>
    </div>
  );
}
