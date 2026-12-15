"use client";

import { useEffect, useMemo, useState } from "react";
import { orgApi, type OrgTree, type OrgUnit } from "@/lib/orgApi";

/** Where a job sits in the organisation. All optional; null means not set. */
export interface JobOrgValue {
  department_id: number | null;
  team_id: number | null;
  hiring_manager_member_id: number | null;
}

export const JOB_ORG_EMPTY: JobOrgValue = {
  department_id: null,
  team_id: null,
  hiring_manager_member_id: null,
};

/**
 * The company's organisation tree, loaded once. Null while loading and when it
 * isn't available (the ATS is off, or no access): the job form then hides the group.
 */
export function useJobOrgTree(): OrgTree | null {
  const [tree, setTree] = useState<OrgTree | null>(null);
  useEffect(() => {
    let alive = true;
    orgApi
      .tree()
      .then((t) => {
        if (alive) setTree(t);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return tree;
}

/** True when the tree has anything to pick: a department or a person. */
export const orgTreeUsable = (tree: OrgTree | null): tree is OrgTree =>
  !!tree && (tree.units.some((u) => u.kind === "department" && !u.archived) || tree.people.length > 0);

/** Lines like "Department: Engineering" for what is set; empty when nothing is. */
export function jobOrgSummary(tree: OrgTree | null, value: JobOrgValue): string[] {
  if (!tree) return [];
  const unit = (id: number | null) => (id ? tree.units.find((u) => u.id === id)?.name : undefined);
  const person = (id: number | null) => (id ? tree.people.find((p) => p.member_id === id)?.name : undefined);
  const out: string[] = [];
  const dept = unit(value.department_id);
  const team = unit(value.team_id);
  const manager = person(value.hiring_manager_member_id);
  if (dept) out.push(`Department: ${dept}`);
  if (team) out.push(`Team: ${team}`);
  if (manager) out.push(`Hiring manager: ${manager}`);
  return out;
}

const LABEL =
  "text-xs uppercase tracking-widest text-gray-600 dark:text-gray-400 font-medium mb-2 block";
const SELECT =
  "w-full border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-60 disabled:cursor-not-allowed";

const toId = (v: string) => (v ? Number(v) : null);

interface Props {
  tree: OrgTree | null;
  value: JobOrgValue;
  onChange: (next: JobOrgValue) => void;
}

/** Department, team and hiring manager selects for the job form. Renders nothing without a usable tree. */
export default function JobOrgFields({ tree, value, onChange }: Props) {
  const groups = useMemo(() => {
    if (!tree) return { loose: [] as OrgUnit[], byDivision: [] as { division: OrgUnit; departments: OrgUnit[] }[] };
    const live = (u: OrgUnit) => !u.archived || u.id === value.department_id;
    const departments = tree.units
      .filter((u) => u.kind === "department" && live(u))
      .sort((a, b) => a.name.localeCompare(b.name));
    const divisions = new Map(tree.units.filter((u) => u.kind === "division").map((u) => [u.id, u]));
    const loose: OrgUnit[] = [];
    const grouped = new Map<number, OrgUnit[]>();
    for (const d of departments) {
      if (d.parent_id && divisions.has(d.parent_id)) {
        grouped.set(d.parent_id, [...(grouped.get(d.parent_id) ?? []), d]);
      } else {
        loose.push(d);
      }
    }
    const byDivision = [...grouped.entries()]
      .map(([id, list]) => ({ division: divisions.get(id)!, departments: list }))
      .sort((a, b) => a.division.name.localeCompare(b.division.name));
    return { loose, byDivision };
  }, [tree, value.department_id]);

  const teams = useMemo(
    () =>
      (tree?.units ?? [])
        .filter(
          (u) =>
            u.kind === "team" &&
            value.department_id != null &&
            u.parent_id === value.department_id &&
            (!u.archived || u.id === value.team_id),
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [tree, value.department_id, value.team_id],
  );

  const people = useMemo(
    () => [...(tree?.people ?? [])].sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email)),
    [tree],
  );

  if (!orgTreeUsable(tree)) return null;

  const knownUnit = (id: number | null) => id == null || tree.units.some((u) => u.id === id);
  const knownPerson = value.hiring_manager_member_id == null ||
    people.some((p) => p.member_id === value.hiring_manager_member_id);
  const hasDepartments = groups.loose.length > 0 || groups.byDivision.length > 0;

  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
      <p className="text-sm font-semibold text-gray-900 dark:text-white">
        Organisation <span className="font-normal text-gray-500 dark:text-gray-400">(optional)</span>
      </p>
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
        Only your team sees this. Candidates don&apos;t.
      </p>
      <div className="grid md:grid-cols-3 gap-4">
        {hasDepartments && (
          <div id="field-department_id">
            <label htmlFor="job-org-department" className={LABEL}>
              Department
            </label>
            <select
              id="job-org-department"
              className={SELECT}
              value={value.department_id ?? ""}
              onChange={(e) => {
                const department_id = toId(e.target.value);
                const team = tree.units.find((u) => u.id === value.team_id);
                onChange({
                  ...value,
                  department_id,
                  team_id: team && team.parent_id === department_id ? value.team_id : null,
                });
              }}
            >
              <option value="">No department</option>
              {!knownUnit(value.department_id) && (
                <option value={value.department_id!}>Archived department</option>
              )}
              {groups.loose.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
              {groups.byDivision.map(({ division, departments }) => (
                <optgroup key={division.id} label={division.name}>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        )}

        {hasDepartments && (
          <div id="field-team_id">
            <label htmlFor="job-org-team" className={LABEL}>
              Team
            </label>
            <select
              id="job-org-team"
              className={SELECT}
              value={value.team_id ?? ""}
              disabled={value.department_id == null || (teams.length === 0 && value.team_id == null)}
              onChange={(e) => onChange({ ...value, team_id: toId(e.target.value) })}
            >
              <option value="">
                {value.department_id == null
                  ? "Pick a department first"
                  : teams.length
                    ? "No team"
                    : "No teams in this department"}
              </option>
              {value.team_id != null && !teams.some((t) => t.id === value.team_id) && (
                <option value={value.team_id}>Archived team</option>
              )}
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {people.length > 0 && (
          <div id="field-hiring_manager_member_id">
            <label htmlFor="job-org-manager" className={LABEL}>
              Hiring manager
            </label>
            <select
              id="job-org-manager"
              className={SELECT}
              value={value.hiring_manager_member_id ?? ""}
              onChange={(e) => onChange({ ...value, hiring_manager_member_id: toId(e.target.value) })}
            >
              <option value="">No hiring manager</option>
              {!knownPerson && (
                <option value={value.hiring_manager_member_id!}>Former teammate</option>
              )}
              {people.map((p) => (
                <option key={p.member_id} value={p.member_id}>
                  {p.name || p.email}
                  {p.status === "invited" ? " (invited)" : ""}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </div>
  );
}
