"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Plus, Trash2, X } from "lucide-react";
import type { ApprovalChains, ApprovalStep, ApproverRef, OrgPerson } from "@/lib/orgApi";
import { BTN_PRIMARY, BTN_SECONDARY, CARD, INPUT } from "../ats/atsUi";
import { LABEL, MAX_STEPS, MUTED, personLabel } from "./orgUi";

type RoleKey = Extract<ApproverRef, { type: "role" }>["key"];

const sameRef = (a: ApproverRef, b: ApproverRef) =>
  a.type === b.type && (a.type === "role" ? a.key === (b as typeof a).key : a.id === (b as typeof a).id);

/** Edit an ordered list of approval steps. Each step: any one / all of some roles and people. */
export default function ChainEditor({
  title, initial, roles, people, saving, onCancel, onSave, onUseDefault,
}: {
  title: string;
  initial: ApprovalStep[];
  roles: ApprovalChains["roles"];
  people: OrgPerson[];
  saving: boolean;
  onCancel: () => void;
  onSave: (steps: ApprovalStep[]) => void;
  /** Departments only: drop the department's own chain. */
  onUseDefault?: () => void;
}) {
  const [steps, setSteps] = useState<ApprovalStep[]>(() =>
    initial.length ? initial.map((s) => ({ mode: s.mode, approvers: [...s.approvers] })) : [{ mode: "any", approvers: [] }],
  );

  const patch = (i: number, s: ApprovalStep) => setSteps((cur) => cur.map((x, j) => (j === i ? s : x)));
  const move = (i: number, by: number) =>
    setSteps((cur) => {
      const next = [...cur];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });
  const toggle = (i: number, ref: ApproverRef) => {
    const s = steps[i];
    const has = s.approvers.some((a) => sameRef(a, ref));
    patch(i, { ...s, approvers: has ? s.approvers.filter((a) => !sameRef(a, ref)) : [...s.approvers, ref] });
  };

  const empty = steps.some((s) => s.approvers.length === 0);

  return (
    <div className={`${CARD} space-y-4 p-4`}>
      <div>
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</p>
        <p className={MUTED}>Steps run in order. Each step needs at least one approver.</p>
      </div>
      <ol className="space-y-3">
        {steps.map((s, i) => {
          const memberIds = s.approvers.filter((a) => a.type === "member").map((a) => (a as { id: number }).id);
          const addable = people.filter((p) => !memberIds.includes(p.member_id));
          return (
            <li key={i} className="space-y-3 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">Step {i + 1}</span>
                <select
                  className={INPUT}
                  value={s.mode}
                  aria-label={`Step ${i + 1} rule`}
                  onChange={(e) => patch(i, { ...s, mode: e.target.value as ApprovalStep["mode"] })}
                >
                  <option value="any">Any one approves</option>
                  <option value="all">All must approve</option>
                </select>
                <div className="ml-auto flex gap-1">
                  <button
                    className={BTN_SECONDARY}
                    disabled={i === 0}
                    aria-label={`Move step ${i + 1} up`}
                    title="Move up"
                    onClick={() => move(i, -1)}
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    className={BTN_SECONDARY}
                    disabled={i === steps.length - 1}
                    aria-label={`Move step ${i + 1} down`}
                    title="Move down"
                    onClick={() => move(i, 1)}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                  <button
                    className={BTN_SECONDARY}
                    disabled={steps.length === 1}
                    aria-label={`Remove step ${i + 1}`}
                    title="Remove step"
                    onClick={() => setSteps((cur) => cur.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div>
                <p className={`text-xs ${LABEL}`}>Roles</p>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                  {roles.map((r) => {
                    const ref: ApproverRef = { type: "role", key: r.key as RoleKey };
                    return (
                      <label key={r.key} className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200">
                        <input type="checkbox" checked={s.approvers.some((a) => sameRef(a, ref))} onChange={() => toggle(i, ref)} />
                        {r.label}
                      </label>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className={`text-xs ${LABEL}`}>People</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {memberIds.map((id) => {
                    const p = people.find((x) => x.member_id === id);
                    return (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-800 dark:bg-gray-800 dark:text-gray-200"
                      >
                        {p ? personLabel(p) : "Former member"}
                        <button
                          aria-label={`Remove ${p?.name ?? "person"}`}
                          className="text-gray-500 hover:text-gray-800 dark:hover:text-gray-100"
                          onClick={() => toggle(i, { type: "member", id })}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                  {addable.length > 0 && (
                    <select
                      className={INPUT}
                      value=""
                      aria-label={`Add a person to step ${i + 1}`}
                      onChange={(e) => e.target.value && toggle(i, { type: "member", id: Number(e.target.value) })}
                    >
                      <option value="">Add a person</option>
                      {addable.map((p) => (
                        <option key={p.member_id} value={p.member_id}>{personLabel(p)}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <button
          className={BTN_SECONDARY}
          disabled={steps.length >= MAX_STEPS}
          onClick={() => setSteps((cur) => [...cur, { mode: "any", approvers: [] }])}
        >
          <Plus className="h-4 w-4" /> Add step
        </button>
        {steps.length >= MAX_STEPS && <span className={MUTED}>At most {MAX_STEPS} steps.</span>}
        <div className="ml-auto flex flex-wrap gap-2">
          {onUseDefault && (
            <button className={BTN_SECONDARY} disabled={saving} onClick={onUseDefault}>
              Use the company default
            </button>
          )}
          <button className={BTN_SECONDARY} onClick={onCancel}>Cancel</button>
          <button className={BTN_PRIMARY} disabled={saving || empty} onClick={() => onSave(steps)}>
            {saving ? "Saving..." : "Save chain"}
          </button>
        </div>
      </div>
      {empty && <p className="text-xs text-amber-700 dark:text-amber-300">Pick at least one approver in every step.</p>}
    </div>
  );
}
