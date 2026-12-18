"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { orgApi, type ApprovalChains, type ApprovalStep, type OrgTree } from "@/lib/orgApi";
import { useToast } from "@/context/ToastContext";
import { BTN_SECONDARY, CARD, errorMessage, shortDate } from "../ats/atsUi";
import ChainEditor from "./ChainEditor";
import { MUTED, describeSteps } from "./orgUi";

/** The company default approval chain and each department's own chain (if any). */
export default function ApprovalChainsPanel({
  chains, tree, onChange,
}: {
  chains: ApprovalChains;
  tree: OrgTree;
  onChange: (c: ApprovalChains) => void;
}) {
  const toast = useToast();
  // undefined = not editing; null = the company default; number = a department.
  const [editing, setEditing] = useState<number | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const canManage = !!tree.can_edit_approvals;

  const companyChain = chains.chains.find((c) => c.department_id === null);
  const defaultSteps = companyChain?.steps?.length ? companyChain.steps : chains.default_steps;
  const departments = tree.units.filter((u) => u.kind === "department").sort((a, b) => a.name.localeCompare(b.name));
  const ownChain = (id: number) => chains.chains.find((c) => c.department_id === id && c.steps.length > 0);

  const save = async (departmentId: number | null, steps: ApprovalStep[]) => {
    setSaving(true);
    try {
      onChange(await orgApi.saveChain(departmentId, steps));
      toast.success(steps.length ? "Approval chain saved" : "This department now uses the company default");
      setEditing(undefined);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the approval chain"));
    } finally {
      setSaving(false);
    }
  };

  const steps = (list: ApprovalStep[]) => (
    <ol className="mt-1 space-y-0.5 text-sm text-gray-700 dark:text-gray-300">
      {describeSteps(list, chains.roles, tree.people).map((line, i) => (
        <li key={i}>
          <span className="text-gray-500">{i + 1}.</span> {line}
        </li>
      ))}
    </ol>
  );

  const updated = (c?: { updated_by_name: string | null; updated_at: string | null }) =>
    c?.updated_at ? ` Updated ${shortDate(c.updated_at)}${c.updated_by_name ? ` by ${c.updated_by_name}` : ""}.` : "";

  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Approval chains</h3>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Who approves a job request, step by step. The chain is copied when a request is submitted; whoever raised a
          request approves their own step automatically.
        </p>
      </div>

      {editing === null ? (
        <ChainEditor
          title="Company default chain"
          initial={defaultSteps}
          roles={chains.roles}
          people={tree.people}
          saving={saving}
          onCancel={() => setEditing(undefined)}
          onSave={(s) => save(null, s)}
        />
      ) : (
        <div className={`${CARD} flex flex-wrap items-start justify-between gap-3 p-4`}>
          <div className="min-w-0">
            <p className="font-medium text-gray-900 dark:text-gray-100">Company default</p>
            <p className={MUTED}>
              Used by departments without their own chain, and by requests with no department.
              {companyChain ? updated(companyChain) : " Not set yet, so the department head approves."}
            </p>
            {steps(defaultSteps)}
          </div>
          {canManage && (
            <button className={BTN_SECONDARY} disabled={editing !== undefined} onClick={() => setEditing(null)}>
              <Pencil className="h-4 w-4" /> Edit
            </button>
          )}
        </div>
      )}

      {departments.length > 0 && (
        <ul className="space-y-2">
          {departments.map((d) => {
            const own = ownChain(d.id);
            if (editing === d.id) {
              return (
                <li key={d.id}>
                  <ChainEditor
                    title={`Approval chain for ${d.name}`}
                    initial={own?.steps ?? defaultSteps}
                    roles={chains.roles}
                    people={tree.people}
                    saving={saving}
                    onCancel={() => setEditing(undefined)}
                    onSave={(s) => save(d.id, s)}
                    onUseDefault={own ? () => save(d.id, []) : undefined}
                  />
                </li>
              );
            }
            return (
              <li key={d.id} className={`${CARD} flex flex-wrap items-start justify-between gap-3 p-4`}>
                <div className="min-w-0">
                  <p className="font-medium text-gray-900 dark:text-gray-100">{d.name}</p>
                  {own ? (
                    <>
                      <p className={MUTED}>Own chain.{updated(own)}</p>
                      {steps(own.steps)}
                    </>
                  ) : (
                    <p className={MUTED}>Uses the company default.</p>
                  )}
                </div>
                {canManage && (
                  <button className={BTN_SECONDARY} disabled={editing !== undefined} onClick={() => setEditing(d.id)}>
                    <Pencil className="h-4 w-4" /> {own ? "Edit" : "Set own chain"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
