"use client";

import { useEffect, useState } from "react";
import type { FeedbackView, Recommendation } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import { errorMessage } from "../atsUi";

export const RECS: { key: Recommendation; label: string; cls: string }[] = [
  { key: "strong_yes", label: "Strong yes", cls: "border-green-600 bg-green-600 text-white" },
  { key: "yes", label: "Yes", cls: "border-green-500 bg-green-50 text-green-800" },
  { key: "no", label: "No", cls: "border-red-400 bg-red-50 text-red-700" },
  { key: "strong_no", label: "Strong no", cls: "border-red-600 bg-red-600 text-white" },
];

/** One interviewer's scorecard. Others' scores show only after you submit yours. */
export default function ScorecardPanel({ interviewId, compact = false }: { interviewId: number; compact?: boolean }) {
  const [view, setView] = useState<FeedbackView | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [rec, setRec] = useState<Recommendation | null>(null);
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** `keepDraft`: refresh the team's scorecards without touching what you're filling in. */
  const load = async (keepDraft = false) => {
    try {
      const v = await atsApi.feedback(interviewId);
      setView(v);
      if (v.mine && !keepDraft) {
        setScores(v.mine.scores);
        setRec(v.mine.recommendation);
        setNotes(v.mine.notes || "");
      }
    } catch (e) {
      setMsg(errorMessage(e, "Couldn't load the scorecard"));
    }
  };
  useEffect(() => {
    load();
  }, [interviewId]); // load reads only interviewId

  // A teammate submitted or updated theirs.
  useLiveUpdates((e) => e.t === "interview" && e.iv === interviewId, () => load(true));

  const save = async (submit: boolean) => {
    setBusy(true);
    setMsg(null);
    try {
      await atsApi.saveFeedback(interviewId, { scores, recommendation: rec, notes, submit });
      setMsg(submit ? "Scorecard submitted" : "Draft saved");
      await load();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!view) return <p className="text-sm text-gray-500">{msg || "Loading scorecard…"}</p>;
  const submitted = !!view.mine?.submitted_at;

  return (
    <div className={`space-y-3 ${compact ? "text-xs" : "text-sm"}`}>
      {view.can_submit ? (
        <>
          {view.criteria.map((c) => (
            <div key={c.key}>
              <p className="mb-1 font-medium text-gray-800">{c.label}</p>
              <div className="flex gap-1" role="radiogroup" aria-label={c.label}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    role="radio"
                    aria-checked={scores[c.key] === n}
                    onClick={() => setScores((s) => ({ ...s, [c.key]: n }))}
                    className={`h-8 flex-1 rounded-md border font-semibold ${
                      scores[c.key] === n ? "border-blue-600 bg-blue-600 text-white" : "border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div>
            <p className="mb-1 font-medium text-gray-800">Recommendation</p>
            <div className="grid grid-cols-2 gap-1">
              {RECS.map((r) => (
                <button key={r.key} onClick={() => setRec(r.key)} aria-pressed={rec === r.key}
                  className={`rounded-md border py-1.5 font-medium ${rec === r.key ? r.cls : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          <label className="block font-medium text-gray-800">
            Notes
            <textarea
              rows={compact ? 4 : 5}
              maxLength={5000}
              className="mt-1 w-full rounded-md border border-gray-200 p-2 font-normal text-gray-900"
              placeholder="Evidence for your scores: what they said or did"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          <div className="flex gap-2">
            <button disabled={busy} onClick={() => save(false)} className="flex-1 rounded-md border border-gray-300 py-1.5 font-medium text-gray-700 hover:bg-gray-50">
              Save draft
            </button>
            <button disabled={busy || !rec} onClick={() => save(true)} className="flex-1 rounded-md bg-blue-600 py-1.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-40">
              {submitted ? "Update" : "Submit"}
            </button>
          </div>
        </>
      ) : (
        <p className="text-gray-600">You&apos;re observing this interview, so there&apos;s no scorecard for you.</p>
      )}
      {msg && <p className="text-gray-600">{msg}</p>}

      <div className="border-t border-gray-100 pt-2">
        <p className="font-medium text-gray-800">
          Team feedback · {view.submitted_count} of {view.interviewer_count} submitted
        </p>
        {view.hidden_count > 0 && <p className="text-gray-500">Submit yours to see the others ({view.hidden_count}).</p>}
        {view.others.map((o) => (
          <div key={o.author_key} className="mt-2 rounded-md bg-gray-50 p-2">
            <p className="font-medium text-gray-800">
              {o.author_name}: {RECS.find((r) => r.key === o.recommendation)?.label}
            </p>
            <p className="text-gray-600">
              {o.criteria.map((c) => `${c.label} ${o.scores[c.key] ?? "–"}`).join(" · ")}
            </p>
            {o.notes && <p className="mt-1 whitespace-pre-line text-gray-700">{o.notes}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
