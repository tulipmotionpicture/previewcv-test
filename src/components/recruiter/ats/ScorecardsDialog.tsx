"use client";

import { X } from "lucide-react";
import type { Interview } from "@/types/ats";
import { apiDate } from "@/lib/postedDate";
import ScorecardPanel from "./room/ScorecardPanel";

/** Every scorecard for one interview: yours to fill in, and the team's once yours is in. */
export default function ScorecardsDialog({ iv, onClose }: { iv: Interview; onClose: () => void }) {
  const when = apiDate(iv.scheduled_at).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Scorecards">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-100 p-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-gray-900">Scorecards · {iv.candidate.name ?? "Candidate"}</h2>
            <p className="truncate text-xs text-gray-500">
              {iv.round_name}
              {iv.job_title ? ` · ${iv.job_title}` : ""} · {when}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-4 text-gray-900">
          <ScorecardPanel interviewId={iv.id} />
        </div>
      </div>
    </div>
  );
}
