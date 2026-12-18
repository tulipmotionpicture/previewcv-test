"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, Users, X } from "lucide-react";
import type { HiringTeam, InterviewKind, PlanRound, PlanRoundInput, QuestionKit, Scorecard } from "@/types/ats";
import type { TeamPerson } from "@/types/team";
import { atsApi } from "@/lib/atsApi";
import { teamApi } from "@/lib/teamApi";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";

interface Props {
  jobId: number;
  jobTitle: string;
  canEdit: boolean;
  onClose: () => void;
}

type Tab = "team" | "plan";
type Draft = PlanRoundInput & { key: string };

const DURATIONS = [15, 30, 45, 60, 90, 120];

const toDraft = (r: PlanRound, i: number): Draft => ({
  key: `r${r.id ?? i}`,
  id: r.id,
  name: r.name,
  kind: r.kind,
  mode: r.mode,
  duration_minutes: r.duration_minutes,
  interviewers: r.interviewers.map((p) => p.key),
  question_kit_id: r.question_kit?.id ?? null,
  scorecard_template_id: r.scorecard?.id ?? null,
  instructions: r.instructions,
});

/** A job's hiring team (hiring manager, recruiters, interviewers) and its interview plan. */
export default function HiringTeamDialog({ jobId, jobTitle, canEdit, onClose }: Props) {
  const toast = useToast();
  const { teamsEnabled, recruiter, can } = useRecruiterAuth();
  const [tab, setTab] = useState<Tab>("team");
  const [people, setPeople] = useState<{ key: string; name: string }[]>([]);
  const [team, setTeam] = useState<HiringTeam | null>(null);
  const [hm, setHm] = useState<string>("");
  const [recruiters, setRecruiters] = useState<string[]>([]);
  const [interviewers, setInterviewers] = useState<string[]>([]);
  const [shareExisting, setShareExisting] = useState(false);
  const [rounds, setRounds] = useState<Draft[]>([]);
  const [kits, setKits] = useState<QuestionKit[]>([]);
  const [cards, setCards] = useState<Scorecard[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const owner = { key: "owner", name: recruiter?.full_name || "Account owner" };
    (teamsEnabled ? teamApi.directory() : Promise.resolve([] as TeamPerson[]))
      .then((dir) => setPeople(dir.length ? dir.map((p) => ({ key: p.key, name: p.name })) : [owner]))
      .catch(() => setPeople([owner]));
    atsApi
      .hiringTeam(jobId)
      .then((t) => {
        setTeam(t);
        setHm(t.hiring_manager?.key ?? "");
        setRecruiters(t.recruiters.map((p) => p.key));
        setInterviewers(t.interviewers.map((p) => p.key));
      })
      .catch((e) => toast.error(errorMessage(e, "Couldn't load the hiring team")));
    atsApi.interviewPlan(jobId).then((r) => setRounds(r.map(toDraft))).catch(() => {});
    atsApi.questionKits().then((r) => setKits(r.kits)).catch(() => {});
    atsApi.scorecards().then(setCards).catch(() => {});
  }, [jobId, teamsEnabled, recruiter, toast]);

  const members = people.filter((p) => p.key !== "owner");
  const nameOf = (key: string) => people.find((p) => p.key === key)?.name ?? "Former member";
  // The job's interviewers first, then everyone else.
  const interviewerChoices = [...people].sort((a, b) => Number(interviewers.includes(b.key)) - Number(interviewers.includes(a.key)));

  const saveTeam = async () => {
    setSaving(true);
    try {
      const share = shareExisting && recruiters.length > 0;
      const t = await atsApi.saveHiringTeam(jobId, { hiring_manager: hm || null, recruiters, interviewers, share_existing: share || undefined });
      setTeam(t);
      setShareExisting(false);
      if (t.shared && t.shared.shared > 0) {
        const who = Object.entries(t.shared.by).map(([name, n]) => `${name} ${n}`).join(", ");
        toast.success(`Hiring team saved. Shared ${t.shared.shared} applicant${t.shared.shared === 1 ? "" : "s"}: ${who}.`);
      } else {
        toast.success("Hiring team saved");
      }
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the hiring team"));
    } finally {
      setSaving(false);
    }
  };

  const savePlan = async () => {
    setSaving(true);
    try {
      const saved = await atsApi.saveInterviewPlan(
        jobId,
        rounds.map(({ key: _k, ...r }) => ({ ...r, name: r.name.trim(), instructions: r.instructions?.trim() || null })),
      );
      setRounds(saved.map(toDraft));
      toast.success("Interview plan saved");
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the interview plan"));
    } finally {
      setSaving(false);
    }
  };

  const setRound = (i: number, patch: Partial<Draft>) => setRounds((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, dir: -1 | 1) =>
    setRounds((rs) => {
      const j = i + dir;
      if (j < 0 || j >= rs.length) return rs;
      const next = [...rs];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const chip = (active: boolean, disabled: boolean) =>
    `rounded-full border px-2.5 py-1 text-xs ${active ? "border-primary-blue bg-blue-50 text-primary-blue dark:bg-blue-900/20" : "border-gray-200 text-gray-600 dark:border-gray-600 dark:text-gray-300"} ${disabled ? "cursor-default" : ""}`;
  const toggle = (list: string[], set: (v: string[]) => void, key: string) =>
    set(list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="team-title">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727]">
        <div className="flex items-start justify-between border-b border-gray-100 p-5 dark:border-gray-700">
          <div>
            <h2 id="team-title" className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
              <Users className="h-5 w-5 text-primary-blue" /> Hiring team for {jobTitle}
            </h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
              Who decides, who owns new applicants, who interviews, and the rounds every candidate goes through.
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex gap-1 border-b border-gray-100 px-5 dark:border-gray-700" role="tablist">
          {(["team", "plan"] as Tab[]).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === t ? "border-primary-blue text-primary-blue" : "border-transparent text-gray-500"}`}
            >
              {t === "team" ? "Team" : `Interview plan${rounds.length ? ` (${rounds.length})` : ""}`}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm">
          {tab === "team" ? (
            !team ? (
              <p className="text-gray-500">Loading…</p>
            ) : (
              <>
                <label className="block">
                  <span className="font-medium text-gray-800 dark:text-gray-100">Hiring manager</span>
                  <span className="block text-xs text-gray-500">Decides on candidates and is told when scorecards are in or a decision is overdue.</span>
                  <select aria-label="Hiring manager" className={`${INPUT} mt-1 w-full`} value={hm} disabled={!canEdit} onChange={(e) => setHm(e.target.value)}>
                    <option value="">None: the account owner decides</option>
                    {members.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div>
                  <span className="font-medium text-gray-800 dark:text-gray-100">Recruiters</span>
                  <span className="block text-xs text-gray-500">New applicants are shared among them (the least busy first); each becomes the candidate&apos;s owner.</span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {members.length === 0 && <span className="text-xs text-gray-500">Invite team members to share applicants.</span>}
                    {members.map((p) => (
                      <button key={p.key} disabled={!canEdit} className={chip(recruiters.includes(p.key), !canEdit)} onClick={() => toggle(recruiters, setRecruiters, p.key)}>
                        {p.name}
                      </button>
                    ))}
                  </div>
                  {canEdit && can("applicants.screen") && (team.unowned_applicants ?? 0) > 0 && (
                    <label className={`mt-3 flex items-start gap-2 text-sm ${recruiters.length ? "text-gray-700 dark:text-gray-200" : "text-gray-400"}`}>
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={shareExisting && recruiters.length > 0}
                        disabled={!recruiters.length}
                        onChange={(e) => setShareExisting(e.target.checked)}
                      />
                      <span>
                        Also share the {team.unowned_applicants} current applicant{team.unowned_applicants === 1 ? "" : "s"} without an owner
                        <span className="block text-xs text-gray-500">
                          {recruiters.length
                            ? "Spread over these recruiters, the least busy first. Each is told how many they got."
                            : "Choose recruiters first."}
                        </span>
                      </span>
                    </label>
                  )}
                </div>
                <div>
                  <span className="font-medium text-gray-800 dark:text-gray-100">Interviewers</span>
                  <span className="block text-xs text-gray-500">Offered first when scheduling this job&apos;s interviews.</span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {people.map((p) => (
                      <button key={p.key} disabled={!canEdit} className={chip(interviewers.includes(p.key), !canEdit)} onClick={() => toggle(interviewers, setInterviewers, p.key)}>
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-gray-500">
                  Someone who can&apos;t see this job yet is given access when you save, if you manage the team.
                </p>
              </>
            )
          ) : (
            <>
              {rounds.length === 0 && (
                <p className="text-gray-500">No rounds yet. Add the interviews every candidate for this job goes through, in order.</p>
              )}
              {rounds.map((r, i) => (
                <div key={r.key} className="space-y-2 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-gray-500">{i + 1}.</span>
                    <input aria-label="Round name" className={`${INPUT} min-w-[160px] flex-1`} maxLength={80} value={r.name} disabled={!canEdit}
                      placeholder="For example Technical" onChange={(e) => setRound(i, { name: e.target.value })} />
                    <select aria-label="Kind" className={INPUT} value={r.kind} disabled={!canEdit} onChange={(e) => setRound(i, { kind: e.target.value as InterviewKind })}>
                      <option value="one_to_one">One-to-one</option>
                      <option value="panel">Panel</option>
                    </select>
                    <select aria-label="Video or audio" className={INPUT} value={r.mode} disabled={!canEdit} onChange={(e) => setRound(i, { mode: e.target.value as "video" | "audio" })}>
                      <option value="video">Video</option>
                      <option value="audio">Audio</option>
                    </select>
                    <select aria-label="Length" className={INPUT} value={r.duration_minutes} disabled={!canEdit} onChange={(e) => setRound(i, { duration_minutes: Number(e.target.value) })}>
                      {DURATIONS.map((d) => (
                        <option key={d} value={d}>
                          {d} min
                        </option>
                      ))}
                    </select>
                    {canEdit && (
                      <span className="flex">
                        <button aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30 dark:hover:bg-gray-700">
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button aria-label="Move down" onClick={() => move(i, 1)} disabled={i === rounds.length - 1} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30 dark:hover:bg-gray-700">
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button aria-label="Remove round" onClick={() => setRounds((rs) => rs.filter((_, j) => j !== i))} className="rounded p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-gray-500">Interviewers:</span>
                    {interviewerChoices.map((p) => (
                      <button key={p.key} disabled={!canEdit} className={chip(r.interviewers.includes(p.key), !canEdit)}
                        onClick={() => setRound(i, { interviewers: r.interviewers.includes(p.key) ? r.interviewers.filter((k) => k !== p.key) : [...r.interviewers, p.key] })}>
                        {p.name}
                      </button>
                    ))}
                    {r.interviewers.filter((k) => !people.some((p) => p.key === k)).map((k) => (
                      <span key={k} className={chip(true, true)}>{nameOf(k)}</span>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <select aria-label="Question kit" className={`${INPUT} flex-1`} value={r.question_kit_id ?? ""} disabled={!canEdit}
                      onChange={(e) => setRound(i, { question_kit_id: e.target.value ? Number(e.target.value) : null })}>
                      <option value="">No question kit</option>
                      {kits.map((k) => (
                        <option key={k.id} value={k.id}>
                          Kit: {k.name}
                        </option>
                      ))}
                    </select>
                    <select aria-label="Scorecard" className={`${INPUT} flex-1`} value={r.scorecard_template_id ?? ""} disabled={!canEdit}
                      onChange={(e) => setRound(i, { scorecard_template_id: e.target.value ? Number(e.target.value) : null })}>
                      <option value="">Standard scorecard</option>
                      {cards.map((c) => (
                        <option key={c.id} value={c.id}>
                          Scorecard: {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea aria-label="Instructions for the candidate" className={`${INPUT} w-full`} rows={2} maxLength={2000} disabled={!canEdit}
                    placeholder="Instructions for the candidate (optional)" value={r.instructions ?? ""} onChange={(e) => setRound(i, { instructions: e.target.value })} />
                </div>
              ))}
              {canEdit && rounds.length < 10 && (
                <button
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-blue"
                  onClick={() =>
                    setRounds((rs) => [...rs, { key: `new-${Date.now()}`, name: "", kind: "one_to_one", mode: "video", duration_minutes: 45, interviewers: [], question_kit_id: null, scorecard_template_id: null, instructions: null }])
                  }
                >
                  <Plus className="h-4 w-4" /> Add round
                </button>
              )}
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-gray-100 p-4 dark:border-gray-700">
          <button className={BTN_SECONDARY} onClick={onClose}>
            Close
          </button>
          {canEdit && (
            <button
              className={BTN_PRIMARY}
              disabled={saving || (tab === "plan" && rounds.some((r) => !r.name.trim()))}
              onClick={tab === "team" ? saveTeam : savePlan}
            >
              {saving ? "Saving…" : tab === "team" ? "Save team" : "Save plan"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
