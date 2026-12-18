"use client";

import { useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { orgApi, type FinanceApproval, type FinanceApprover, type FinanceThreshold, type OrgTree } from "@/lib/orgApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, CARD, INPUT, errorMessage, shortDate } from "../ats/atsUi";
import { MUTED, personLabel } from "./orgUi";

const PERIOD_LABEL: Record<FinanceThreshold["period"], string> = { year: "a year", month: "a month", hour: "an hour" };

/** Finance approval: requests whose maximum salary is above a threshold get a final finance step. */
export default function FinanceApprovalPanel({ tree }: { tree: OrgTree }) {
  const toast = useToast();
  const canManage = !!tree.can_edit_finance;
  const [data, setData] = useState<FinanceApproval | null>(null);
  const [missing, setMissing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [approvers, setApprovers] = useState<FinanceApprover[]>([]);
  const [rows, setRows] = useState<{ currency: string; period: FinanceThreshold["period"]; amount: string }[]>([]);

  useEffect(() => {
    orgApi.finance().then(setData).catch(() => setMissing(true)); // older backend: hide the panel
  }, []);

  if (missing || !data) return null;

  const people = tree.people.filter((p) => p.status === "active");
  const nameOf = (a: FinanceApprover) =>
    a.type === "role" ? "Account owner" : (people.find((p) => p.member_id === a.id)?.name ?? "A former member");
  const on = data.approvers.length > 0 && data.thresholds.length > 0;

  const startEdit = () => {
    setApprovers(data.approvers);
    setRows(data.thresholds.length
      ? data.thresholds.map((t) => ({ currency: t.currency, period: t.period, amount: String(t.amount) }))
      : [{ currency: "", period: "year", amount: "" }]);
    setEditing(true);
  };

  const toggle = (a: FinanceApprover) => {
    const same = (x: FinanceApprover) => x.type === a.type && (x.type === "role" || (a.type === "member" && x.id === a.id));
    setApprovers((list) => (list.some(same) ? list.filter((x) => !same(x)) : [...list, a]));
  };

  const save = async () => {
    const thresholds = rows
      .filter((r) => r.currency.trim() || r.amount.trim())
      .map((r) => ({ currency: r.currency.trim().toUpperCase(), period: r.period, amount: Number(r.amount) }));
    if (thresholds.some((t) => t.currency.length !== 3 || !(t.amount > 0))) {
      toast.error("Each threshold needs a 3-letter currency (like INR or AED) and an amount above 0.");
      return;
    }
    if (thresholds.length && !approvers.length) {
      toast.error("Choose at least one finance approver.");
      return;
    }
    setSaving(true);
    try {
      setData(await orgApi.saveFinance(approvers, thresholds));
      toast.success(thresholds.length ? "Finance approval saved" : "Finance approval turned off");
      setEditing(false);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save finance approval"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Finance approval</h3>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          When a job request&apos;s maximum salary is above your threshold for its currency, finance approves last, after the
          chain above. Salaries are compared per year (a month counts 12 times, an hour 2,080).
        </p>
      </div>

      {!editing ? (
        <div className={`${CARD} flex flex-wrap items-start justify-between gap-3 p-4`}>
          <div className="min-w-0 text-sm text-gray-700 dark:text-gray-300">
            {on ? (
              <>
                <p>
                  <span className="font-medium text-gray-900 dark:text-gray-100">Approvers:</span>{" "}
                  {data.approvers.map(nameOf).join(", ")} (any one)
                </p>
                <ul className="mt-1 space-y-0.5">
                  {data.thresholds.map((t) => (
                    <li key={t.currency}>
                      Above {t.currency} {t.amount.toLocaleString()} {PERIOD_LABEL[t.period]}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p>Off: no finance step is added.</p>
            )}
            {data.updated_at && (
              <p className={`${MUTED} mt-1`}>
                Updated {shortDate(data.updated_at)}
                {data.updated_by_name ? ` by ${data.updated_by_name}` : ""}.
              </p>
            )}
          </div>
          {canManage && (
            <button className={BTN_SECONDARY} onClick={startEdit}>
              <Pencil className="h-4 w-4" /> {on ? "Edit" : "Set up"}
            </button>
          )}
        </div>
      ) : (
        <div className={`${CARD} space-y-4 p-4 text-sm`}>
          <fieldset>
            <legend className="font-medium text-gray-900 dark:text-gray-100">Finance approvers (any one can approve)</legend>
            <div className="mt-2 grid gap-1 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-gray-700 dark:text-gray-200">
                <input type="checkbox" checked={approvers.some((a) => a.type === "role")} onChange={() => toggle({ type: "role", key: "owner" })} />
                Account owner
              </label>
              {people.map((p) => (
                <label key={p.member_id} className="flex items-center gap-2 text-gray-700 dark:text-gray-200">
                  <input type="checkbox" checked={approvers.some((a) => a.type === "member" && a.id === p.member_id)}
                    onChange={() => toggle({ type: "member", id: p.member_id })} />
                  {personLabel(p)}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="font-medium text-gray-900 dark:text-gray-100">Thresholds (one per currency)</legend>
            {rows.map((r, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <span className="text-gray-600 dark:text-gray-300">Above</span>
                <input aria-label="Currency" className={`${INPUT} w-20 uppercase`} maxLength={3} placeholder="INR" value={r.currency}
                  onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, currency: e.target.value } : x)))} />
                <input aria-label="Amount" className={`${INPUT} w-36`} inputMode="decimal" placeholder="1500000" value={r.amount}
                  onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: e.target.value.replace(/[^0-9.]/g, "") } : x)))} />
                <select aria-label="Per" className={INPUT} value={r.period}
                  onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, period: e.target.value as FinanceThreshold["period"] } : x)))}>
                  <option value="year">a year</option>
                  <option value="month">a month</option>
                  <option value="hour">an hour</option>
                </select>
                <button className="rounded p-1 text-gray-400 hover:text-red-600" aria-label="Remove threshold"
                  onClick={() => setRows(rows.filter((_x, j) => j !== i))}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <button className="inline-flex items-center gap-1 text-primary-blue" onClick={() => setRows([...rows, { currency: "", period: "year", amount: "" }])}>
              <Plus className="h-4 w-4" /> Add a currency
            </button>
            <p className={MUTED}>Requests in a currency without a threshold don&apos;t get a finance step. Remove every threshold to turn this off.</p>
          </fieldset>

          <div className="flex gap-2">
            <button className={BTN_PRIMARY} disabled={saving} onClick={save}>Save</button>
            <button className={BTN_SECONDARY} disabled={saving} onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}
