"use client";

import { useMemo, useState } from "react";
import { Sparkles, X } from "lucide-react";
import RichTextEditor from "@/components/ui/RichTextEditor";
import { requestsApi, type OrgTree, type Requisition, type RequisitionInput } from "@/lib/orgApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "../ats/atsUi";
import AiDraftDialog from "./AiDraftDialog";
import {
  CURRENCIES, EMPLOYMENT_TYPES, PRIORITIES, WORK_MODES, activePeople, departments, guessCurrency, periodFor, teamsOf,
} from "./requestsUi";

interface Props {
  tree: OrgTree | null;
  /** The request being edited; none for a new one. */
  request?: Requisition | null;
  /** Can pick any department (owner, all-jobs scope or can manage requests). */
  anyDepartment: boolean;
  /** The company's currency, for a new request. */
  defaultCurrency?: string;
  onClose: () => void;
  onSaved: (r: Requisition) => void;
}

interface FormState {
  title: string;
  department_id: number | null;
  team_id: number | null;
  openings: string;
  location: string;
  work_mode: Requisition["work_mode"];
  employment_type: Requisition["employment_type"];
  experience_min: string;
  experience_max: string;
  salary_min: string;
  salary_max: string;
  currency: string;
  salary_period: NonNullable<Requisition["salary_period"]>;
  reason: Requisition["reason"];
  replacing: string;
  target_start_date: string;
  priority: Requisition["priority"];
  hiring_manager_member_id: number | null;
  skills: string[];
  justification: string;
  jd_html: string;
}

const str = (n: number | null | undefined) => (n == null ? "" : String(n));
const num = (s: string) => (s.trim() === "" ? null : Number(s));

function initial(r: Requisition | null | undefined, defaultDept: number | null, defaultCurrency?: string): FormState {
  const currency = r?.currency || defaultCurrency || guessCurrency();
  return {
    title: r?.title || "",
    department_id: r ? r.department_id : defaultDept,
    team_id: r?.team_id ?? null,
    openings: String(r?.openings ?? 1),
    location: r?.location || "",
    work_mode: r?.work_mode ?? null,
    employment_type: r ? r.employment_type : "full_time",
    experience_min: str(r?.experience_min),
    experience_max: str(r?.experience_max),
    salary_min: str(r?.salary_min),
    salary_max: str(r?.salary_max),
    currency,
    salary_period: r?.salary_period || periodFor(currency),
    reason: r?.reason || "new",
    replacing: r?.replacing || "",
    target_start_date: r?.target_start_date?.slice(0, 10) || "",
    priority: r?.priority || "normal",
    hiring_manager_member_id: r?.hiring_manager_member_id ?? null,
    skills: r?.skills || [],
    justification: r?.justification || "",
    jd_html: r?.jd_html || "",
  };
}

