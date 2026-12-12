"use client";

import { useState } from "react";
import { orgApi, type OrgPerson, type OrgTree, type OrgUnit, type UnitKind } from "@/lib/orgApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, CARD, INPUT, errorMessage } from "../ats/atsUi";
import { KIND_LABEL, LABEL, personLabel } from "./orgUi";

export interface UnitDraft {
  id?: number;
  kind: UnitKind;
  name: string;
  code: string;
  description: string;
  head_member_id: number | null;
  parent_id: number | null;
}

export const draftFromUnit = (u: OrgUnit): UnitDraft => ({
  id: u.id,
  kind: u.kind,
  name: u.name,
  code: u.code ?? "",
  description: u.description ?? "",
  head_member_id: u.head_member_id,
  parent_id: u.parent_id,
});

export const newDraft = (kind: UnitKind, parentId: number | null = null): UnitDraft => ({
  kind, name: "", code: "", description: "", head_member_id: null, parent_id: parentId,
});

/** Add or edit a division, department or team. */
export default function UnitForm({
  initial, units, people, onCancel, onSaved,
}: {
  initial: UnitDraft;
  units: OrgUnit[];
  people: OrgPerson[];
  onCancel: () => void;
  onSaved: (tree: OrgTree) => void;
}) {
  const toast = useToast();
  const [d, setD] = useState<UnitDraft>(initial);
  const [saving, setSaving] = useState(false);
  const kindLabel = KIND_LABEL[d.kind].toLowerCase();

  const divisions = units.filter((u) => u.kind === "division");
  const departments = units.filter((u) => u.kind === "department");

  const save = async () => {
    if (!d.name.trim()) return toast.error(`Give the ${kindLabel} a name.`);
    if (d.kind === "team" && !d.parent_id) return toast.error("Pick the department this team sits under.");
    setSaving(true);
    const input = {
      name: d.name.trim(),
      code: d.code.trim() || null,
      description: d.description.trim() || null,
      head_member_id: d.head_member_id,
      parent_id: d.kind === "division" ? null : d.parent_id,
    };
    try {
      const tree = d.id ? await orgApi.updateUnit(d.id, input) : await orgApi.createUnit({ ...input, kind: d.kind });
      toast.success(d.id ? `${KIND_LABEL[d.kind]} saved` : `${KIND_LABEL[d.kind]} added`);
      onSaved(tree);
    } catch (e) {
      toast.error(errorMessage(e, `Couldn't save the ${kindLabel}`));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`${CARD} space-y-3 p-4`}>
      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
        {d.id ? `Edit ${kindLabel}` : `New ${kindLabel}`}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-sm">
          <span className={LABEL}>Name</span>
          <input
            className={`${INPUT} mt-1 w-full`}
            maxLength={120}
            autoFocus
            value={d.name}
            placeholder={d.kind === "division" ? "e.g. Technology" : d.kind === "department" ? "e.g. Engineering" : "e.g. Payments"}
            onChange={(e) => setD({ ...d, name: e.target.value })}
          />
        </label>
        <label className="text-sm">
          <span className={LABEL}>Code (optional)</span>
          <input
            className={`${INPUT} mt-1 w-full`}
            maxLength={40}
            value={d.code}
            placeholder="e.g. ENG"
            onChange={(e) => setD({ ...d, code: e.target.value })}
          />
        </label>
        {d.kind === "department" && (
          <label className="text-sm">
            <span className={LABEL}>Division (optional)</span>
            <select
              className={`${INPUT} mt-1 w-full`}
              value={d.parent_id ?? ""}
              onChange={(e) => setD({ ...d, parent_id: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">None</option>
              {divisions.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          </label>
        )}
        {d.kind === "team" && (
          <label className="text-sm">
            <span className={LABEL}>Department</span>
            <select
              className={`${INPUT} mt-1 w-full`}
              value={d.parent_id ?? ""}
              onChange={(e) => setD({ ...d, parent_id: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">Pick a department</option>
              {departments.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          </label>
        )}
        <label className="text-sm">
          <span className={LABEL}>Head (optional)</span>
          <select
            className={`${INPUT} mt-1 w-full`}
            value={d.head_member_id ?? ""}
            onChange={(e) => setD({ ...d, head_member_id: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">No head</option>
            {people.map((p) => (
              <option key={p.member_id} value={p.member_id}>{personLabel(p)}</option>
            ))}
          </select>
        </label>
        <label className="text-sm md:col-span-2">
          <span className={LABEL}>Description (optional)</span>
          <textarea
            className={`${INPUT} mt-1 w-full`}
            rows={2}
            maxLength={2000}
            value={d.description}
            onChange={(e) => setD({ ...d, description: e.target.value })}
          />
        </label>
      </div>
      <div className="flex justify-end gap-2">
        <button className={BTN_SECONDARY} onClick={onCancel}>Cancel</button>
        <button className={BTN_PRIMARY} disabled={saving} onClick={save}>
          {saving ? "Saving..." : d.id ? "Save" : `Add ${kindLabel}`}
        </button>
      </div>
    </div>
  );
}
