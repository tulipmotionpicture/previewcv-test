"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Archive, Building2, Pencil, Plus, Users } from "lucide-react";
import { orgApi, type ApprovalChains, type OrgTree, type OrgUnit, type UnitKind } from "@/lib/orgApi";
import { useToast } from "@/context/ToastContext";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { BTN_PRIMARY, BTN_SECONDARY, CARD, errorMessage } from "../ats/atsUi";
import ApprovalChainsPanel from "./ApprovalChainsPanel";
import FinanceApprovalPanel from "./FinanceApprovalPanel";
import MembersEditor from "./MembersEditor";
import UnitForm, { draftFromUnit, newDraft, type UnitDraft } from "./UnitForm";
import { KIND_LABEL, KIND_PILL, MUTED } from "./orgUi";

type Panel = { type: "unit"; draft: UnitDraft } | { type: "members"; unit: OrgUnit } | null;

const byName = (a: OrgUnit, b: OrgUnit) => a.name.localeCompare(b.name);
const ICON_BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-transparent px-2.5 py-1.5 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50 disabled:opacity-50";

/** Divisions > departments > teams, who belongs where, and the job request approval chains. */
export default function OrgPage() {
  const toast = useToast();
  const [tree, setTree] = useState<OrgTree | null>(null);
  const [chains, setChains] = useState<ApprovalChains | null>(null);
  const [failed, setFailed] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [archiving, setArchiving] = useState<OrgUnit | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    Promise.all([orgApi.tree(), orgApi.chains()])
      .then(([t, c]) => {
        setTree(t);
        setChains(c);
      })
      .catch((e) => {
        setFailed(true);
        toast.error(errorMessage(e, "Couldn't load the organisation"));
      });
  }, [toast]);

  useEffect(() => {
    load(); // once on mount
  }, []);

  // Changes return the tree without the viewer's own flags (can_manage etc.): keep those.
  const applyTree = (t: OrgTree) => {
    setTree((cur) => ({ ...cur, ...t, can_manage: cur?.can_manage, can_see_approvals: cur?.can_see_approvals, can_edit_approvals: cur?.can_edit_approvals, can_edit_finance: cur?.can_edit_finance, my_unit_ids: cur?.my_unit_ids, my_department_ids: cur?.my_department_ids }));
    setPanel(null);
    // Archiving or moving a department can change which chains apply.
    orgApi.chains().then(setChains).catch(() => undefined);
  };

  const archive = async () => {
    if (!archiving) return;
    setBusy(true);
    try {
      applyTree(await orgApi.archiveUnit(archiving.id));
      toast.success(`${archiving.name} archived`);
      setArchiving(null);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't archive it"));
    } finally {
      setBusy(false);
    }
  };

  if (!tree || !chains) {
    return (
      <div className="max-w-6xl p-4 md:p-8">
        {failed ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-600 dark:text-gray-400">Couldn&apos;t load the organisation.</p>
            <button className={BTN_SECONDARY} onClick={load}>Try again</button>
          </div>
        ) : (
          <p className="text-sm text-gray-500">Loading organisation...</p>
        )}
      </div>
    );
  }

  const canManage = !!tree.can_manage;
  const units = tree.units.filter((u) => !u.archived);
  const ids = new Set(units.map((u) => u.id));
  const childrenOf = (id: number, kind: UnitKind) => units.filter((u) => u.parent_id === id && u.kind === kind).sort(byName);
  const divisions = units.filter((u) => u.kind === "division").sort(byName);
  // Departments with no division (or whose division isn't in the list).
  const looseDepartments = units
    .filter((u) => u.kind === "department" && (u.parent_id === null || !ids.has(u.parent_id)))
    .sort(byName);
  const hasDepartments = units.some((u) => u.kind === "department");
  const ownChain = (id: number) => chains.chains.some((c) => c.department_id === id && c.steps.length > 0);

  const open = (draft: UnitDraft) => setPanel({ type: "unit", draft });
  const editorFor = (u: OrgUnit | null): ReactNode => {
    if (!panel) return null;
    if (panel.type === "members") {
      if (!u || panel.unit.id !== u.id) return null;
      return (
        <MembersEditor key={u.id} unit={u} people={tree.people} onCancel={() => setPanel(null)} onSaved={applyTree} />
      );
    }
    // Existing unit: under its row. New unit: under its parent, or at the top when it has none.
    const d = panel.draft;
    const here = d.id ? u?.id === d.id : u ? d.parent_id === u.id : d.parent_id === null || !ids.has(d.parent_id);
    if (!here) return null;
    return (
      <UnitForm
        key={`${d.id ?? "new"}-${d.kind}-${d.parent_id ?? ""}`}
        initial={d}
        units={units}
        people={tree.people}
        onCancel={() => setPanel(null)}
        onSaved={applyTree}
      />
    );
  };

  const row = (u: OrgUnit) => {
    const childKind: UnitKind | null = u.kind === "division" ? "department" : u.kind === "department" ? "team" : null;
    const kids = childKind ? childrenOf(u.id, childKind) : [];
    const editingThis = panel?.type === "unit" && panel.draft.id === u.id;
    return (
      <li key={u.id} className="space-y-2">
        {!editingThis && (
          <div className={`${CARD} flex flex-wrap items-start justify-between gap-3 px-4 py-3`}>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-gray-900 dark:text-gray-100">{u.name}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs ${KIND_PILL[u.kind]}`}>{KIND_LABEL[u.kind]}</span>
                {u.code && <span className="font-mono text-xs text-gray-500 dark:text-gray-400">{u.code}</span>}
              </div>
              <p className={`${MUTED} mt-0.5`}>
                {u.head_name ? `Head: ${u.head_name}` : "No head"}
                {" · "}
                {u.member_ids.length === 1 ? "1 member" : `${u.member_ids.length} members`}
                {u.kind === "department" && ` · ${ownChain(u.id) ? "Own approval chain" : "Default approval chain"}`}
              </p>
              {u.description && <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{u.description}</p>}
            </div>
            {canManage && (
              <div className="flex flex-wrap gap-1 sm:shrink-0">
                {childKind && (
                  <button className={ICON_BTN} onClick={() => open(newDraft(childKind, u.id))}>
                    <Plus className="h-4 w-4" /> {KIND_LABEL[childKind]}
                  </button>
                )}
                <button className={ICON_BTN} onClick={() => setPanel({ type: "members", unit: u })}>
                  <Users className="h-4 w-4" /> Members
                </button>
                <button className={ICON_BTN} title="Edit" aria-label={`Edit ${u.name}`} onClick={() => open(draftFromUnit(u))}>
                  <Pencil className="h-4 w-4" />
                </button>
                <button className={ICON_BTN} title="Archive" aria-label={`Archive ${u.name}`} onClick={() => setArchiving(u)}>
                  <Archive className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}
        {editorFor(u)}
        {kids.length > 0 && (
          <ul className="ml-3 space-y-2 border-l border-gray-200 pl-3 dark:border-gray-700 md:ml-5 md:pl-4">
            {kids.map(row)}
          </ul>
        )}
      </li>
    );
  };

  return (
    <div className="max-w-6xl space-y-8 p-4 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-semibold text-gray-900 dark:text-gray-100">
            Organisation
          </h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            Divisions (optional) group departments; teams sit under a department. People in a team belong to its
            department; &quot;My departments&quot; job access uses this.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <button className={BTN_SECONDARY} onClick={() => open(newDraft("division"))}>
              <Plus className="h-4 w-4" /> Division
            </button>
            <button className={BTN_PRIMARY} onClick={() => open(newDraft("department"))}>
              <Plus className="h-4 w-4" /> Department
            </button>
            <button
              className={BTN_SECONDARY}
              disabled={!hasDepartments}
              title={hasDepartments ? undefined : "Add a department first"}
              onClick={() => open(newDraft("team"))}
            >
              <Plus className="h-4 w-4" /> Team
            </button>
          </div>
        )}
      </div>

      <section className="space-y-2">
        {editorFor(null)}
        {units.length === 0 ? (
          <div className={`${CARD} p-6 text-sm text-gray-600 dark:text-gray-400`}>
            {canManage
              ? "No departments yet. Add your first department to group jobs, people and job requests."
              : "Your company hasn't set up departments yet."}
          </div>
        ) : (
          <ul className="space-y-2">
            {divisions.map(row)}
            {looseDepartments.map(row)}
          </ul>
        )}
      </section>

      {tree.can_see_approvals && (
        <>
          <ApprovalChainsPanel chains={chains} tree={tree} onChange={setChains} />
          <FinanceApprovalPanel tree={tree} />
        </>
      )}

      <ConfirmDialog
        isOpen={!!archiving}
        onClose={() => setArchiving(null)}
        onConfirm={archive}
        loading={busy}
        variant="danger"
        title={archiving ? `Archive ${archiving.name}?` : "Archive"}
        message="Jobs and requests keep it; its teams are archived; a division's departments move to the top."
        confirmText="Archive"
      />
    </div>
  );
}
