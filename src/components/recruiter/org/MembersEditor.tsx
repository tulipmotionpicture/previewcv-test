"use client";

import { useState } from "react";
import { orgApi, type OrgPerson, type OrgTree, type OrgUnit } from "@/lib/orgApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, CARD, INPUT, errorMessage } from "../ats/atsUi";
import { KIND_LABEL, MUTED, personLabel } from "./orgUi";

/** Pick who belongs to a unit. */
export default function MembersEditor({
  unit, people, onCancel, onSaved,
}: {
  unit: OrgUnit;
  people: OrgPerson[];
  onCancel: () => void;
  onSaved: (tree: OrgTree) => void;
}) {
  const toast = useToast();
  const [ids, setIds] = useState<number[]>(unit.member_ids);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);

  const q = query.trim().toLowerCase();
  const shown = q ? people.filter((p) => `${p.name} ${p.email}`.toLowerCase().includes(q)) : people;

  const save = async () => {
    setSaving(true);
    try {
      onSaved(await orgApi.setMembers(unit.id, ids));
      toast.success("Members saved");
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the members"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`${CARD} space-y-3 p-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Members of {unit.name}</p>
          <p className={MUTED}>
            {ids.length} selected.
            {unit.kind === "team" && " People in a team also belong to its department."}
            {unit.kind === "division" && " People in a division belong to all of its departments."}
            {unit.head_name && ` The head (${unit.head_name}) belongs to this ${KIND_LABEL[unit.kind].toLowerCase()} already.`}
          </p>
        </div>
        {people.length > 8 && (
          <input
            className={`${INPUT} w-56`}
            placeholder="Search people"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
      </div>
      {people.length === 0 ? (
        <p className="text-sm text-gray-500">No team members yet. Invite people on the Team page first.</p>
      ) : (
        <div className="max-h-64 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200 dark:divide-gray-700 dark:border-gray-700">
          {shown.map((p) => (
            <label key={p.member_id} className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={ids.includes(p.member_id)}
                onChange={(e) =>
                  setIds((cur) => (e.target.checked ? [...cur, p.member_id] : cur.filter((x) => x !== p.member_id)))
                }
              />
              <span className="text-gray-900 dark:text-gray-100">{personLabel(p)}</span>
              <span className={`${MUTED} truncate`}>{p.email}</span>
            </label>
          ))}
          {shown.length === 0 && <p className="p-3 text-sm text-gray-500">Nobody matches.</p>}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <button className={BTN_SECONDARY} onClick={onCancel}>Cancel</button>
        <button className={BTN_PRIMARY} disabled={saving} onClick={save}>
          {saving ? "Saving..." : "Save members"}
        </button>
      </div>
    </div>
  );
}
