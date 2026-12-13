"use client";

import { useState } from "react";
import type { AtsCard, AtsStage, AtsTemplate } from "@/types/ats";
import { CANDIDATE_NOTIFIED_STATUSES } from "@/lib/applicationStatus";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT } from "./atsUi";
import { useRejectionReasons } from "./rejectionReasons";

export interface PendingMove {
  card: AtsCard;
  from?: AtsStage;
  to: AtsStage;
}

interface Props {
  move: PendingMove;
  templates: AtsTemplate[];
  canMessage: boolean;
  onCancel: () => void;
  onConfirm: (opts: { reason?: string; message?: string; rejection_reason?: string }) => void;
}

/** Confirms a move that tells the candidate, with an optional note and message. */
export default function MoveDialog({ move, templates, canMessage, onCancel, onConfirm }: Props) {
  const { card, from, to } = move;
  const name = card.applicant.full_name || "this candidate";
  const notifies = CANDIDATE_NOTIFIED_STATUSES.has(to.maps_to_status);
  const [reason, setReason] = useState("");
  const rejecting = to.maps_to_status === "rejected";
  const reasons = useRejectionReasons();
  const [rejection, setRejection] = useState("");
  const [message, setMessage] = useState("");
  const firstName = (card.applicant.full_name || "").split(" ")[0];

  const applyTemplate = (id: number) => {
    const t = templates.find((x) => x.id === id);
    if (t) setMessage(t.body.replace(/\{\{\s*(first_name|candidate_name)\s*\}\}/g, (_, k) => (k === "first_name" ? firstName : card.applicant.full_name || "")));
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="move-title">
      <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-[#282727]">
        <h2 id="move-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">
          Move {name} to {to.name}?
        </h2>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          {from ? `From ${from.name}. ` : ""}
          {notifies
            ? "The candidate gets an email and a push notification about this."
            : to.maps_to_status === "offered"
              ? "No offer letter is sent, so the candidate isn't told. If you write a message, they get only that."
              : "The candidate isn't notified."}
        </p>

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

        {canMessage && (
          <div className="mt-3">
            <div className="flex items-center justify-between">
              <label htmlFor="move-message" className="text-sm font-medium text-gray-700 dark:text-gray-200">
                Message to the candidate <span className="font-normal text-gray-400">(optional)</span>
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
                message: message.trim() || undefined,
                rejection_reason: rejecting ? rejection : undefined,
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
