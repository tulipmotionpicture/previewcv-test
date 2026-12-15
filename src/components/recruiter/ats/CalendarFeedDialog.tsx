"use client";

import { useEffect, useState } from "react";
import { CalendarPlus, CheckCircle2, Copy, Link2, RefreshCw } from "lucide-react";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import type { CalendarSyncInfo } from "@/types/ats";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, dateTime, errorMessage } from "./atsUi";

/** My private calendar link: subscribe once in Google, Outlook or Apple Calendar. */
export default function CalendarFeedDialog({ onClose, notice = null }: { onClose: () => void; notice?: "permission" | null }) {
  const toast = useToast();
  const [rawFeed, setFeed] = useState<{ url: string; webcal: string; token?: string } | null>(null);
  // Show the feed on PreviewCV's own address (the backend's is never shown). Older backends send
  // no token: use the address they give.
  const feed = rawFeed && rawFeed.token && typeof window !== "undefined"
    ? (() => {
        const url = `${window.location.origin}/calendar/${rawFeed.token}.ics`;
        return { url, webcal: url.replace(/^https?:\/\//, "webcal://") };
      })()
    : rawFeed;
  const [busy, setBusy] = useState(false);

  // Two-way sync with Google or Outlook (only when the server has the keys).
  const [sync, setSync] = useState<CalendarSyncInfo | null>(null);

  useEffect(() => {
    atsApi.calendarFeed().then(setFeed).catch((e) => toast.error(errorMessage(e, "Couldn't load your calendar link")));
    atsApi.calendarSync().then(setSync).catch(() => setSync(null));
  }, [toast]);

  const connect = async (provider: "google" | "microsoft") => {
    setBusy(true);
    try {
      const back = `${window.location.origin}/recruiter/dashboard?tab=interviews`;
      window.location.href = (await atsApi.connectCalendar(provider, back)).url;
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };

  const runSync = async () => {
    setBusy(true);
    try {
      const r = await atsApi.syncCalendarNow();
      setSync((s) => (s ? { ...s, connection: r.connection } : s));
      toast.success(r.connection?.last_error ? r.connection.last_error : "Your calendar is up to date");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    if (!window.confirm("Disconnect your calendar? Interviews PreviewCV added to it are removed from it.")) return;
    setBusy(true);
    try {
      await atsApi.disconnectCalendar();
      setSync((s) => (s ? { ...s, connection: null } : s));
      toast.success("Calendar disconnected");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const conn = sync?.connection;
  const showSync = !!sync && (sync.providers.length > 0 || !!conn);

  const copy = async () => {
    if (!feed) return;
    await navigator.clipboard.writeText(feed.url);
    toast.success("Link copied");
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="feed-title">
      <div className="w-full max-w-lg space-y-4 rounded-xl bg-white p-5 text-sm shadow-xl dark:bg-[#282727]">
        <h2 id="feed-title" className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
          <CalendarPlus className="h-5 w-5 text-primary-blue" /> Add my interviews to my calendar
        </h2>
        {notice === "permission" && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-100" role="alert">
            <p className="font-medium">Your calendar isn&apos;t connected yet</p>
            <p className="mt-1">
              Calendar access wasn&apos;t allowed. Connect again and, on the permissions screen, tick{" "}
              <span className="font-medium">&quot;View and edit events on all your calendars&quot;</span> (Google) or accept
              the calendar permission (Microsoft).
            </p>
          </div>
        )}
        {showSync && (
          <div className="space-y-2 rounded-lg border border-[#E1E8F1] p-3 dark:border-gray-700">
            <p className="flex items-center gap-2 font-medium text-gray-900 dark:text-gray-100">
              <Link2 className="h-4 w-4 text-primary-blue" /> Connect your calendar (two-way)
            </p>
            {conn ? (
              <>
                <p className="text-gray-600 dark:text-gray-300">
                  {conn.status === "active" ? (
                    <CheckCircle2 className="mr-1 inline h-4 w-4 text-green-600" />
                  ) : null}
                  {conn.label}
                  {conn.account_email ? ` (${conn.account_email})` : ""}
                  {conn.status === "active"
                    ? `: your interviews are added and kept up to date, and your busy times count when someone schedules you.${conn.last_synced_at ? ` Last synced ${dateTime(conn.last_synced_at)}.` : ""}`
                    : ": not working. Connect it again."}
                </p>
                {conn.last_error && conn.status === "active" && <p className="text-xs text-amber-700 dark:text-amber-300">{conn.last_error}</p>}
                <div className="flex flex-wrap gap-2">
                  {conn.status === "active" ? (
                    <button className={BTN_SECONDARY} disabled={busy} onClick={runSync}>
                      <RefreshCw className="h-4 w-4" /> Sync now
                    </button>
                  ) : (
                    <button className={BTN_PRIMARY} disabled={busy} onClick={() => connect(conn.provider)}>
                      Connect again
                    </button>
                  )}
                  <button className={BTN_SECONDARY} disabled={busy} onClick={disconnect}>
                    Disconnect
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-gray-600 dark:text-gray-300">
                  PreviewCV adds your interviews to your calendar, moves or removes them when they change, and checks your
                  busy times when someone schedules you. It only touches events it created.
                </p>
                <div className="flex flex-wrap gap-2">
                  {sync!.providers.map((p) => (
                    <button key={p.key} className={BTN_PRIMARY} disabled={busy} onClick={() => connect(p.key)}>
                      Connect {p.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
        <p className="text-gray-600 dark:text-gray-300">
          {showSync ? "Or subscribe to this read-only link" : "Subscribe to this link once"} and every interview you&apos;re on appears in your calendar, kept up to date as
          times change. Interview emails also carry a calendar invite.
        </p>
        <div className="flex gap-2">
          <input readOnly aria-label="Calendar link" className={`${INPUT} min-w-0 flex-1 font-mono text-xs`} value={feed?.url ?? "Loading…"} />
          <button className={BTN_SECONDARY} onClick={copy} disabled={!feed}>
            <Copy className="h-4 w-4" /> Copy
          </button>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-gray-600 dark:text-gray-300">
          <li>
            <span className="font-medium">Google Calendar:</span> Other calendars, +, From URL, then paste the link.
          </li>
          <li>
            <span className="font-medium">Outlook:</span> Add calendar, Subscribe from web, then paste the link.
          </li>
          <li>
            <span className="font-medium">Apple Calendar:</span>{" "}
            {feed ? (
              <a className="text-primary-blue underline" href={feed.webcal}>
                open it directly
              </a>
            ) : (
              "open it directly"
            )}
            , or File, New Calendar Subscription.
          </li>
        </ul>
        <p className="text-xs text-gray-500">
          Calendar apps refresh it every few hours. Keep the link private: anyone with it can see your interview times and
          candidates&apos; names. If it was shared by mistake, get a new one; the old one stops working.
        </p>
        <div className="flex justify-between gap-2">
          <button
            className={BTN_SECONDARY}
            disabled={busy}
            onClick={async () => {
              if (!window.confirm("Get a new link? Calendars subscribed to the old one stop updating.")) return;
              setBusy(true);
              try {
                setFeed(await atsApi.resetCalendarFeed());
                toast.success("New link ready. Subscribe to it again in your calendar.");
              } catch (e) {
                toast.error(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <RefreshCw className="h-4 w-4" /> New link
          </button>
          <button className={BTN_PRIMARY} onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
