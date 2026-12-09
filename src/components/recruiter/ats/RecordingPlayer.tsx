"use client";

import { useEffect, useState } from "react";
import { PlayCircle, X } from "lucide-react";
import type { Interview } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { errorMessage } from "./atsUi";

type Rec = Interview["recordings"][number];

const length = (s: number | null) => (s == null ? "" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

const NOTE: Record<string, string> = {
  starting: "Recording…",
  recording: "Recording…",
  processing: "Preparing the recording…",
  failed: "Recording failed",
  deleted: "Deleted after 90 days",
};

/** Recordings of one interview: play a finished one through a short-lived signed link. */
export function Recordings({ iv }: { iv: Interview }) {
  const { can } = useRecruiterAuth();
  const [playing, setPlaying] = useState<Rec | null>(null);
  // Recordings are for the people who interview or decide, not screeners.
  if (!iv.recordings.length || !(can("applicants.interview") || can("applicants.decide"))) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {iv.recordings.map((r, i) =>
        r.status === "complete" ? (
          <button
            key={r.id}
            onClick={() => setPlaying(r)}
            className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2 py-1 text-xs text-gray-700 hover:border-primary-blue hover:text-primary-blue dark:border-gray-600 dark:text-gray-200"
          >
            <PlayCircle className="h-3.5 w-3.5" /> Recording{iv.recordings.length > 1 ? ` ${i + 1}` : ""}
            {r.duration_seconds ? ` · ${length(r.duration_seconds)}` : ""}
          </button>
        ) : (
          <span key={r.id} className="rounded-md bg-gray-100 px-2 py-1 text-xs text-gray-500 dark:bg-gray-800 dark:text-gray-400">
            {NOTE[r.status] ?? r.status}
          </span>
        ),
      )}
      {playing && <PlayerDialog iv={iv} rec={playing} onClose={() => setPlaying(null)} />}
    </div>
  );
}

function PlayerDialog({ iv, rec, onClose }: { iv: Interview; rec: Rec; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    atsApi
      .recordingUrl(iv.id, rec.id)
      .then(setUrl)
      .catch((e) => setError(errorMessage(e, "Couldn't open the recording")));
  }, [iv.id, rec.id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Interview recording">
      <div className="w-full max-w-3xl rounded-xl bg-[#111] p-3 shadow-xl">
        <div className="mb-2 flex items-center justify-between text-sm text-gray-200">
          <span className="truncate">
            {iv.candidate.name ? `${iv.candidate.name} · ` : ""}
            {iv.round_name}
          </span>
          <button onClick={onClose} aria-label="Close" className="rounded p-1 text-gray-400 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>
        {error ? (
          <p className="p-6 text-center text-sm text-red-300">{error}</p>
        ) : !url ? (
          <p className="p-6 text-center text-sm text-gray-400">Loading…</p>
        ) : iv.mode === "audio" ? (
          <audio src={url} controls autoPlay className="w-full" />
        ) : (
          <video src={url} controls autoPlay className="max-h-[70vh] w-full rounded-lg bg-black" />
        )}
        <p className="mt-2 text-[11px] text-gray-500">
          Private to your company. Recorded by {rec.started_by}; deleted automatically 90 days after the interview.
        </p>
      </div>
    </div>
  );
}
