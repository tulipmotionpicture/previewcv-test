"use client";

import { useMemo } from "react";
import { INPUT } from "./atsUi";

const pad = (n: number) => String(n).padStart(2, "0");

/** A local date and time as "YYYY-MM-DDTHH:mm" (what the pickers here hold). */
export const toLocalValue = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** The next quarter hour from now (12:23 -> 12:30). */
export function nextQuarter(): string {
  const d = new Date();
  d.setSeconds(0, 0);
  d.setMinutes(Math.ceil((d.getMinutes() + 1) / 15) * 15);
  return toLocalValue(d);
}

const QUICK = [
  { label: "Now", minutes: 0 },
  { label: "In 5 min", minutes: 5 },
  { label: "In 15 min", minutes: 15 },
  { label: "In 30 min", minutes: 30 },
];

const timeLabel = (t: string) =>
  new Date(`2000-01-01T${t}:00`).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

/** Date plus a time list in 5-minute steps (today: from now on), with quick "now" picks.
 *  Our own controls, so every browser offers the same times, starting from now. */
export default function WhenPicker({
  value,
  onChange,
  label = "Date and time",
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
}) {
  const [day, time] = value ? value.split("T") : ["", ""];
  const today = toLocalValue(new Date()).slice(0, 10);

  const times = useMemo(() => {
    const now = new Date();
    const from = day === today ? Math.ceil((now.getHours() * 60 + now.getMinutes()) / 5) * 5 : 0;
    const out: string[] = [];
    for (let m = from; m < 24 * 60; m += 5) out.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
    if (time && !out.includes(time)) out.push(time); // e.g. "Now" at 12:23, or a time already set
    return out.sort();
  }, [day, time, today]);

  const quick = (minutes: number) => {
    const d = new Date(Date.now() + minutes * 60_000);
    d.setSeconds(0, 0);
    onChange(toLocalValue(d));
  };

  return (
    <div className="space-y-1.5">
      <span className="block font-medium text-gray-700 dark:text-gray-200">{label}</span>
      <div className="grid grid-cols-2 gap-2">
        <input
          type="date"
          aria-label="Date"
          className={`${INPUT} w-full`}
          min={today}
          value={day}
          onChange={(e) => e.target.value && onChange(`${e.target.value}T${time || "09:00"}`)}
        />
        <select aria-label="Time" className={`${INPUT} w-full`} value={time} onChange={(e) => onChange(`${day || today}T${e.target.value}`)}>
          {times.map((t) => (
            <option key={t} value={t}>
              {timeLabel(t)}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {QUICK.map((q) => (
          <button
            key={q.label}
            type="button"
            onClick={() => quick(q.minutes)}
            className="rounded-md border border-gray-200 px-2 py-0.5 text-xs text-gray-600 hover:border-primary-blue hover:text-primary-blue dark:border-gray-600 dark:text-gray-300"
          >
            {q.label}
          </button>
        ))}
      </div>
    </div>
  );
}
