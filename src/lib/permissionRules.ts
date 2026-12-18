import type { TeamPermissionDef } from "@/types/team";

/** What each permission needs first (from the server's catalog). */
type Defs = Pick<TeamPermissionDef, "key" | "needs">[];

/** Switch one permission on or off in a set. Switching it on adds what it needs; switching it
 * off also takes away whatever needs it. */
export function togglePermission(current: ReadonlySet<string>, key: string, on: boolean, defs: Defs): Set<string> {
  const needs = new Map(defs.map((d) => [d.key, d.needs ?? null]));
  const next = new Set(current);
  if (on) {
    for (let k: string | null | undefined = key; k; k = needs.get(k)) next.add(k);
    return next;
  }
  next.delete(key);
  for (let again = true; again; ) {
    again = false;
    for (const k of next) {
      const need = needs.get(k);
      if (need && !next.has(need)) {
        next.delete(k);
        again = true;
      }
    }
  }
  return next;
}

/** Everything a permission needs, directly or not. */
export function needsOf(key: string, defs: Defs): string[] {
  const needs = new Map(defs.map((d) => [d.key, d.needs ?? null]));
  const out: string[] = [];
  for (let k = needs.get(key); k; k = needs.get(k)) out.push(k);
  return out;
}

export const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((x) => b.has(x));

/** Permissions by group, in the catalog's order. */
export function byGroup<T extends { group: string }>(defs: T[]): [string, T[]][] {
  const out = new Map<string, T[]>();
  for (const d of defs) out.set(d.group, [...(out.get(d.group) ?? []), d]);
  return [...out];
}
