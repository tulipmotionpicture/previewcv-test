"use client";

import { useEffect, useState } from "react";
import { CalendarPlus, Copy, RefreshCw } from "lucide-react";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";

/** My private calendar link: subscribe once in Google, Outlook or Apple Calendar. */
export default function CalendarFeedDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [feed, setFeed] = useState<{ url: string; webcal: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    atsApi.calendarFeed().then(setFeed).catch((e) => toast.error(errorMessage(e, "Couldn't load your calendar link")));
  }, [toast]);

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
        <p className="text-gray-600 dark:text-gray-300">
          Subscribe to this link once and every interview you&apos;re on appears in your calendar, kept up to date as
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
