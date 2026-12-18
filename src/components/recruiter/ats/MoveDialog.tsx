"use client";

import { useState } from "react";
import type { AtsCard, AtsStage, AtsTemplate } from "@/types/ats";
import { applicationStatusLabel } from "@/lib/applicationStatus";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT } from "./atsUi";
import { useRejectionReasons } from "./rejectionReasons";
import { fillTemplate, hasStageEmail, moveTells, tellsByDefault } from "./stageRules";
import { useEscape } from "./useEscape";
import { ownerFromStage, useStageOwner } from "./useStageOwners";

export interface PendingMove {
  card: AtsCard;
  from?: AtsStage;
  to: AtsStage;
}

interface Props {
  jobId?: number | null;
  move: PendingMove;
  templates: AtsTemplate[];
  canMessage: boolean;
  onCancel: () => void;
  onConfirm: (opts: MoveOptions) => void;
}

export interface MoveOptions {
  reason?: string;
  message?: string;
  rejection_reason?: string;
  notify_candidate?: boolean;
  owner?: string;
}

/** Confirms a move that tells the candidate, with an optional note and message. A move into
 * one of the company's own stages that has an email shows that email, to edit. "Tell the
 * candidate" switches all of it off. */
export default function MoveDialog({ jobId, move, templates, canMessage, onCancel, onConfirm }: Props) {
  const { card, from, to } = move;
  const name = card.applicant.full_name || "this candidate";
  const statusChanges = to.maps_to_status !== card.status;
  const canTell = moveTells(card.status, to);
  const stageEmail = hasStageEmail(to) ? to.email_mode : null;
  const stageTemplate = stageEmail === "template" ? templates.find((t) => t.id === to.email_template_id) : undefined;
  const [tell, setTell] = useState(() => tellsByDefault(to));
  const silent = canTell && !tell;
  const [reason, setReason] = useState("");
  const rejecting = to.maps_to_status === "rejected";
  const reasons = useRejectionReasons();
  const [rejection, setRejection] = useState("");
  const fill = (body: string) => fillTemplate(body, { fullName: card.applicant.full_name, stage: to.name });
  // A stage's own email starts filled in; otherwise the message is empty (templates are one
  // click away in "Use a template").
  const [message, setMessage] = useState(() => (stageTemplate ? fill(stageTemplate.body) : ""));
  useEscape(onCancel);
  // Who owns them from here: the stage's own setting unless someone else is picked.
  const { setting, people, canPick } = useStageOwner(jobId, to);
  const [owner, setOwner] = useState("");
  const current = card.assigned_member;
  const byStage = ownerFromStage(setting, current);

  const applyTemplate = (id: number) => {
    const t = templates.find((x) => x.id === id);
    if (t) setMessage(fill(t.body));
  };

  const showMessage = canMessage && !silent;

  let tells: string;
  if (silent) {
    tells = statusChanges
      ? `Nothing is sent. They can still see "${applicationStatusLabel(to.maps_to_status)}" if they open their application.`
      : "Nothing is sent to the candidate.";
  } else if (stageEmail === "template") {
    tells = `The candidate gets this stage's email${stageTemplate ? ` (${stageTemplate.name})` : ""} and an app notification.`;
  } else if (canTell) {
    tells = `The candidate gets the standard "${applicationStatusLabel(to.maps_to_status)}" email and an app notification.`;
  } else if (to.maps_to_status === "offered") {
    tells = "No offer letter is sent, so the candidate isn't told. If you write a message, they get only that.";
  } else {
    tells = "The candidate isn't notified unless you write them a message.";
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="move-title">
      <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-[#282727]">
        <h2 id="move-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">
          Move {name} to {to.name}?
        </h2>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          {from ? `From ${from.name}. ` : ""}
          {tells}
        </p>

        {canTell && (
          <label className="mt-3 flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
            <input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} />
            Tell the candidate
          </label>
        )}
        {stageEmail === "template" && !silent && !canMessage && stageTemplate && (
          <p className="mt-2 whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-sm text-gray-700 dark:bg-[#1f1f1f] dark:text-gray-200">
            {fill(stageTemplate.body)}
          </p>
        )}

        {rejecting && (
          <label className="mt-4 block text-sm font-medium text-gray-700 dark:text-gray-200">
            Reason <span className="font-normal text-gray-400">(private, used in hiring reports)</span>
            <select aria-label="Rejection reason" className={`${INPUT} mt-1 w-full`} value={rejection} onChange={(e) => setRejection(e.target.value)}>
              <option value="">Choose a reason…</option>
              {reasons.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="mt-4 block text-sm font-medium text-gray-700 dark:text-gray-200">
          Internal note <span className="font-normal text-gray-400">(team only, optional)</span>
          <textarea
            className={`${INPUT} mt-1 w-full`}
            rows={2}
            maxLength={1000}
            placeholder={to.maps_to_status === "rejected" ? "Why, for the team's records" : "Anything the team should know"}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>

        {setting && canPick && people.length > 0 && (
          <label className="mt-3 block text-sm font-medium text-gray-700 dark:text-gray-200">
            Owner from here
            <select aria-label="Owner from here" className={`${INPUT} mt-1 w-full`} value={owner} onChange={(e) => setOwner(e.target.value)}>
              <option value="">
                {byStage ? `${byStage.name} (set for this stage)` : current ? `${current.name} (stays the owner)` : "Nobody yet"}
              </option>
              {byStage && <option value="keep">{current ? `Keep ${current.name}` : "Nobody yet"}</option>}
              {people
                .filter((m) => m.member_id !== byStage?.id && m.member_id !== current?.id)
                .map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        {setting && !canPick && byStage && (
          <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">{byStage.name} becomes the candidate&apos;s owner.</p>
        )}

        {showMessage && (
          <div className="mt-3">
            <div className="flex items-center justify-between">
              <label htmlFor="move-message" className="text-sm font-medium text-gray-700 dark:text-gray-200">
                {stageEmail === "template" ? "Email to the candidate" : "Message to the candidate"}{" "}
                <span className="font-normal text-gray-400">({stageEmail === "template" ? "you can edit it" : "optional"})</span>
              </label>
              {templates.length > 0 && (
                <select
                  aria-label="Use a template"
                  className="text-xs text-primary-blue bg-transparent"
                  value=""
                  onChange={(e) => applyTemplate(Number(e.target.value))}
                >
                  <option value="">Use a template…</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <textarea
              id="move-message"
              className={`${INPUT} mt-1 w-full`}
              rows={4}
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button className={BTN_SECONDARY} onClick={onCancel}>
            Cancel
          </button>
          <button
            className={BTN_PRIMARY}
            disabled={rejecting && !rejection}
            onClick={() =>
              onConfirm({
                reason: reason.trim() || undefined,
                message: showMessage ? message.trim() || undefined : undefined,
                rejection_reason: rejecting ? rejection : undefined,
                notify_candidate: canTell ? tell : undefined,
                owner: owner || undefined,
              })
            }
          >
            Move to {to.name}
          </button>
        </div>
      </div>
    </div>
  );
}
