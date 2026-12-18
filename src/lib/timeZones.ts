import { apiDate } from "./postedDate";

/** The browser's time zone, e.g. "Asia/Kolkata" ("" when it can't say). */
export function deviceZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
}

/** Sent with signed-in requests, so emails and notifications show times on this person's clock. */
export function zoneHeader(): Record<string, string> {
  const zone = typeof window === "undefined" ? "" : deviceZone();
  return zone ? { "X-Time-Zone": zone } : {};
}

const parts = (at: Date, zone?: string) =>
  at.toLocaleString("en-GB", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Does a clock in `zone` read something else than this browser's at that moment? Compares the
 *  clocks, not the names: Asia/Calcutta and Asia/Kolkata are the same. */
export function differsHere(at: Date, zone: string | null | undefined): boolean {
  if (!zone || Number.isNaN(at.getTime())) return false;
  try {
    return parts(at, zone) !== parts(at);
  } catch {
    return false; // a zone this browser doesn't know
  }
}

/** "Tue, 22 Dec, 3:00 am" on a clock in `zone`. */
export const timeIn = (at: Date | string, zone: string) =>
  (typeof at === "string" ? apiDate(at) : at).toLocaleString(undefined, {
    timeZone: zone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });

/** Between 9 pm and 7 am there: worth a second look before asking someone to an interview. */
export function isNightIn(at: Date, zone: string): boolean {
  const hour = Number(at.toLocaleString("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }));
  return hour >= 21 || hour < 7;
}

/** "Dubai" from "Asia/Dubai". */
export const zoneCity = (zone: string) => (zone.split("/").pop() ?? zone).replace(/_/g, " ");
