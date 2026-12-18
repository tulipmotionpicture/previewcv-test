"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { teamApi } from "@/lib/teamApi";
import type { TeamMember, TeamPerson } from "@/types/team";

interface Props {
  member: TeamMember;
  people: TeamPerson[];
  onClose: () => void;
  /** After the hand-over (if any) and the removal. */
  onDone: (message: string) => void;
  onError: (message: string) => void;
}

type Work = Awaited<ReturnType<typeof teamApi.work>>;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Removing someone: show what they're responsible for and hand it to one person first. */
export default function HandOverDialog({ member, people, onClose, onDone, onError }: Props) {
  const [work, setWork] = useState<Work | null>(null);
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const others = people.filter((p) => p.key !== `m:${member.id}`);

  useEffect(() => {
    teamApi.work(member.id).then(setWork).catch(() => setWork({ candidates: 0, upcoming_interviews: 0, hiring_manager_of: [], job_teams: 0, open_scorecards: 0, total: 0 }));
  }, [member.id]);

  const run = async (handOver: boolean) => {
    setBusy(true);
    try {
      let note = "";
      if (handOver && to) {
        const r = await teamApi.handOver(member.id, to);
        note = ` Their work went to ${r.to.name}.`;
      }
      await teamApi.remove(member.id);
      onDone(`${member.full_name} removed.${note}`);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Couldn't remove them");
      setBusy(false);
    }
  };

  const items = work
    ? [
        work.candidates ? plural(work.candidates, "candidate they own", "candidates they own") : null,
        work.upcoming_interviews ? plural(work.upcoming_interviews, "upcoming interview", "upcoming interviews") : null,
        work.hiring_manager_of.length ? `Hiring manager of ${work.hiring_manager_of.join(", ")}` : null,
        work.job_teams ? plural(work.job_teams, "job's hiring team", "jobs' hiring teams") : null,
      ].filter(Boolean)
    : [];

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="handover-title">
      <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-[#282727]">
        <div className="flex items-start justify-between gap-3">
          <h2 id="handover-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">Remove {member.full_name}?</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          They lose access to your company straight away. Their notes and activity stay, with their name.
        </p>
        {!work ? (
          <p className="mt-4 text-sm text-gray-500">Checking their work…</p>
        ) : work.total === 0 ? (
          <p className="mt-4 text-sm text-gray-700 dark:text-gray-200">They have no open hiring work to hand over.</p>
        ) : (
          <div className="mt-4 space-y-3 text-sm">
            <div className="rounded-lg bg-amber-50 p-3 text-amber-900 dark:bg-amber-900/30 dark:text-amber-100">
              <p className="font-medium">They&apos;re still responsible for:</p>
              <ul className="mt-1 list-disc pl-5">
                {items.map((t) => (
                  <li key={t as string}>{t}</li>
                ))}
              </ul>
              {work.open_scorecards > 0 && (
                <p className="mt-1 text-xs">
                  {plural(work.open_scorecards, "scorecard", "scorecards")} only they can write will stay open: ask them to submit before they go.
                </p>
              )}
            </div>
            <label className="block font-medium text-gray-700 dark:text-gray-200">
              Hand it all to
              <select aria-label="Hand the work to" className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-600 dark:bg-[#1f1f1f]" value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="">Choose a person…</option>
                {others.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.name}
                    {p.key === "owner" ? " (account owner)" : p.role_name ? ` (${p.role_name})` : ""}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs text-gray-500">They&apos;re told, get access to the jobs involved, and are asked to accept the interviews.</p>
          </div>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {work && work.total > 0 && (
            <button disabled={busy} onClick={() => run(false)} className="rounded-lg px-3 py-2 text-sm text-red-600 hover:underline disabled:opacity-50">
              Remove without handing over
            </button>
          )}
          <button
            disabled={busy || !work || (work.total > 0 && !to)}
            onClick={() => run(work !== null && work.total > 0)}
            className="rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {busy ? "Working…" : work && work.total > 0 ? "Hand over and remove" : "Remove"}
          </button>
        </div>
      </div>
    </div>
  );
}
