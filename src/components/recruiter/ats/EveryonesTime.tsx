"use client";

import { useEffect, useState } from "react";
import { atsApi } from "@/lib/atsApi";
import { differsHere, isNightIn, timeIn, zoneCity } from "@/lib/timeZones";

export interface Zones {
  candidate: string | null;
  /** "owner" | "m:<id>" -> zone; people whose zone isn't known are absent. */
  team: Record<string, string>;
}

/** Everyone's time zone for an application (empty until loaded, or on an older backend). */
export function useZones(applicationId: number): Zones | null {
  const [zones, setZones] = useState<Zones | null>(null);
  useEffect(() => {
    let on = true;
    atsApi
      .timeZones(applicationId)
      .then((z) => on && setZones(z))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [applicationId]);
  return zones;
}

/** What the chosen time (or times) is for the candidate and interviewers on a different clock. */
export default function EveryonesTime({
  zones,
  times,
  candidateName,
  people,
}: {
  zones: Zones | null;
  /** Local values from the pickers ("YYYY-MM-DDTHH:mm"). */
  times: string[];
  candidateName: string;
  /** The chosen interviewers. */
  people: { key: string; name: string }[];
}) {
  const at = times.filter(Boolean).map((t) => new Date(t)).filter((d) => !Number.isNaN(d.getTime()));
  if (!zones || at.length === 0) return null;
  const rows = [
    { key: "candidate", name: candidateName, zone: zones.candidate },
    ...people.map((p) => ({ ...p, zone: zones.team[p.key] ?? null })),
  ].flatMap((r) => (r.zone && at.some((d) => differsHere(d, r.zone)) ? [{ ...r, zone: r.zone }] : []));
  if (rows.length === 0) return null;
  return (
    <ul aria-label="Their local time" className="space-y-1 rounded-lg bg-gray-50 p-2.5 text-xs text-gray-700 dark:bg-[#1f1f1f] dark:text-gray-300">
      {rows.map((r) => {
        const night = at.filter((d) => isNightIn(d, r.zone)).length;
        return (
          <li key={r.key}>
            <span className="font-medium">
              For {r.name} ({zoneCity(r.zone)} time):
            </span>{" "}
            {at.map((d) => timeIn(d, r.zone)).join(" · ")}
            {night > 0 && (
              <span className="font-medium text-amber-700 dark:text-amber-300">
                {" "}
                {at.length === 1 ? "This is night-time for them." : `${night} of these ${night === 1 ? "is" : "are"} at night for them.`}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
