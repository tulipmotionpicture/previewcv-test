import type { ApprovalChains, ApprovalStep, OrgPerson, UnitKind } from "@/lib/orgApi";

export const KIND_LABEL: Record<UnitKind, string> = { division: "Division", department: "Department", team: "Team" };

export const KIND_PILL: Record<UnitKind, string> = {
  division: "bg-violet-50 text-violet-700 dark:bg-violet-900/40 dark:text-violet-200",
  department: "bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200",
  team: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200",
};

export const LABEL = "text-gray-600 dark:text-gray-300";
export const MUTED = "text-xs text-gray-500 dark:text-gray-400";

export const MAX_STEPS = 6;

export const personLabel = (p: OrgPerson) => (p.status === "invited" ? `${p.name} (invited)` : p.name);

const ROLE_FALLBACK: Record<string, string> = {
  department_head: "Department head",
  hiring_manager: "Hiring manager",
  owner: "Account owner",
  admin: "Every admin",
};

export const roleLabel = (roles: ApprovalChains["roles"] | undefined, key: string) =>
  roles?.find((r) => r.key === key)?.label ?? ROLE_FALLBACK[key] ?? key;

/** One line per step, e.g. "Any one of: Department head, Priya Shah". */
export function describeSteps(steps: ApprovalStep[], roles: ApprovalChains["roles"] | undefined, people: OrgPerson[]): string[] {
  const names = new Map(people.map((p) => [p.member_id, p.name]));
  return steps.map((s) => {
    const who = s.approvers.map((a) =>
      a.type === "role" ? roleLabel(roles, a.key) : names.get(a.id) ?? "Former member",
    );
    if (who.length === 1) return who[0];
    return `${s.mode === "all" ? "All of" : "Any one of"}: ${who.join(", ")}`;
  });
}
