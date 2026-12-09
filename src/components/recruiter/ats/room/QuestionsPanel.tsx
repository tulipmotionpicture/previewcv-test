"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, Circle, Plus, Trash2 } from "lucide-react";
import type { Interview, InterviewQuestion, InterviewQuestions } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { errorMessage } from "../atsUi";

const CRITERIA: Record<string, string> = {
  skills: "Skills",
  experience: "Experience",
  problem_solving: "Problem solving",
  communication: "Communication",
};

interface Props {
  iv: Interview;
  /** Interviewers tick questions off; observers and others only read. */
  editable: boolean;
  /** Light panel (after the call) instead of the dark in-room one. */
  light?: boolean;
}

/** The interview's prepared questions: tick each off as it's asked, note and rate the answer.
 *  Refreshes every few seconds so a panel sees each other's progress. */
export default function QuestionsPanel({ iv, editable, light = false }: Props) {
  const [data, setData] = useState<InterviewQuestions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [onlyMine, setOnlyMine] = useState(false);
  const [adding, setAdding] = useState("");
  const editing = useRef<number | null>(null); // the note being typed is never overwritten by a refresh

  const load = useCallback(async () => {
    try {
      const d = await atsApi.questions(iv.id);
      setData(d);
      setNotes((cur) => {
        const next = { ...cur };
        d.questions.forEach((q) => {
          if (editing.current !== q.id) next[q.id] = q.note ?? "";
        });
        return next;
      });
      setError(null);
    } catch (e) {
      setError(errorMessage(e, "Couldn't load the questions"));
    }
  }, [iv.id]);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  const patch = async (q: InterviewQuestion, change: Parameters<typeof atsApi.updateQuestion>[2]) => {
    try {
      const updated = await atsApi.updateQuestion(iv.id, q.id, change);
      setData((d) => d && {
        ...d,
        questions: d.questions.map((x) => (x.id === q.id ? updated : x)),
        progress: {
          total: d.progress.total,
          asked: d.questions.reduce((n, x) => n + ((x.id === q.id ? updated : x).asked ? 1 : 0), 0),
        },
      });
    } catch (e) {
      setError(errorMessage(e, "Couldn't save that"));
    }
  };

  const add = async () => {
    const text = adding.trim();
    if (text.length < 3) return;
    try {
      setData(await atsApi.addQuestion(iv.id, { question: text }));
      setAdding("");
    } catch (e) {
      setError(errorMessage(e, "Couldn't add the question"));
    }
  };

  const interviewers = iv.interviewers.filter((p) => p.role === "interviewer");
  const isPanel = interviewers.length > 1;
  const nameOf = (key: string | null) => interviewers.find((p) => p.key === key)?.name;

  const t = light
    ? { text: "text-gray-900", sub: "text-gray-500", card: "border-gray-200 bg-white", input: "border-gray-300 bg-white text-gray-900", chip: "bg-gray-100 text-gray-600" }
    : { text: "text-white", sub: "text-gray-400", card: "border-white/10 bg-white/5", input: "border-white/15 bg-black/30 text-white", chip: "bg-white/10 text-gray-300" };

  if (!data) return <p className={`p-3 text-xs ${t.sub}`}>{error ?? "Loading questions…"}</p>;

  const list = onlyMine && iv.my_key ? data.questions.filter((q) => !q.assigned_to || q.assigned_to === iv.my_key) : data.questions;
  const pct = data.progress.total ? Math.round((data.progress.asked / data.progress.total) * 100) : 0;

  return (
    <div className={`space-y-3 text-sm ${t.text}`}>
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-xs font-semibold">{data.kit?.name ?? "Questions"}</p>
          <p className={`shrink-0 text-xs ${t.sub}`}>
            {data.progress.asked} of {data.progress.total} asked
          </p>
        </div>
        <div className={`mt-1 h-1.5 overflow-hidden rounded-full ${light ? "bg-gray-200" : "bg-white/10"}`}>
          <div className="h-full rounded-full bg-green-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
        {isPanel && iv.my_key && (
          <label className={`mt-2 inline-flex items-center gap-1.5 text-xs ${t.sub}`}>
            <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Only my questions
          </label>
        )}
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}
      {data.questions.length === 0 && (
        <p className={`text-xs ${t.sub}`}>No prepared questions for this interview. Add them as you go, so the team sees what was covered.</p>
      )}

      <ol className="space-y-2">
        {list.map((q, i) => {
          const isOpen = open.has(q.id);
          return (
            <li key={q.id} className={`rounded-lg border p-2.5 ${t.card} ${q.asked ? "opacity-80" : ""}`}>
              <div className="flex items-start gap-2">
                <button
                  disabled={!editable}
                  aria-label={q.asked ? "Mark as not asked" : "Mark as asked"}
                  aria-pressed={q.asked}
                  onClick={() => patch(q, { asked: !q.asked })}
                  className="mt-0.5 shrink-0 disabled:cursor-default"
                >
                  {q.asked ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : <Circle className={`h-4 w-4 ${t.sub}`} />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`leading-snug ${q.asked ? "line-through decoration-1 opacity-70" : ""}`}>
                    <span className={`mr-1 text-xs ${t.sub}`}>{i + 1}.</span>
                    {q.question}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                    {q.criterion && <span className={`rounded px-1.5 py-0.5 ${t.chip}`}>{CRITERIA[q.criterion] ?? q.criterion}</span>}
                    {q.minutes && <span className={`rounded px-1.5 py-0.5 ${t.chip}`}>{q.minutes} min</span>}
                    {q.added_during_interview && <span className={`rounded px-1.5 py-0.5 ${t.chip}`}>Added</span>}
                    {isPanel &&
                      (editable ? (
                        <select
                          aria-label="Who asks this"
                          value={q.assigned_to ?? ""}
                          onChange={(e) => patch(q, { assigned_to: e.target.value })}
                          className={`rounded border px-1 py-0.5 text-[11px] ${t.input}`}
                        >
                          <option value="">Anyone asks</option>
                          {interviewers.map((p) => (
                            <option key={p.key} value={p.key}>
                              {p.name} asks
                            </option>
                          ))}
                        </select>
                      ) : (
                        q.assigned_to && <span className={`rounded px-1.5 py-0.5 ${t.chip}`}>{nameOf(q.assigned_to)} asks</span>
                      ))}
                    {q.asked && q.asked_by && <span className={t.sub}>asked by {q.asked_by}</span>}
                    <button
                      onClick={() =>
                        setOpen((s) => {
                          const n = new Set(s);
                          if (n.has(q.id)) n.delete(q.id);
                          else n.add(q.id);
                          return n;
                        })
                      }
                      className={`inline-flex items-center ${t.sub} hover:underline`}
                    >
                      {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                      {q.guidance ? "Guidance & notes" : "Notes"}
                    </button>
                  </div>
                  {isOpen && (
                    <div className="mt-2 space-y-2">
                      {q.guidance && (
                        <p className={`rounded-md p-2 text-xs ${light ? "bg-blue-50 text-blue-900" : "bg-blue-500/15 text-blue-100"}`}>
                          <span className="font-semibold">A good answer: </span>
                          {q.guidance}
                        </p>
                      )}
                      <div className="flex items-center gap-1" role="group" aria-label="Rating">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            disabled={!editable}
                            aria-pressed={q.rating === n}
                            onClick={() => patch(q, { rating: q.rating === n ? 0 : n })}
                            className={`h-6 w-6 rounded text-xs ${
                              q.rating === n ? "bg-primary-blue text-white" : `border ${light ? "border-gray-300" : "border-white/20"}`
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                      <textarea
                        disabled={!editable}
                        aria-label="Note on the answer"
                        placeholder="What they said"
                        maxLength={4000}
                        value={notes[q.id] ?? ""}
                        onFocus={() => (editing.current = q.id)}
                        onChange={(e) => setNotes((n) => ({ ...n, [q.id]: e.target.value }))}
                        onBlur={() => {
                          editing.current = null;
                          if ((notes[q.id] ?? "") !== (q.note ?? "")) patch(q, { note: notes[q.id] ?? "" });
                        }}
                        className={`min-h-[56px] w-full rounded-md border px-2 py-1.5 text-xs ${t.input}`}
                      />
                      {editable && !q.asked && (
                        <button
                          onClick={async () => {
                            if (!window.confirm("Remove this question from the interview?")) return;
                            try {
                              await atsApi.deleteQuestion(iv.id, q.id);
                              load();
                            } catch (e) {
                              setError(errorMessage(e, "Couldn't remove it"));
                            }
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-red-400 hover:underline"
                        >
                          <Trash2 className="h-3 w-3" /> Remove
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {editable && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
          className="flex gap-1.5"
        >
          <input
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
            maxLength={1000}
            placeholder="Add a question"
            aria-label="Add a question"
            className={`min-w-0 flex-1 rounded-md border px-2 py-1.5 text-xs ${t.input}`}
          />
          <button type="submit" disabled={adding.trim().length < 3} aria-label="Add question" className="rounded-md bg-primary-blue px-2 text-white disabled:opacity-40">
            <Plus className="h-4 w-4" />
          </button>
        </form>
      )}
    </div>
  );
}
