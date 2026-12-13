"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import {
  REQUEST_STATUS, orgApi, requestsApi, type OrgTree, type RequisitionList, type RequisitionStatus,
} from "@/lib/orgApi";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import { BTN_PRIMARY, CARD, errorMessage, shortDate } from "../ats/atsUi";
import RequestDetail from "./RequestDetail";
import RequestForm from "./RequestForm";
import { PRIORITY_PILL, labelOf, PRIORITIES } from "./requestsUi";
import Pager, { usePaged } from "../ats/Pager";

type View = "all" | "awaiting" | "mine";
const VIEWS: { key: View; label: string }[] = [
  { key: "all", label: "All" },
  { key: "awaiting", label: "Waiting for me" },
  { key: "mine", label: "Mine" },
];
const FILTERS: (RequisitionStatus | "")[] = [
  "", "draft", "submitted", "changes_requested", "approved", "on_hold", "converted", "filled", "rejected", "cancelled",
];

/** Job requests: raise a request for a role, get it approved, and turn it into a job. */
export default function RequestsPage() {
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { actor, can } = useRecruiterAuth();
  const [view, setView] = useState<View>("all");
  const [filter, setFilter] = useState<RequisitionStatus | "">("");
  const [list, setList] = useState<RequisitionList | null>(null);
  const [tree, setTree] = useState<OrgTree | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    requestsApi
      .list({ view })
      .then(setList)
      .catch((e) => toast.error(errorMessage(e, "Couldn't load job requests")));
  }, [view, toast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    orgApi.tree().then(setTree).catch(() => setTree(null));
  }, []);

  useLiveUpdates((e) => e.t === "requisition", load);

  // Notification links: ?tab=requests&request=ID opens that request.
  const linked = Number(searchParams?.get("request")) || null;
  const handled = useRef<number | null>(null);
  useEffect(() => {
    if (linked && handled.current !== linked) {
      handled.current = linked;
      setOpen(linked);
    }
  }, [linked]);

  const close = useCallback(() => {
    setOpen(null);
    if (searchParams?.get("request")) {
      const q = new URLSearchParams(searchParams.toString());
      q.delete("request");
      handled.current = null;
      router.replace(`${pathname}?${q.toString()}`, { scroll: false });
    }
  }, [searchParams, router, pathname]);

  const anyDepartment = !actor || actor.type === "owner" || actor.job_scope === "all" || can("requisitions.manage")
    || !!list?.can_manage;

  const rows = (list?.requisitions || []).filter((r) => !filter || r.status === filter);
  const paged = usePaged(rows, 25, `${filter}|${view}`);
  const counts = list?.counts || {};
  const total = Object.values(counts).reduce((a, n) => a + n, 0);
  const filters = FILTERS.filter((f) => !f || counts[f] || f === filter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Job requests</h1>
          <p className="text-sm text-gray-500">
            Ask for a new hire, get it approved, and the recruiting team turns it into a job.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-gray-200 p-0.5 dark:border-gray-700">
            {VIEWS.map((v) => (
              <button
                key={v.key}
                onClick={() => {
                  setView(v.key);
                  setFilter("");
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${view === v.key
                  ? "bg-primary-blue text-white"
                  : "text-gray-600 dark:text-gray-300"}`}
              >
                {v.label}
                {v.key === "awaiting" && !!list?.awaiting_me && (
                  <span className={`rounded-full px-1.5 text-xs ${view === v.key
                    ? "bg-white/25 text-white"
                    : "bg-primary-blue text-white"}`}>
                    {list.awaiting_me}
                  </span>
                )}
              </button>
            ))}
          </div>
          {list?.can_create && (
            <button className={BTN_PRIMARY} onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> New request
            </button>
          )}
        </div>
      </div>

      {total > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {filters.map((f) => (
            <button
              key={f || "all"}
              onClick={() => setFilter(f)}
              className={`rounded-full border px-3 py-1 text-xs ${filter === f
                ? "border-primary-blue bg-primary-blue/10 text-primary-blue"
                : "border-gray-200 text-gray-600 dark:border-gray-700 dark:text-gray-300"}`}
            >
              {f ? REQUEST_STATUS[f].label : "All"} ({f ? counts[f] || 0 : total})
            </button>
          ))}
        </div>
      )}

      <div className={`${CARD} overflow-x-auto`}>
        {list === null ? (
          <p className="p-6 text-sm text-gray-500">Loading...</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-gray-500">
            {filter
              ? "No requests with this status."
              : view === "awaiting"
                ? "Nothing is waiting for your approval."
                : view === "mine"
                  ? "You haven't raised or been named on any requests."
                  : list.can_create
                    ? "No job requests yet. Choose New request to ask for a hire."
                    : "No job requests yet."}
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-700">
              <tr>
                <th className="px-4 py-2.5 font-medium">No.</th>
                <th className="px-4 py-2.5 font-medium">Role</th>
                <th className="px-4 py-2.5 font-medium">Department</th>
                <th className="px-4 py-2.5 font-medium">Openings</th>
                <th className="px-4 py-2.5 font-medium">Salary</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Waiting for</th>
                <th className="px-4 py-2.5 font-medium">Requested by</th>
                <th className="px-4 py-2.5 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody>
              {paged.pageItems.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => setOpen(r.id)}
                  className="cursor-pointer border-b border-gray-50 last:border-0 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-800/40"
                >
                  <td className="whitespace-nowrap px-4 py-3 text-gray-500">{r.number}</td>
                  <td className="px-4 py-3">
                    <span className="font-medium text-gray-900 dark:text-gray-100">{r.title}</span>
                    {(r.priority === "high" || r.priority === "urgent") && (
                      <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${PRIORITY_PILL[r.priority]}`}>
                        {labelOf(PRIORITIES, r.priority)}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-700 dark:text-gray-300">
                    {r.department || "-"}
                    {r.team && <span className="text-gray-500"> ({r.team})</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-700 dark:text-gray-300">
                    {r.status === "converted" || r.status === "filled" ? `${r.filled_count ?? 0}/${r.openings}` : r.openings}
                  </td>
                  <td className="px-4 py-3 text-gray-700 dark:text-gray-300">{r.salary || "-"}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${REQUEST_STATUS[r.status]?.pill || ""}`}>
                      {REQUEST_STATUS[r.status]?.label || r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-700 dark:text-gray-300">
                    {r.status === "submitted"
                      ? r.awaiting_me
                        ? <span className="font-medium text-primary-blue">You</span>
                        : r.awaiting.join(", ") || "-"
                      : "-"}
                  </td>
                  <td className="px-4 py-3 text-gray-700 dark:text-gray-300">{r.requested_by}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-gray-500">{shortDate(r.updated_at) || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pager {...paged} onPage={paged.setPage} noun="request" className="border-t border-gray-100 px-4 py-2 dark:border-gray-700" />
      </div>

      {creating && (
        <RequestForm
          tree={tree}
          anyDepartment={anyDepartment}
          defaultCurrency={list?.default_currency}
          onClose={() => setCreating(false)}
          onSaved={(r) => {
            setCreating(false);
            load();
            setOpen(r.id);
          }}
        />
      )}

      {open !== null && (
        <RequestDetail key={open} id={open} tree={tree} anyDepartment={anyDepartment} onClose={close} onChanged={load}
          onOpenRequest={(id) => setOpen(id)} />
      )}
    </div>
  );
}
