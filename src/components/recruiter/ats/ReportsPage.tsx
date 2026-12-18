"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { atsApi } from "@/lib/atsApi";
import { orgApi } from "@/lib/orgApi";
import type { HiringReports, Stat } from "@/types/ats";
import { BTN_SECONDARY, CARD, errorMessage } from "./atsUi";
import Pager, { usePaged } from "./Pager";

const PERIODS: [number, string][] = [
  [30, "Last 30 days"],
  [90, "Last 90 days"],
  [180, "Last 6 months"],
  [365, "Last 12 months"],
];
const SELECT =
  "rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-800 dark:border-gray-600 dark:bg-[#282727] dark:text-gray-100";

const days = (v: number | null | undefined) => (v == null ? "–" : `${v} day${v === 1 ? "" : "s"}`);
const avgMedian = (s: Stat) => (s.count ? `${days(s.average)} average, ${days(s.median)} median` : "No data yet");

/** Hiring reports: time to hire, time in each stage, funnel, sources, interviewer load, departments. */
export default function ReportsPage({ jobs }: { jobs: { id: number; title: string }[] }) {
  const [period, setPeriod] = useState(90);
  const [jobId, setJobId] = useState<number | "">("");
  const [departmentId, setDepartmentId] = useState<number | "">("");
  const [departments, setDepartments] = useState<{ id: number; name: string }[]>([]);
  const [data, setData] = useState<HiringReports | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    orgApi
      .tree()
      .then((t) => setDepartments(t.units.filter((u) => u.kind === "department" && !u.archived).map((u) => ({ id: u.id, name: u.name }))))
      .catch(() => setDepartments([]));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await atsApi.reports({ days: period, job_id: jobId || undefined, department_id: departmentId || undefined }));
      setError(null);
    } catch (e) {
      setError(errorMessage(e, "Couldn't load the reports"));
    } finally {
      setLoading(false);
    }
  }, [period, jobId, departmentId]);

  useEffect(() => {
    load();
  }, [load]);

  const funnelMax = useMemo(() => Math.max(1, ...(data?.funnel.map((f) => f.count) ?? [1])), [data]);
  const stageMax = useMemo(() => Math.max(1, ...(data?.stage_times.map((s) => s.average ?? 0) ?? [1])), [data]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Hiring reports</h1>
          <p className="text-sm text-[#60768D] dark:text-gray-400">
            Applications received and hires made in the period{jobs.length ? ", for the jobs you can see" : ""}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Period" className={SELECT} value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
            {PERIODS.map(([d, label]) => (
              <option key={d} value={d}>
                {label}
              </option>
            ))}
          </select>
          <select aria-label="Job" className={SELECT} value={jobId} onChange={(e) => setJobId(e.target.value ? Number(e.target.value) : "")}>
            <option value="">All jobs</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </select>
          {departments.length > 0 && (
            <select aria-label="Department" className={SELECT} value={departmentId} onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">All departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}
          <button className={BTN_SECONDARY} onClick={load} disabled={loading} aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && !data && <div className={`${CARD} p-6 text-sm text-gray-600 dark:text-gray-300`}>{error}</div>}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Applications" value={String(data.applications)} />
            <Tile label="Hires" value={String(data.hires)} />
            <Tile label="Time to hire" value={days(data.time_to_hire.median)} sub={data.time_to_hire.count ? `median; average ${days(data.time_to_hire.average)}` : "no hires yet"} />
            <Tile label="Time to fill a job request" value={days(data.time_to_fill.median)} sub={data.time_to_fill.count ? `median of ${data.time_to_fill.count}` : "no requests filled yet"} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel title="Funnel" note="Of the applications received, how many reached each step (at any time).">
              {data.applications === 0 ? (
                <Empty />
              ) : (
                <ul className="space-y-2 px-4 py-3">
                  {data.funnel.map((f) => (
                    <li key={f.key} className="text-sm">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-gray-800 dark:text-gray-100">{f.label}</span>
                        <span className="tabular-nums text-gray-900 dark:text-gray-100">
                          {f.count}
                          {f.conversion != null && <span className="ml-2 text-xs text-[#60768D] dark:text-gray-400">{f.conversion}% of previous</span>}
                        </span>
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-gray-100 dark:bg-gray-800">
                        <div className="h-2 rounded-full bg-primary-blue" style={{ width: `${(100 * f.count) / funnelMax}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel title="Time in each stage" note="How long applications stayed in a stage before moving on.">
              {data.stage_times.length === 0 ? (
                <Empty />
              ) : (
                <ul className="space-y-2 px-4 py-3">
                  {data.stage_times.map((s) => (
                    <li key={s.stage} className="text-sm">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-gray-800 dark:text-gray-100">{s.stage}</span>
                        <span className="shrink-0 tabular-nums text-gray-900 dark:text-gray-100">
                          {days(s.average)}
                          <span className="ml-2 text-xs text-[#60768D] dark:text-gray-400">
                            median {days(s.median)}, {s.count} move{s.count === 1 ? "" : "s"}
                          </span>
                        </span>
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-gray-100 dark:bg-gray-800">
                        <div className="h-2 rounded-full bg-primary-blue" style={{ width: `${(100 * (s.average ?? 0)) / stageMax}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel title="Where applicants came from">
              <Table
                head={["Source", "Applications", "Hires", "Hire rate"]}
                rows={data.sources.map((s) => [s.label, s.applications, s.hires, s.hire_rate == null ? "–" : `${s.hire_rate}%`])}
              />
            </Panel>
            <Panel title="Time to hire by job" note={avgMedian(data.time_to_hire)}>
              <Table
                head={["Job", "Hires", "Average", "Median"]}
                rows={data.time_to_hire_by_job.map((j) => [j.title, j.count, days(j.average), days(j.median)])}
              />
            </Panel>
          </div>

          <Panel title="Interviewer load" note="Live interviews in the period. Scorecard time counts from the interview's end.">
            <Table
              head={["Interviewer", "Interviews", "Completed", "Cancelled", "Scorecards", "Owed", "Hours to scorecard"]}
              rows={data.interviewers.map((i) => [
                i.name,
                i.interviews,
                i.completed,
                i.cancelled,
                i.scorecards,
                i.owed,
                i.avg_hours_to_scorecard == null ? "–" : `${i.avg_hours_to_scorecard} h`,
              ])}
            />
          </Panel>

          {data.departments.length > 0 && (
            <Panel title="Departments" note="Open requests and openings are as of now; the rest are for the period.">
              <Table
                head={["Department", "Open jobs", "Applications", "Hires", "Open requests", "Openings left", "Filled", "Time to fill"]}
                rows={data.departments.map((d) => [
                  d.name,
                  d.open_jobs,
                  d.applications,
                  d.hires,
                  d.open_requests,
                  d.openings,
                  d.filled,
                  d.time_to_fill.count ? days(d.time_to_fill.median) : "–",
                ])}
              />
            </Panel>
          )}
        </>
      )}
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className={`${CARD} p-3`}>
      <p className="text-xs text-[#60768D] dark:text-gray-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-100">{value}</p>
      {sub && <p className="text-xs text-[#60768D] dark:text-gray-400">{sub}</p>}
    </div>
  );
}

function Panel({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div className={CARD}>
      <div className="border-b border-[#E1E8F1] px-4 py-3 dark:border-gray-700">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</h2>
        {note && <p className="text-xs text-[#60768D] dark:text-gray-400">{note}</p>}
      </div>
      {children}
    </div>
  );
}

function Empty() {
  return <p className="px-4 py-6 text-sm text-[#60768D] dark:text-gray-400">Nothing in this period yet.</p>;
}

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  const paged = usePaged(rows, 10, rows.length);
  if (rows.length === 0) return <Empty />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-[#60768D] dark:text-gray-400">
            {head.map((h, i) => (
              <th key={h} className={`px-4 py-2 font-medium ${i ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {paged.pageItems.map((r, ri) => (
            <tr key={ri} className="border-t border-[#E1E8F1] dark:border-gray-700">
              {r.map((c, i) => (
                <td key={i} className={`px-4 py-2 ${i ? "text-right tabular-nums" : "max-w-[260px] truncate"} text-gray-800 dark:text-gray-100`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <Pager {...paged} onPage={paged.setPage} noun="row" className="border-t border-[#E1E8F1] px-4 py-2 dark:border-gray-700" />
    </div>
  );
}
