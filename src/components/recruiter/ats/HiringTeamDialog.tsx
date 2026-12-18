"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, Users, X } from "lucide-react";
import type { HiringTeam, InterviewKind, PlanRound, PlanRoundInput, QuestionKit, Scorecard, StageOwner } from "@/types/ats";
import type { TeamPerson } from "@/types/team";
import { atsApi } from "@/lib/atsApi";
import { teamApi } from "@/lib/teamApi";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";
import { useEscape } from "./useEscape";
import StageOwnersTab, { toOwnerDrafts, type OwnerDraft } from "./StageOwnersTab";

/** Interview lengths offered here and when scheduling. */
export const DURATIONS = [15, 30, 45, 60, 90, 120];

interface Props {
  jobId: number;
  jobTitle: string;
  canEdit: boolean;
  onClose: () => void;
}

type Tab = "team" | "stages" | "plan";
type Draft = PlanRoundInput & { key: string };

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
  // Kept in a ref: the toast functions change on every message, which must not reload the window.
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const { teamsEnabled, recruiter, can } = useRecruiterAuth();
  const ownerName = recruiter?.full_name || "Account owner";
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
  // People on the team who have since left: dropped on load, and named once here.
  const [departed, setDeparted] = useState<string[]>([]);
  // What was last loaded or saved, to tell unsaved changes apart.
  const [savedTeam, setSavedTeam] = useState("");
  const [savedPlan, setSavedPlan] = useState("");
  // Null: not loaded, or the backend doesn't have it yet (no tab then).
  const [stages, setStages] = useState<StageOwner[] | null>(null);
  const [owners, setOwners] = useState<Record<number, OwnerDraft>>({});
  const [savedOwners, setSavedOwners] = useState<Record<number, OwnerDraft>>({});

  const applyTeam = (t: HiringTeam) => {
    const active = (list: HiringTeam["recruiters"]) => list.filter((p) => p.active !== false).map((p) => p.key);
    const gone = [t.hiring_manager, ...t.recruiters, ...t.interviewers]
      .filter((p): p is NonNullable<typeof p> => !!p && p.active === false)
      .map((p) => p.name);
    setTeam(t);
    setDeparted([...new Set(gone)]);
    const next = {
      hm: t.hiring_manager?.active === false ? "" : (t.hiring_manager?.key ?? ""),
      r: active(t.recruiters),
      i: active(t.interviewers),
    };
    setHm(next.hm);
    setRecruiters(next.r);
    setInterviewers(next.i);
    setSavedTeam(JSON.stringify(next));
  };
  const applyPlan = (r: PlanRound[]) => {
    const drafts = r.map(toDraft);
    setRounds(drafts);
    setSavedPlan(JSON.stringify(drafts.map(({ key: _k, ...x }) => x)));
  };

  const applyOwners = (list: StageOwner[]) => {
    const drafts = toOwnerDrafts(list);
    setStages(list);
    setOwners(drafts);
    setSavedOwners(drafts);
  };

  useEffect(() => {
    const owner = { key: "owner", name: ownerName };
    (teamsEnabled ? teamApi.directory() : Promise.resolve([] as TeamPerson[]))
      .then((dir) => setPeople(dir.length ? dir.map((p) => ({ key: p.key, name: p.name })) : [owner]))
      .catch(() => setPeople([owner]));
    atsApi.hiringTeam(jobId).then(applyTeam).catch((e) => toastRef.current.error(errorMessage(e, "Couldn't load the hiring team")));
    atsApi.interviewPlan(jobId).then(applyPlan).catch(() => {});
    if (teamsEnabled) atsApi.stageOwners(jobId).then((r) => applyOwners(r.stages)).catch(() => {});
    atsApi.questionKits().then((r) => setKits(r.kits)).catch(() => {});
    atsApi.scorecards().then(setCards).catch(() => {});
  }, [jobId, teamsEnabled, ownerName]);

  const teamDirty = !!team && JSON.stringify({ hm, r: recruiters, i: interviewers }) !== savedTeam;
  const planDirty = useMemo(() => JSON.stringify(rounds.map(({ key: _k, ...x }) => x)) !== savedPlan, [rounds, savedPlan]);
  const ownerEdits = Object.entries(owners)
    .filter(([id, d]) => JSON.stringify(d) !== JSON.stringify(savedOwners[Number(id)]))
    .map(([id, d]) => ({ stage_id: Number(id), mode: d.mode, people: d.mode === "people" ? d.people : [] }));
  const ownersIncomplete = ownerEdits.some((d) => d.mode === "people" && !d.people.length);
  const dirty = canEdit && (teamDirty || planDirty || shareExisting || ownerEdits.length > 0);

  const close = () => {
    if (dirty && !window.confirm("Close without saving your changes?")) return;
    onClose();
  };
  useEscape(close);

  const members = people.filter((p) => p.key !== "owner");
  const nameOf = (key: string) => people.find((p) => p.key === key)?.name ?? "Former member";
  // The job's interviewers first, then everyone else.
  const interviewerChoices = [...people].sort((a, b) => Number(interviewers.includes(b.key)) - Number(interviewers.includes(a.key)));

  /** Saves whatever changed, on both tabs. Edits stay in the window if it fails. */
  const save = async () => {
    setSaving(true);
    const done: string[] = [];
    try {
      if (teamDirty || shareExisting) {
        const share = shareExisting && recruiters.length > 0;
        const t = await atsApi.saveHiringTeam(jobId, { hiring_manager: hm || null, recruiters, interviewers, share_existing: share || undefined });
        applyTeam(t);
        setShareExisting(false);
        if (t.shared && t.shared.shared > 0) {
          const who = Object.entries(t.shared.by).map(([name, n]) => `${name} ${n}`).join(", ");
          done.push(`team saved; shared ${t.shared.shared} applicant${t.shared.shared === 1 ? "" : "s"} (${who})`);
        } else {
          done.push("team saved");
        }
      }
      if (ownerEdits.length) {
        applyOwners((await atsApi.saveStageOwners(jobId, ownerEdits)).stages);
        done.push("stage owners saved");
      } else if (teamDirty && stages) {
        // A new hiring manager changes who is next at their stages.
        atsApi.stageOwners(jobId).then((r) => applyOwners(r.stages)).catch(() => {});
      }
      if (planDirty) {
        const saved = await atsApi.saveInterviewPlan(
          jobId,
          rounds.map(({ key: _k, ...r }) => ({ ...r, name: r.name.trim(), instructions: r.instructions?.trim() || null })),
        );
        applyPlan(saved);
        done.push("interview plan saved");
      }
      if (done.length) toast.success(done.join("; ").replace(/^./, (c) => c.toUpperCase()) + ".");
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save"));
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
              Who decides, who owns candidates at each stage, who interviews, and the rounds every candidate goes through.
            </p>
          </div>
          <button onClick={close} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex gap-1 border-b border-gray-100 px-5 dark:border-gray-700" role="tablist">
          {(["team", ...(stages ? ["stages"] : []), "plan"] as Tab[]).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === t ? "border-primary-blue text-primary-blue" : "border-transparent text-gray-500"}`}
            >
              {t === "team" ? "Team" : t === "stages" ? "Stage owners" : `Interview plan${rounds.length ? ` (${rounds.length})` : ""}`}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm">
          {tab === "team" ? (
            !team ? (
              <p className="text-gray-500">Loading…</p>
            ) : (
              <>
                {departed.length > 0 && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-900/30 dark:text-amber-100">
                    {departed.join(", ")} {departed.length === 1 ? "has" : "have"} left your team and will be taken off when you save.
                  </p>
                )}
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
                      <button key={p.key} disabled={!canEdit} aria-pressed={recruiters.includes(p.key)} className={chip(recruiters.includes(p.key), !canEdit)} onClick={() => toggle(recruiters, setRecruiters, p.key)}>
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
                      <button key={p.key} disabled={!canEdit} aria-pressed={interviewers.includes(p.key)} className={chip(interviewers.includes(p.key), !canEdit)} onClick={() => toggle(interviewers, setInterviewers, p.key)}>
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-gray-500">
                  Someone who can&apos;t see this job yet is given access when you save, if you manage the team. The
                  hiring manager always gets access. Saving tells people newly on the team.
                </p>
              </>
            )
          ) : tab === "stages" && stages ? (
            <StageOwnersTab
              stages={stages}
              drafts={owners}
              saved={savedOwners}
              members={members}
              hiringManager={hm ? nameOf(hm) : null}
              canEdit={canEdit}
              chip={chip}
              onChange={(id, d) => setOwners((o) => ({ ...o, [id]: d }))}
            />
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
                      <button key={p.key} disabled={!canEdit} aria-pressed={r.interviewers.includes(p.key)} className={chip(r.interviewers.includes(p.key), !canEdit)}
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
          <button className={BTN_SECONDARY} onClick={close}>
            Close
          </button>
          {canEdit && (
            <button
              className={BTN_PRIMARY}
              disabled={saving || !dirty || ownersIncomplete || rounds.some((r) => !r.name.trim())}
              onClick={save}
            >
              {saving ? "Saving…" : "Save"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
