"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Check, Minus, RotateCcw } from "lucide-react";
import type { RolesView } from "@/types/team";
import { teamApi } from "@/lib/teamApi";
import { byGroup, needsOf, sameSet, togglePermission } from "@/lib/permissionRules";
import { useToast } from "@/context/ToastContext";

interface Props {
  /** Something changed: the team list shows what people can do. */
  onSaved: () => void;
  /** Unsaved changes, so leaving the tab can ask first. */
  onDirty: (dirty: boolean) => void;
}

type Drafts = Record<string, Set<string>>;

const toDrafts = (v: RolesView): Drafts => Object.fromEntries(v.roles.map((r) => [r.key, new Set(r.permissions)]));
const people = (n: number) => (n === 1 ? "1 person" : `${n} people`);

/** What each of the six roles can do at this company. The owner and admins change it. */
export default function RolesPermissions({ onSaved, onDirty }: Props) {
  const { showToast } = useToast();
  const [view, setView] = useState<RolesView | null>(null);
  const [drafts, setDrafts] = useState<Drafts>({});
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  // Phones show one role at a time; wider screens show the whole grid.
  const [phoneRole, setPhoneRole] = useState("hiring_manager");

  const accept = useCallback((v: RolesView) => {
    setView(v);
    setDrafts(toDrafts(v));
  }, []);

  useEffect(() => {
    teamApi.roles().then(accept).catch(() => setFailed(true));
  }, [accept]);

  const changed = useMemo(
    () => (view ? view.roles.filter((r) => drafts[r.key] && !sameSet(drafts[r.key], new Set(r.permissions))) : []),
    [view, drafts],
  );
  const dirty = changed.length > 0;
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  if (failed) return <p className="text-sm text-gray-500">Couldn&apos;t load the roles. Reload the page to try again.</p>;
  if (!view) return <div className="h-64 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />;

  const col = (key: string) => (key === phoneRole ? "" : "hidden md:table-cell");
  const canGive = new Set(view.can_give);
  const affected = changed.reduce((n, r) => n + r.people, 0);

  const save = async () => {
    setSaving(true);
    const done: string[] = [];
    try {
      let latest: RolesView | null = null;
      for (const r of changed) {
        latest = await teamApi.setRole(r.key, [...drafts[r.key]]);
        done.push(r.name);
      }
      if (latest) accept(latest);
      showToast(`Saved: ${done.join(", ")}`, "success");
      onSaved();
    } catch (e) {
      const why = e instanceof Error ? e.message : "Couldn't save";
      showToast(done.length ? `${done.join(", ")} saved. Then: ${why}` : why, "error");
      if (done.length) {
        // Show what was saved, and keep the rest of the edits.
        const now = await teamApi.roles().catch(() => null);
        if (now) setView(now);
        onSaved();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-3">
      <p className="max-w-3xl text-sm text-gray-600 dark:text-gray-400">
        {view.can_edit
          ? "Tick what each role can do. Changes apply at once to everyone in the role; anything set for one person stays on top. The account owner can always do everything."
          : "What each role can do. Only the account owner and admins can change this."}
      </p>
      <label className="block text-sm font-medium text-gray-700 md:hidden dark:text-gray-200">
        Role
        <select
          className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
          value={phoneRole}
          onChange={(e) => setPhoneRole(e.target.value)}
        >
          {view.roles.map((r) => (
            <option key={r.key} value={r.key}>
              {r.name}
              {changed.includes(r) ? " (not saved yet)" : ""}
            </option>
          ))}
        </select>
      </label>
      <div className="md:max-h-[70vh] overflow-auto rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
        <table className="w-full border-separate md:min-w-[860px] border-spacing-0 text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-20 border-b md:min-w-[220px] border-gray-200 bg-white px-4 py-3 text-left font-medium text-gray-500 dark:border-gray-700 dark:bg-gray-800">
                Permission
              </th>
              {view.roles.map((r) => {
                const isDefault = sameSet(drafts[r.key], new Set(r.defaults));
                return (
                  <th key={r.key} scope="col" className={`${col(r.key)} sticky top-0 z-10 w-[104px] border-b border-gray-200 bg-white px-2 py-3 text-center align-top font-medium dark:border-gray-700 dark:bg-gray-800`}>
                    <span className="block text-gray-900 dark:text-gray-100" title={r.description}>{r.name}</span>
                    <span className="block text-xs font-normal text-gray-500">{people(r.people)}</span>
                    {!isDefault && (
                      r.can_edit ? (
                        <button
                          type="button"
                          className="mt-1 inline-flex items-center gap-1 text-xs font-normal text-primary-blue hover:underline"
                          title={`Put ${r.name} back to its default permissions`}
                          onClick={() =>
                            setDrafts((d) => ({
                              ...d,
                              // What the signed-in person can't give stays as it is.
                              [r.key]: new Set(r.defaults.filter((k) => canGive.has(k) || r.permissions.includes(k))),
                            }))
                          }
                        >
                          <RotateCcw className="h-3 w-3" /> Reset
                        </button>
                      ) : (
                        <span className="mt-1 block text-xs font-normal text-gray-500">Changed</span>
                      )
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {byGroup(view.permissions).map(([group, defs]) => (
              <Fragment key={group}>
                <tr>
                  <th scope="rowgroup" colSpan={view.roles.length + 1} className="bg-gray-50 px-4 py-1.5 text-left text-xs font-semibold text-gray-600 dark:bg-gray-900/60 dark:text-gray-300">
                    <span className="sticky left-4">{group}</span>
                  </th>
                </tr>
                {defs.map((p) => (
                  <tr key={p.key} className="group">
                    <th scope="row" className="sticky left-0 z-[5] border-b border-gray-100 bg-white px-4 py-2 text-left font-normal text-gray-800 group-hover:bg-gray-50 dark:border-gray-700/60 dark:bg-gray-800 dark:text-gray-200 dark:group-hover:bg-gray-700">
                      {p.label}
                    </th>
                    {p.owner_only ? (
                      <td colSpan={view.roles.length} className="w-[104px] border-b border-gray-100 px-2 py-2 text-center text-xs text-gray-500 dark:border-gray-700/60">
                        Account owner only
                      </td>
                    ) : (
                      view.roles.map((r) => {
                        const on = drafts[r.key].has(p.key);
                        const edited = on !== r.permissions.includes(p.key);
                        // Switching on can't include something the signed-in person doesn't have.
                        const cantGive = !on && [p.key, ...needsOf(p.key, view.permissions)].some(
                          (k) => !drafts[r.key].has(k) && !canGive.has(k) && !r.permissions.includes(k));
                        return (
                          <td key={r.key} className={`${col(r.key)} border-b border-gray-100 px-2 py-2 text-center dark:border-gray-700/60 ${edited ? "bg-amber-50 dark:bg-amber-900/20" : "group-hover:bg-gray-50 dark:group-hover:bg-gray-700"}`}>
                            {r.can_edit ? (
                              <input
                                type="checkbox"
                                className="h-4 w-4 cursor-pointer accent-primary-blue disabled:cursor-not-allowed disabled:opacity-40"
                                aria-label={`${r.name}: ${p.label}`}
                                checked={on}
                                disabled={saving || cantGive}
                                title={cantGive ? "You can't give a permission you don't have" : undefined}
                                onChange={(e) => {
                                  const tick = e.target.checked;
                                  setDrafts((d) => ({ ...d, [r.key]: togglePermission(d[r.key], p.key, tick, view.permissions) }));
                                }}
                              />
                            ) : on ? (
                              <Check className="mx-auto h-4 w-4 text-green-600" aria-label={`${r.name} can`} />
                            ) : (
                              <Minus className="mx-auto h-4 w-4 text-gray-300 dark:text-gray-600" aria-label={`${r.name} can't`} />
                            )}
                          </td>
                        );
                      })
                    )}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {view.can_edit && !view.roles.every((r) => r.can_edit) && (
        <p className="text-xs text-gray-500">Only the account owner can change the Admin role.</p>
      )}
      {dirty && (
        <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary-blue/30 bg-blue-50 px-4 py-3 text-sm shadow-sm dark:border-blue-800 dark:bg-[#1c2333]">
          <span className="text-gray-800 dark:text-gray-100">
            Not saved yet: {changed.map((r) => r.name).join(", ")}.{" "}
            {affected ? `${people(affected)} will be affected.` : "Nobody has these roles yet."}
          </span>
          <span className="flex gap-2">
            <button className="rounded-lg px-3 py-2 text-gray-700 hover:bg-white/60 dark:text-gray-200 dark:hover:bg-gray-800" disabled={saving} onClick={() => setDrafts(toDrafts(view))}>
              Discard
            </button>
            <button className="rounded-lg bg-primary-blue px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50" disabled={saving} onClick={save}>
              {saving ? "Saving…" : "Save changes"}
            </button>
          </span>
        </div>
      )}
    </section>
  );
}
