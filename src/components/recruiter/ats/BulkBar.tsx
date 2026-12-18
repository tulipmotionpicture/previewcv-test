"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { AtsStage, AtsTag, AtsTemplate, BulkAction } from "@/types/ats";
import type { TeamPerson } from "@/types/team";
import { atsApi } from "@/lib/atsApi";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, INPUT, errorMessage } from "./atsUi";
import { CANDIDATE_NOTIFIED_STATUSES } from "@/lib/applicationStatus";
import { hasStageEmail, tellsByDefault } from "./stageRules";
import { useStageOwner } from "./useStageOwners";
import { useRejectionReasons } from "./rejectionReasons";
import { downloadCvs } from "./cvDownload";

interface Props {
  jobId: number;
  count: number;
  ids: number[];
  stages: AtsStage[];
  tags: AtsTag[];
  templates: AtsTemplate[];
  members: TeamPerson[];
  onDone: () => void;
  onClear: () => void;
}

/** Actions on every selected candidate. Each is checked on its own by the server. */
export default function BulkBar({ jobId, count, ids, stages, tags, templates, members, onDone, onClear }: Props) {
  const { can, teamsEnabled } = useRecruiterAuth();
  const toast = useToast();
  const [action, setAction] = useState<BulkAction | "download">("move");
  const [stageId, setStageId] = useState<number | "">("");
  const [tag, setTag] = useState("");
  const [memberId, setMemberId] = useState("");
  const [templateId, setTemplateId] = useState<number | "">("");
  const [busy, setBusy] = useState(false);
  const reasons = useRejectionReasons();
  const [rejection, setRejection] = useState("");
  const movingToRejected = action === "move" && stages.find((s) => s.id === stageId)?.maps_to_status === "rejected";
  const target = action === "move" ? stages.find((s) => s.id === stageId) : undefined;
  const targetEmails = !!target && hasStageEmail(target);
  // Candidates already showing that status aren't told again; the server checks each one.
  const canTell = !!target && (targetEmails || CANDIDATE_NOTIFIED_STATUSES.has(target.maps_to_status));
  const [tell, setTell] = useState(true);
  // Who owns them from there: the stage's own setting unless someone is picked.
  const { setting, people, canPick } = useStageOwner(jobId, target);
  const [owner, setOwner] = useState("");
  const setByStage = !!setting && setting.mode !== "keep" && !!setting.next;

  const actions: { key: BulkAction | "download"; label: string; show: boolean }[] = [
    { key: "move", label: "Move to stage", show: true },
    { key: "add_tags", label: "Add tag", show: can("applicants.screen") },
    { key: "assign", label: "Assign owner", show: teamsEnabled && can("applicants.screen") },
    { key: "message", label: "Send template", show: can("applicants.message") && templates.length > 0 },
    { key: "download", label: "Download CVs", show: can("applicants.download") },
  ];

  const ready =
    action === "download" ||
    (action === "move" && stageId && (!movingToRejected || rejection)) ||
    (action === "add_tags" && tag.trim()) ||
    (action === "assign" && memberId !== "") ||
    (action === "message" && templateId);

  const apply = async () => {
    if (action === "download") {
      setBusy(true);
      await downloadCvs(jobId, ids, toast);
      setBusy(false);
      return;
    }
    const stage = stages.find((s) => s.id === stageId);
    const emailNote = !canTell
      ? ""
      : !tell
        ? " Nothing is sent to them."
        : targetEmails
          ? " Each of them gets this stage's email and an app notification."
          : " Anyone whose status changes gets the standard email and an app notification.";
    if (action === "move" && stage && !window.confirm(`Move ${count} candidate${count === 1 ? "" : "s"} to ${stage.name}?${emailNote}`)) return;
    if (action === "message" && !window.confirm(`Send this template to ${count} candidate${count === 1 ? "" : "s"}?`)) return;
    setBusy(true);
    try {
      const existing = tags.find((t) => t.name.toLowerCase() === tag.trim().toLowerCase());
      const res = await atsApi.bulk({
        application_ids: ids,
        action,
        stage_id: action === "move" ? Number(stageId) : undefined,
        rejection_reason: movingToRejected ? rejection : undefined,
        tag_ids: action === "add_tags" && existing ? [existing.id] : undefined,
        tag_names: action === "add_tags" && !existing ? [tag.trim()] : undefined,
        member_id: action === "assign" ? (memberId === "none" ? null : Number(memberId)) : undefined,
        template_id: action === "message" ? Number(templateId) : undefined,
        notify_candidate: canTell ? tell : undefined,
        owner: action === "move" && setting && owner ? owner : undefined,
      });
      if (res.failed) {
        const reasons = [...new Set(res.results.filter((r) => !r.ok).map((r) => r.error))].join("; ");
        toast.error(`${res.done} done, ${res.failed} not changed: ${reasons}`);
      } else {
        toast.success(`Done for ${res.done} candidate${res.done === 1 ? "" : "s"}`);
      }
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-primary-blue/30 bg-blue-50 px-4 py-2.5 shadow-sm dark:border-blue-800 dark:bg-[#1c2333]">
      <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">{count} selected</span>
      <select aria-label="Action" className={INPUT} value={action} onChange={(e) => setAction(e.target.value as BulkAction | "download")}>
        {actions.filter((a) => a.show).map((a) => (
          <option key={a.key} value={a.key}>
            {a.label}
          </option>
        ))}
      </select>
      {action === "move" && (
        <select aria-label="Stage" className={INPUT} value={stageId} onChange={(e) => {
            const s = stages.find((x) => x.id === Number(e.target.value));
            setStageId(s ? s.id : "");
            setTell(!s || tellsByDefault(s));
            setOwner("");
          }}>
          <option value="">Choose stage…</option>
          {/* Offers are one letter per person, made from the candidate's panel. */}
          {stages.filter((s) => s.maps_to_status !== "applied" && s.maps_to_status !== "offered").map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      )}
      {setting && canPick && people.length > 0 && (
        <select aria-label="Owner from there" className={INPUT} value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="">
            {!setByStage
              ? "Owner: no change"
              : setting.people.length > 1
                ? `Owner: shared by ${setting.people.filter((p) => p.ready).map((p) => p.name).join(", ")}`
                : `Owner: ${setting.next?.name}`}
          </option>
          {setByStage && <option value="keep">Owner: keep the current ones</option>}
          {people.map((m) => (
            <option key={m.key} value={m.key}>
              Owner: {m.name}
            </option>
          ))}
        </select>
      )}
      {canTell && (
        <label className="flex items-center gap-1.5 text-sm text-gray-700 dark:text-gray-200">
          <input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} />
          Tell the candidates
        </label>
      )}
      {movingToRejected && (
        <select aria-label="Rejection reason" className={INPUT} value={rejection} onChange={(e) => setRejection(e.target.value)}>
          <option value="">Reason (private)…</option>
          {reasons.map((r) => (
            <option key={r.key} value={r.key}>
              {r.label}
            </option>
          ))}
        </select>
      )}
      {action === "add_tags" && (
        <>
          <input list="bulk-tag-options" className={INPUT} placeholder="Tag" maxLength={40} value={tag} onChange={(e) => setTag(e.target.value)} />
          <datalist id="bulk-tag-options">
            {tags.map((t) => (
              <option key={t.id} value={t.name} />
            ))}
          </datalist>
        </>
      )}
      {action === "assign" && (
        <select aria-label="Owner" className={INPUT} value={memberId} onChange={(e) => setMemberId(e.target.value)}>
          <option value="">Choose person…</option>
          <option value="none">Nobody (unassign)</option>
          {members.map((m) => (
            <option key={m.key} value={m.member_id!}>
              {m.name}
            </option>
          ))}
        </select>
      )}
      {action === "message" && (
        <select aria-label="Template" className={INPUT} value={templateId} onChange={(e) => setTemplateId(e.target.value ? Number(e.target.value) : "")}>
          <option value="">Choose template…</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      )}
      <button className={BTN_PRIMARY} disabled={!ready || busy} onClick={apply}>
        {busy ? "Working…" : "Apply"}
      </button>
      <button onClick={onClear} className="ml-auto inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900 dark:text-gray-300">
        <X className="h-4 w-4" /> Clear selection
      </button>
    </div>
  );
}
