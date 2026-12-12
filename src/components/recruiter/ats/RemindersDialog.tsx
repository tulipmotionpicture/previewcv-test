"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, X } from "lucide-react";
import { atsApi } from "@/lib/atsApi";
import { apiDate } from "@/lib/postedDate";
import { useToast } from "@/context/ToastContext";
import type { ReminderItem } from "@/types/ats";
import { errorMessage } from "./atsUi";
import Pager from "./Pager";
import { reminderTime } from "./RemindMe";

const SIZE = 20;

/** All my reminders, open or done, a page at a time. */
export default function RemindersDialog({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [view, setView] = useState<"open" | "done">("open");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: ReminderItem[]; total: number } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await atsApi.remindersPage({ view, offset: (page - 1) * SIZE, limit: SIZE });
      setData({ items: r.reminders, total: r.total });
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't load your reminders"));
    }
  }, [view, page, toast]);
  useEffect(() => {
    load();
  }, [load]);

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast.success(msg);
      load();
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / SIZE));
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="rems-title">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727]">
        <div className="flex items-center justify-between border-b border-[#E1E8F1] px-5 py-3 dark:border-gray-700">
          <h2 id="rems-title" className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
            <BellRing className="h-5 w-5 text-primary-blue" /> My reminders
          </h2>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex gap-1 px-5 pt-3">
          {(["open", "done"] as const).map((v) => (
            <button key={v} onClick={() => { setView(v); setPage(1); }} aria-pressed={view === v}
              className={`rounded-md px-3 py-1.5 text-sm ${view === v ? "bg-primary-blue text-white" : "text-gray-600 dark:text-gray-300"}`}>
              {v === "open" ? "Open" : "Done"}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-3">
          {!data ? (
            <p className="text-sm text-gray-500">Loading…</p>
          ) : data.items.length === 0 ? (
            <p className="text-sm text-gray-500">{view === "open" ? "No open reminders." : "Nothing done yet."}</p>
          ) : (
            <ul className="divide-y divide-[#E1E8F1] text-sm dark:divide-gray-700">
              {data.items.map((r) => {
                const due = view === "open" && apiDate(r.remind_at).getTime() <= Date.now();
                return (
                  <li key={r.id} className="flex items-start justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block text-gray-900 dark:text-gray-100">{r.note}</span>
                      <span className={`text-xs ${due ? "text-amber-700 dark:text-amber-300" : "text-[#60768D] dark:text-gray-400"}`}>
                        {due ? "Due " : ""}
                        {reminderTime(r.remind_at)}
                        {r.about ? ` · ${r.about}` : ""}
                      </span>
                    </span>
                    <span className="flex shrink-0 gap-3 text-xs">
                      {view === "open" ? (
                        <>
                          <button className="text-[#60768D] hover:text-primary-blue" onClick={() => act(() => atsApi.snoozeReminder(r.id, 24), "Snoozed until tomorrow")}>
                            Tomorrow
                          </button>
                          <button className="text-primary-blue hover:underline" onClick={() => act(() => atsApi.doneReminder(r.id), "Reminder done")}>
                            Done
                          </button>
                        </>
                      ) : (
                        <button className="text-red-600 hover:underline" onClick={() => act(() => atsApi.deleteReminder(r.id), "Reminder deleted")}>
                          Delete
                        </button>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <Pager page={page} pages={pages} total={data?.total ?? 0} size={SIZE} onPage={setPage} noun="reminder"
          className="border-t border-[#E1E8F1] px-5 py-2 dark:border-gray-700" />
      </div>
    </div>
  );
}
