"use client";

import { useCallback, useEffect, useState } from "react";
import type { Interview } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { apiDate } from "@/lib/postedDate";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import InterviewList from "./InterviewList";
import { CARD, errorMessage } from "./atsUi";

type Range = "upcoming" | "past";

/** All the company's interviews (or just mine), grouped by day. */
export default function InterviewsPage() {
  const { can } = useRecruiterAuth();
  const toast = useToast();
  const [range, setRange] = useState<Range>("upcoming");
  const [mine, setMine] = useState(true);
  const [items, setItems] = useState<Interview[] | null>(null);

  const load = useCallback(async () => {
    setItems(null);
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 3600_000).toISOString();
    try {
      const list = await atsApi.interviews(
        range === "upcoming"
          ? { from: dayAgo, mine }
          : { from: new Date(now.getTime() - 90 * 24 * 3600_000).toISOString(), to: now.toISOString(), mine },
      );
      const open = (iv: Interview) => iv.status === "scheduled" || iv.status === "in_progress";
      setItems(range === "upcoming" ? list.filter(open) : list.filter((iv) => !open(iv)).reverse());
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't load interviews"));
      setItems([]);
    }
  }, [range, mine, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const groups = new Map<string, Interview[]>();
  (items || []).forEach((iv) => {
    const day = apiDate(iv.scheduled_at).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
    groups.set(day, [...(groups.get(day) || []), iv]);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Interviews</h1>
          <p className="text-sm text-[#60768D] dark:text-gray-400">
            Schedule interviews from a candidate&apos;s panel in the Hiring Pipeline. Join from here when it&apos;s time.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-gray-200 p-0.5 dark:border-gray-600">
            {(["upcoming", "past"] as const).map((r) => (
              <button key={r} onClick={() => setRange(r)} aria-pressed={range === r}
                className={`rounded-md px-3 py-1.5 text-sm capitalize ${range === r ? "bg-primary-blue text-white" : "text-gray-600 dark:text-gray-300"}`}>
                {r}
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-1.5 text-sm text-gray-700 dark:text-gray-200">
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Only mine
          </label>
        </div>
      </div>

      {items === null ? (
        <div className={`${CARD} h-40 animate-pulse`} />
      ) : items.length === 0 ? (
        <div className={`${CARD} p-10 text-center text-sm text-gray-500`}>
          {range === "upcoming" ? "No upcoming interviews." : "No interviews in the last 90 days."}
        </div>
      ) : (
        [...groups.entries()].map(([day, list]) => (
          <section key={day} className={`${CARD} p-4`}>
            <h2 className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-200">{day}</h2>
            <InterviewList
              interviews={list}
              showCandidate
              onCancel={
                can("applicants.interview")
                  ? async (iv) => {
                      const reason = window.prompt(`Cancel "${iv.round_name}" with ${iv.candidate.name}? They'll be emailed. Reason (optional):`, "");
                      if (reason === null) return;
                      try {
                        await atsApi.cancelInterview(iv.id, reason || undefined);
                        toast.success("Interview cancelled");
                        load();
                      } catch (e) {
                        toast.error(errorMessage(e));
                      }
                    }
                  : undefined
              }
            />
          </section>
        ))
      )}
    </div>
  );
}