/** Create or edit a job request. */
export default function RequestForm({ tree, request, anyDepartment, defaultCurrency, onClose, onSaved }: Props) {
  const toast = useToast();
  const allDepts = useMemo(() => departments(tree), [tree]);
  const deptChoices = useMemo(() => {
    const mine = tree?.my_department_ids || [];
    const limited = !anyDepartment && mine.length ? allDepts.filter((d) => mine.includes(d.id)) : allDepts;
    // Keep the request's current department even if it's not one of mine.
    const current = request?.department_id;
    if (current && !limited.some((d) => d.id === current)) {
      const u = tree?.units.find((x) => x.id === current);
      if (u) return [...limited, u];
    }
    return limited;
  }, [allDepts, anyDepartment, request, tree]);
  const [form, setForm] = useState<FormState>(() =>
    initial(request, deptChoices.length === 1 ? deptChoices[0].id : null, defaultCurrency));
  const [skillInput, setSkillInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [ai, setAi] = useState(false);
  const people = useMemo(() => activePeople(tree), [tree]);
  const teams = useMemo(() => teamsOf(tree, form.department_id), [tree, form.department_id]);

  const isNew = !request;
  const canSubmit = isNew || request.status === "draft" || request.status === "changes_requested";

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const addSkills = (text: string) => {
    const parts = text.split(",").map((s) => s.trim().slice(0, 60)).filter(Boolean);
    if (!parts.length) return;
    setForm((f) => {
      const have = new Set(f.skills.map((s) => s.toLowerCase()));
      const next = [...f.skills];
      for (const p of parts) {
        if (!have.has(p.toLowerCase()) && next.length < 40) {
          have.add(p.toLowerCase());
          next.push(p);
        }
      }
      return { ...f, skills: next };
    });
    setSkillInput("");
  };

  const toInput = (): RequisitionInput | string => {
    if (form.title.trim().length < 2) return "Add a title for the role.";
    const openings = Number(form.openings);
    if (!Number.isInteger(openings) || openings < 1 || openings > 500) return "Openings must be a whole number from 1 to 500.";
    const [emin, emax, smin, smax] = [num(form.experience_min), num(form.experience_max), num(form.salary_min), num(form.salary_max)];
    if (emin != null && emax != null && emin > emax) return "The experience range's minimum is above its maximum.";
    if (smin != null && smax != null && smin > smax) return "The salary range's minimum is above its maximum.";
    const hasSalary = smin != null || smax != null;
    return {
      title: form.title.trim(),
      department_id: form.department_id,
      team_id: form.team_id,
      openings,
      location: form.location.trim() || null,
      work_mode: form.work_mode,
      employment_type: form.employment_type,
      experience_min: emin,
      experience_max: emax,
      salary_min: smin,
      salary_max: smax,
      currency: hasSalary ? form.currency : null,
      salary_period: hasSalary ? form.salary_period : null,
      reason: form.reason,
      replacing: form.reason === "replacement" ? form.replacing.trim() || null : null,
      target_start_date: form.target_start_date || null,
      priority: form.priority,
      hiring_manager_member_id: form.hiring_manager_member_id,
      skills: form.skills,
      justification: form.justification.trim() || null,
      jd_html: form.jd_html.replace(/<p><\/p>/g, "").trim() ? form.jd_html : null,
    };
  };

  const save = async (submit: boolean) => {
    const input = toInput();
    if (typeof input === "string") return toast.error(input);
    if (submit && !input.department_id) return toast.error("Pick the department this request is for.");
    setBusy(true);
    try {
      let r = request ? await requestsApi.update(request.id, input) : await requestsApi.create(input);
      if (submit) {
        try {
          r = await requestsApi.submit(r.id);
        } catch (e) {
          toast.error(errorMessage(e, "Saved, but couldn't send it for approval"));
          onSaved(r);
          return;
        }
      }
      toast.success(
        submit ? (r.status === "approved" ? "Approved" : "Sent for approval")
          : request?.status === "approved" && r.status === "submitted"
            ? "Saved. The openings or salary changed, so it needs approval again."
            : "Saved",
      );
      onSaved(r);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the request"));
    } finally {
      setBusy(false);
    }
  };

  const field = (label: string, el: React.ReactNode, hint?: string, className = "") => (
    <label className={`block text-sm ${className}`}>
      <span className="text-gray-600 dark:text-gray-300">{label}</span>
      <div className="mt-1">{el}</div>
      {hint && <span className="mt-0.5 block text-xs text-gray-400">{hint}</span>}
    </label>
  );

  const select = <T extends string>(value: T | null, options: { value: T; label: string }[], onChange: (v: T | null) => void,
    empty?: string) => (
    <select className={`${INPUT} w-full`} value={value ?? ""} onChange={(e) => onChange((e.target.value || null) as T | null)}>
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-2 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="request-form-title">
      <div className="flex max-h-[95vh] w-full max-w-5xl flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727]">
        <div className="flex items-start justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-700">
          <div>
            <h2 id="request-form-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">
              {isNew ? "New job request" : `Edit ${request.number}`}
            </h2>
            <p className="text-sm text-gray-500">
              {isNew ? "Describe the role you need. Save it as a draft or send it for approval." : request.title}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {request && (request.status === "approved" || request.status === "on_hold") && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
              {request.status === "approved"
                ? "This request is approved. Changing the openings or salary sends it back for approval."
                : "This request is on hold."}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {field("Job title", (
              <input className={`${INPUT} w-full`} maxLength={255} value={form.title} placeholder="e.g. Senior Accountant"
                onChange={(e) => set("title", e.target.value)} />
            ), undefined, "sm:col-span-2 lg:col-span-1")}
            {field("Department", (
              <select className={`${INPUT} w-full`} value={form.department_id ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, department_id: Number(e.target.value) || null, team_id: null }))}>
                <option value="">Pick a department</option>
                {deptChoices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            ), allDepts.length === 0 ? "Add departments under Organisation first." : "Needed before you send it for approval.")}
            {field("Team", (
              <select className={`${INPUT} w-full`} value={form.team_id ?? ""} disabled={!teams.length}
                onChange={(e) => set("team_id", Number(e.target.value) || null)}>
                <option value="">{teams.length ? "No team" : "No teams in this department"}</option>
                {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            ))}
            {field("Openings", (
              <input type="number" min={1} max={500} className={`${INPUT} w-full`} value={form.openings}
                onChange={(e) => set("openings", e.target.value)} />
            ))}
            {field("Location", (
              <input className={`${INPUT} w-full`} maxLength={255} value={form.location} placeholder="e.g. Dubai"
                onChange={(e) => set("location", e.target.value)} />
            ))}
            {field("Work mode", select(form.work_mode, WORK_MODES, (v) => set("work_mode", v), "Not set"))}
            {field("Employment type", select(form.employment_type, EMPLOYMENT_TYPES, (v) => set("employment_type", v), "Not set"))}
            {field("Experience (years)", (
              <div className="flex items-center gap-2">
                <input type="number" min={0} max={60} className={`${INPUT} w-full`} placeholder="Min" value={form.experience_min}
                  onChange={(e) => set("experience_min", e.target.value)} />
                <span className="text-gray-400">to</span>
                <input type="number" min={0} max={60} className={`${INPUT} w-full`} placeholder="Max" value={form.experience_max}
                  onChange={(e) => set("experience_max", e.target.value)} />
              </div>
            ))}
            {field("Priority", select(form.priority, PRIORITIES, (v) => set("priority", v || "normal")))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_110px_140px]">
            {field("Salary from", (
              <input type="number" min={0} className={`${INPUT} w-full`} value={form.salary_min}
                onChange={(e) => set("salary_min", e.target.value)} />
            ))}
            {field("Salary to", (
              <input type="number" min={0} className={`${INPUT} w-full`} value={form.salary_max}
                onChange={(e) => set("salary_max", e.target.value)} />
            ))}
            {field("Currency", (
              <select className={`${INPUT} w-full`} value={form.currency}
                onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value, salary_period: periodFor(e.target.value) }))}>
                {Array.from(new Set([form.currency, ...CURRENCIES])).map((c) => <option key={c}>{c}</option>)}
              </select>
            ))}
            {field("Paid", (
              <select className={`${INPUT} w-full`} value={form.salary_period}
                onChange={(e) => set("salary_period", e.target.value as FormState["salary_period"])}>
                <option value="year">Per year</option>
                <option value="month">Per month</option>
                <option value="hour">Per hour</option>
              </select>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {field("Reason", select(form.reason, [
              { value: "new", label: "New role" },
              { value: "replacement", label: "Replacement" },
            ], (v) => set("reason", v || "new")))}
            {form.reason === "replacement" && field("Replacing whom", (
              <input className={`${INPUT} w-full`} maxLength={255} value={form.replacing} placeholder="Name of the person leaving"
                onChange={(e) => set("replacing", e.target.value)} />
            ))}
            {field("Target start date", (
              <input type="date" className={`${INPUT} w-full`} value={form.target_start_date}
                onChange={(e) => set("target_start_date", e.target.value)} />
            ))}
            {field("Hiring manager", (
              <select className={`${INPUT} w-full`} value={form.hiring_manager_member_id ?? ""}
                onChange={(e) => set("hiring_manager_member_id", Number(e.target.value) || null)}>
                <option value="">Not set</option>
                {people.map((p) => <option key={p.member_id} value={p.member_id}>{p.name}</option>)}
              </select>
            ))}
          </div>

          <div className="text-sm">
            <span className="text-gray-600 dark:text-gray-300">Skills</span>
            <div className={`${INPUT} mt-1 flex flex-wrap items-center gap-1.5`}>
              {form.skills.map((s) => (
                <span key={s} className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                  {s}
                  <button type="button" aria-label={`Remove ${s}`} onClick={() => set("skills", form.skills.filter((x) => x !== s))}>
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <input className="min-w-[10rem] flex-1 bg-transparent text-sm outline-none" value={skillInput}
                placeholder={form.skills.length ? "" : "Type a skill and press Enter"}
                onChange={(e) => (e.target.value.includes(",") ? addSkills(e.target.value) : setSkillInput(e.target.value))}
                onBlur={() => addSkills(skillInput)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSkills(skillInput);
                  } else if (e.key === "Backspace" && !skillInput && form.skills.length) {
                    set("skills", form.skills.slice(0, -1));
                  }
                }} />
            </div>
          </div>

          {field("Why is this role needed?", (
            <textarea rows={3} maxLength={5000} className={`${INPUT} w-full`} value={form.justification}
              placeholder="Business reason, budget, what happens if it isn't filled"
              onChange={(e) => set("justification", e.target.value)} />
          ))}

          <div className="text-sm">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <span className="text-gray-600 dark:text-gray-300">Draft job description</span>
              <button type="button" className={BTN_SECONDARY}
                onClick={() => (form.title.trim().length < 2 ? toast.error("Add the job title first.") : setAi(true))}>
                <Sparkles className="h-4 w-4" /> Draft with AI
              </button>
            </div>
            <RichTextEditor value={form.jd_html} onChange={(v) => set("jd_html", v)} noImages
              placeholder="What the person will do and what they need. The recruiter can polish it when creating the job." />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 px-5 py-3 dark:border-gray-700">
          <button className={BTN_SECONDARY} onClick={onClose} disabled={busy}>Cancel</button>
          <button className={canSubmit ? BTN_SECONDARY : BTN_PRIMARY} disabled={busy} onClick={() => save(false)}>
            {canSubmit ? "Save as draft" : "Save"}
          </button>
          {canSubmit && (
            <button className={BTN_PRIMARY} disabled={busy} onClick={() => save(true)}>Save and send for approval</button>
          )}
        </div>
      </div>

      {ai && (
        <AiDraftDialog
          input={{
            title: form.title,
            employmentType: form.employment_type,
            experienceMin: num(form.experience_min),
            workMode: form.work_mode,
            currency: form.currency,
            skills: form.skills,
            justification: form.justification,
          }}
          onClose={() => setAi(false)}
          onPick={(html, skills) => {
            if (form.jd_html.replace(/<[^>]+>/g, "").trim() && !window.confirm("Replace the current description with this draft?")) return;
            setForm((f) => ({ ...f, jd_html: html, skills: f.skills.length ? f.skills : skills.slice(0, 40) }));
            setAi(false);
          }}
        />
      )}
    </div>
  );
}
