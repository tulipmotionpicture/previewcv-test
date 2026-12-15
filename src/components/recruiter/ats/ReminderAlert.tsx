"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, Volume2, VolumeX, X } from "lucide-react";
import { atsApi } from "@/lib/atsApi";
import { apiDate } from "@/lib/postedDate";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import { useToast } from "@/context/ToastContext";
import type { ReminderItem } from "@/types/ats";
import { errorMessage } from "./atsUi";
import { reminderTime } from "./RemindMe";

const SEEN_KEY = "pcv.reminders.alerted";
const MUTE_KEY = "pcv.reminders.muted";
const CHIME_EVERY_MS = 30_000;
const CHIMES = 3;

// --- sound -----------------------------------------------------------------------------------------

let audio: AudioContext | null = null;

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audio) audio = new Ctx();
  return audio;
}

/** A short rising three-note chime, made in the browser (no sound file to load). */
export function playChime() {
  const ctx = context();
  if (!ctx) return;
  if (ctx.state === "suspended") ctx.resume().catch(() => undefined);
  const start = ctx.currentTime + 0.05;
  [880, 1108.7, 1318.5].forEach((freq, i) => {
    const t = start + i * 0.18;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.5);
  });
}

/** Browsers only allow sound after the person has clicked or typed on the page once. */
function unlockOnFirstGesture() {
  const unlock = () => {
    const ctx = context();
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => undefined);
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

/** Ask once (when someone sets a reminder) so alerts can show even when this tab is hidden. */
export function askForDesktopAlerts() {
  if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
    Notification.requestPermission().catch(() => undefined);
  }
}

// --- the alert -------------------------------------------------------------------------------------

const seenKey = (r: ReminderItem) => `${r.id}@${r.remind_at}`;

function loadSeen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

function saveSeen(seen: Set<string>) {
  localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-200)));
}

/**
 * Watches for my reminders coming due while PreviewCV is open: plays a chime (again every 30
 * seconds, up to 3 times, until handled), shows a large alert, flashes the tab title, and shows a
 * desktop notification when the tab is in the background. Each reminder alerts once per browser.
 */
export default function ReminderAlert({ onOpen }: { onOpen: (r: ReminderItem) => void }) {
  const toast = useToast();
  const [queue, setQueue] = useState<ReminderItem[]>([]);
  const [muted, setMuted] = useState(false);
  const [available, setAvailable] = useState(true);
  const mutedRef = useRef(false);
  const current = queue[0];

  useEffect(() => {
    const m = localStorage.getItem(MUTE_KEY) === "1";
    setMuted(m);
    mutedRef.current = m;
    unlockOnFirstGesture();
  }, []);

  const check = useCallback(async () => {
    if (!available) return;
    let open: ReminderItem[];
    try {
      open = await atsApi.reminders({ view: "open" });
    } catch {
      setAvailable(false); // hiring system off or older backend
      return;
    }
    const now = Date.now();
    const seen = loadSeen();
    const fresh = open.filter((r) => apiDate(r.remind_at).getTime() <= now && !seen.has(seenKey(r)));
    if (!fresh.length) return;
    fresh.forEach((r) => seen.add(seenKey(r)));
    saveSeen(seen);
    setQueue((q) => [...q, ...fresh.filter((r) => !q.some((x) => x.id === r.id))]);
    if (document.hidden && "Notification" in window && Notification.permission === "granted") {
      fresh.forEach((r) => {
        const n = new Notification(`Reminder${r.about ? `: ${r.about}` : ""}`, {
          body: r.note, tag: `pcv-reminder-${r.id}`, requireInteraction: true,
        });
        n.onclick = () => {
          window.focus();
          n.close();
        };
      });
    }
  }, [available]);

  // Every minute, and straight away when a notification arrives for me.
  useEffect(() => {
    check();
    const t = window.setInterval(check, 60_000);
    return () => window.clearInterval(t);
  }, [check]);
  useLiveUpdates((e) => e.t === "notification", check, { delay: 300, maxWait: 1500, enabled: available });

  // Sound and a flashing tab title while an alert is showing.
  useEffect(() => {
    if (!current) return;
    let played = 0;
    const chime = () => {
      if (!mutedRef.current && played < CHIMES) {
        playChime();
        if ("vibrate" in navigator) navigator.vibrate?.([200, 100, 200]);
      }
      played += 1;
    };
    chime();
    const ring = window.setInterval(chime, CHIME_EVERY_MS);
    const title = document.title;
    let flip = false;
    const flash = window.setInterval(() => {
      flip = !flip;
      document.title = flip ? `Reminder: ${current.note.slice(0, 40)}` : title;
    }, 1000);
    return () => {
      window.clearInterval(ring);
      window.clearInterval(flash);
      document.title = title;
    };
  }, [current]);

  const next = () => setQueue((q) => q.slice(1));

  const act = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn();
      toast.success(done);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    next();
  };

  const toggleMute = () => {
    const m = !muted;
    setMuted(m);
    mutedRef.current = m;
    localStorage.setItem(MUTE_KEY, m ? "1" : "0");
    if (!m) playChime();
  };

  if (!current) return null;
  return (
    <div className="fixed inset-x-0 top-4 z-[90] flex justify-center px-4" role="alertdialog" aria-live="assertive"
      aria-labelledby="reminder-alert-title">
      <div className="w-full max-w-md animate-[pulse_1.2s_ease-in-out_2] rounded-2xl border-2 border-primary-blue bg-white p-5 shadow-2xl dark:bg-[#282727]">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-blue text-white">
            <BellRing className="h-6 w-6 animate-bounce" />
          </span>
          <div className="min-w-0 flex-1">
            <p id="reminder-alert-title" className="text-xs font-semibold uppercase tracking-wide text-primary-blue">
              Reminder{queue.length > 1 ? ` (1 of ${queue.length})` : ""}
            </p>
            <p className="mt-1 text-base font-semibold text-gray-900 dark:text-gray-100">{current.note}</p>
            <p className="mt-0.5 text-sm text-[#60768D] dark:text-gray-400">
              {current.about ? `${current.about} · ` : ""}
              {reminderTime(current.remind_at)}
            </p>
          </div>
          <button onClick={toggleMute} aria-label={muted ? "Turn reminder sound on" : "Mute reminder sound"}
            title={muted ? "Sound off" : "Sound on"} className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>
          <button onClick={next} aria-label="Dismiss" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {(current.about || current.link) && (
            <button className="rounded-lg bg-primary-blue px-3 py-1.5 text-sm font-medium text-white"
              onClick={() => { onOpen(current); next(); }}>
              Open
            </button>
          )}
          <button className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700 dark:border-gray-600 dark:text-gray-200"
            onClick={() => act(() => atsApi.snoozeReminder(current.id, 1), "Snoozed for an hour")}>
            In an hour
          </button>
          <button className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700 dark:border-gray-600 dark:text-gray-200"
            onClick={() => act(() => atsApi.snoozeReminder(current.id, 24), "Snoozed until tomorrow")}>
            Tomorrow
          </button>
          <button className="rounded-lg border border-green-600 px-3 py-1.5 text-sm font-medium text-green-700 dark:text-green-300"
            onClick={() => act(() => atsApi.doneReminder(current.id), "Reminder done")}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
