"use client";

import { useMemo, useState } from "react";
import { Sparkles, X } from "lucide-react";
import RichTextEditor from "@/components/ui/RichTextEditor";
import { JobSearch } from "@/components/masters";
import { CitySearch, CountrySearch, StateSearch } from "@/components/location";
import type { JobTitle } from "@/types/masters";
import type { JobContentVariant } from "@/types/api";
import {
  requestsApi, type ExperienceLevel, type JobDetails, type JobType, type OrgTree, type Requisition, type RequisitionInput,
} from "@/lib/orgApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "../ats/atsUi";
import { experienceLevelFromYears } from "../jobs-org/jobFromRequest";
import AiDraftDialog from "./AiDraftDialog";
import { CategoriesField, SkillsField } from "./ChipFields";
import {
  CURRENCIES, EXPERIENCE_LEVELS, JOB_TYPES, PRIORITIES, activePeople, departments, guessCurrency, isHtmlEmpty, periodFor,
  placeOf, teamsOf, textToHtml,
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
  // About the request
  department_id: number | null;
  team_id: number | null;
  openings: string;
  salary_min: string;
  salary_max: string;
  currency: string;
  salary_period: NonNullable<Requisition["salary_period"]>;
  reason: Requisition["reason"];
  replacing: string;
  target_start_date: string;
  priority: Requisition["priority"];
  hiring_manager_member_id: number | null;
  justification: string;
  // The job
  title: string;
  job_title_id: number | null;
  job_type: JobType | "";
  experience_level: ExperienceLevel | "";
  country: string;
  country_code: string;
  state: string;
  state_code: string;
  city: string;
  postal_code: string;
  street_address: string;
  is_remote: boolean;
  is_confidential: boolean;
  description: string;
  responsibilities: string;
  requirements: string;
  required_skills: string[];
  preferred_skills: string[];
  categories: string[];
}

/** The employment types a request's summary field takes. */
const REQUEST_TYPES = new Set<string>(["full_time", "part_time", "contract", "internship", "temporary"]);
const PERIOD_FROM_AI: Record<string, FormState["salary_period"]> = { yearly: "year", monthly: "month", hourly: "hour" };

const str = (n: number | null | undefined) => (n == null ? "" : String(n));
const num = (s: string) => (s.trim() === "" ? null : Number(s));
const html = (v: string) => (isHtmlEmpty(v) ? null : v);

/** The job part of the form: from job_details, or mapped from the older request fields. */
function initialJob(r: Requisition | null | undefined): Pick<FormState,
  "job_title_id" | "job_type" | "experience_level" | "country" | "country_code" | "state" | "state_code" | "city" |
  "postal_code" | "street_address" | "is_remote" | "is_confidential" | "description" | "responsibilities" |
  "requirements" | "required_skills" | "preferred_skills" | "categories"> {
  const d = r?.job_details;
  if (d) {
    return {
      job_title_id: d.job_title_id ?? null,
      job_type: d.job_type || "",
      experience_level: d.experience_level || "",
      country: d.country || "",
      country_code: d.country_code || "",
      state: d.state || "",
      state_code: d.state_code || "",
      city: d.city || "",
      postal_code: d.postal_code || "",
      street_address: d.street_address || "",
      is_remote: !!d.is_remote,
      is_confidential: !!d.is_confidential,
      description: d.description || "",
      responsibilities: d.responsibilities || "",
      requirements: d.requirements || "",
      required_skills: d.required_skills || [],
      preferred_skills: d.preferred_skills || [],
      categories: d.categories || [],
    };
  }
  // An older request: "Pune, Maharashtra, India" or "Dubai" -> city (and state / country when given).
  const parts = (r?.location || "").split(",").map((s) => s.trim()).filter(Boolean);
  return {
    job_title_id: null,
    job_type: r ? r.employment_type || "" : "full_time",
    experience_level: (r && experienceLevelFromYears(r.experience_min, r.experience_max)) || "",
    country: parts.length > 1 ? parts[parts.length - 1] : "",
    country_code: "",
    state: parts.length > 2 ? parts[1] : "",
    state_code: "",
    city: parts[0] || "",
    postal_code: "",
    street_address: "",
    is_remote: r?.work_mode === "remote",
    is_confidential: false,
    description: r?.jd_html || "",
    responsibilities: "",
    requirements: "",
    required_skills: r?.skills || [],
    preferred_skills: [],
    categories: [],
  };
}

function initial(r: Requisition | null | undefined, defaultDept: number | null, defaultCurrency?: string): FormState {
  const currency = r?.currency || defaultCurrency || guessCurrency();
  return {
    department_id: r ? r.department_id : defaultDept,
    team_id: r?.team_id ?? null,
    openings: String(r?.openings ?? 1),
    salary_min: str(r?.salary_min),
    salary_max: str(r?.salary_max),
    currency,
    salary_period: r?.salary_period || periodFor(currency),
    reason: r?.reason || "new",
    replacing: r?.replacing || "",
    target_start_date: r?.target_start_date?.slice(0, 10) || "",
    priority: r?.priority || "normal",
    hiring_manager_member_id: r?.hiring_manager_member_id ?? null,
    justification: r?.justification || "",
    title: r?.title || "",
    ...initialJob(r),
  };
}

/** Create or edit a job request. The job part matches the Create job form, so an approved request becomes the job. */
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
  const [busy, setBusy] = useState(false);
  const [ai, setAi] = useState(false);
  const people = useMemo(() => activePeople(tree), [tree]);
  const teams = useMemo(() => teamsOf(tree, form.department_id), [tree, form.department_id]);

  const isNew = !request;
  const canSubmit = isNew || request.status === "draft" || request.status === "changes_requested";

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const toInput = (): RequisitionInput | string => {
    const title = form.title.trim();
    if (title.length < 2) return "Add the job title.";
    const openings = Number(form.openings);
    if (!Number.isInteger(openings) || openings < 1 || openings > 500) return "Openings must be a whole number from 1 to 500.";
    const [smin, smax] = [num(form.salary_min), num(form.salary_max)];
    if (smin != null && smax != null && smin > smax) return "The salary range's minimum is above its maximum.";
    const hasSalary = smin != null || smax != null;
    const job_details: JobDetails = {
      job_title_id: form.job_title_id,
      country: form.country.trim() || null,
      country_code: form.country_code || null,
      state: form.state.trim() || null,
      state_code: form.state_code || null,
      city: form.city.trim() || null,
      postal_code: form.postal_code.trim().toUpperCase() || null,
      street_address: form.street_address.trim() || null,
      job_type: form.job_type || null,
      experience_level: form.experience_level || null,
      is_remote: form.is_remote,
      is_confidential: form.is_confidential,
      description: html(form.description),
      responsibilities: html(form.responsibilities),
      requirements: html(form.requirements),
      required_skills: form.required_skills,
      preferred_skills: form.preferred_skills,
      categories: form.categories,
    };
    // Work mode isn't on the form any more: it follows "Remote-friendly", keeping hybrid if it was set.
    const prevMode = request?.work_mode ?? null;
    const work_mode = form.is_remote ? (prevMode === "hybrid" ? "hybrid" : "remote") : prevMode === "remote" ? null : prevMode;
    return {
      title,
      department_id: form.department_id,
      team_id: form.team_id,
      openings,
      // Summary fields; the server derives them from job_details too.
      location: placeOf(job_details) || null,
      work_mode,
      employment_type: form.job_type && REQUEST_TYPES.has(form.job_type)
        ? (form.job_type as NonNullable<Requisition["employment_type"]>) : null,
      // Years aren't asked any more (Experience level is); keep what an older request had.
      experience_min: request?.experience_min ?? null,
      experience_max: request?.experience_max ?? null,
      salary_min: smin,
      salary_max: smax,
      // Kept without amounts too: the job made from the request uses the same currency and period.
      currency: form.currency || null,
      salary_period: form.salary_period || null,
      reason: form.reason,
      replacing: form.reason === "replacement" ? form.replacing.trim() || null : null,
      target_start_date: form.target_start_date || null,
      priority: form.priority,
      hiring_manager_member_id: form.hiring_manager_member_id,
      skills: form.required_skills.slice(0, 40),
      justification: form.justification.trim() || null,
      jd_html: job_details.description,
      job_details,
    };
  };

  /** What's still missing before it can go for approval (Create job needs these). */
  const missingForApproval = (): string | null => {
    if (!form.department_id) return "Pick the department this request is for.";
    if (!form.job_type) return "Pick the job type.";
    if (!form.experience_level) return "Pick the experience level.";
    if (!form.country.trim()) return "Add the country.";
    if (!form.state.trim()) return "Add the state or region.";
    if (!form.city.trim()) return "Add the city.";
    if (isHtmlEmpty(form.description)) return "Add the job description.";
    if (isHtmlEmpty(form.responsibilities)) return "Add the responsibilities.";
    if (isHtmlEmpty(form.requirements)) return "Add the requirements.";
    if (!form.required_skills.length) return "Add at least one required skill.";
    if (!form.preferred_skills.length) return "Add at least one preferred skill.";
    if (!form.categories.length) return "Add at least one category or keyword.";
    return null;
  };

  const save = async (submit: boolean) => {
    const input = toInput();
    if (typeof input === "string") return toast.error(input);
    if (submit) {
      const missing = missingForApproval();
      if (missing) return toast.error(missing);
    }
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

  const openAi = () => {
    const missing = form.title.trim().length < 2 ? "Add the job title first."
      : !form.job_type ? "Pick the job type first."
        : !form.experience_level ? "Pick the experience level first."
          : null;
    if (missing) toast.error(missing);
    else setAi(true);
  };

  const applyVariant = (v: JobContentVariant) => {
    const hasText = [form.description, form.responsibilities, form.requirements].some((x) => !isHtmlEmpty(x));
    if (hasText && !window.confirm("Replace the description, responsibilities, requirements, skills and categories with this draft?")) return;
    setForm((f) => {
      const next: FormState = {
        ...f,
        description: textToHtml(v.description),
        responsibilities: textToHtml(v.responsibilities),
        requirements: textToHtml(v.requirements),
        required_skills: (v.required_skills || []).slice(0, 60),
        preferred_skills: (v.preferred_skills || []).slice(0, 60),
        categories: (v.categories || []).slice(0, 30),
      };
      // The draft's salary only fills an empty range.
      const period = PERIOD_FROM_AI[v.salary_type || "yearly"];
      if (!f.salary_min.trim() && !f.salary_max.trim() && period && (v.salary_min != null || v.salary_max != null)) {
        next.salary_min = str(v.salary_min != null ? Math.round(v.salary_min) : null);
        next.salary_max = str(v.salary_max != null ? Math.round(v.salary_max) : null);
        next.currency = v.salary_currency || f.currency;
        next.salary_period = period;
      }
      return next;
    });
    setAi(false);
    toast.success("Draft added. Check it before saving.");
  };

  const field = (label: string, el: React.ReactNode, hint?: string, className = "") => (
    <label className={`block text-sm ${className}`}>
      <span className="text-gray-600 dark:text-gray-300">{label}</span>
      <div className="mt-1">{el}</div>
      {hint && <span className="mt-0.5 block text-xs text-gray-400">{hint}</span>}
    </label>
  );

  // A wrapper that isn't a <label>, for fields with their own popups or several inputs.
  const group = (label: string, el: React.ReactNode, hint?: string, className = "") => (
    <div className={`text-sm ${className}`}>
      <span className="text-gray-600 dark:text-gray-300">{label}</span>
      <div className="mt-1">{el}</div>
      {hint && <span className="mt-0.5 block text-xs text-gray-400">{hint}</span>}
    </div>
  );

  const select = <T extends string>(value: T | null, options: { value: T; label: string }[], onChange: (v: T | null) => void,
    empty?: string) => (
    <select className={`${INPUT} w-full`} value={value ?? ""} onChange={(e) => onChange((e.target.value || null) as T | null)}>
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );

  type SearchInput = {
    value: string;
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onFocus: () => void;
    onBlur: () => void;
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  };
  // The input the master-data pickers (job title, country, state, city) render, in this form's style.
  const searchInput = (p: SearchInput, placeholder: string, maxLength: number) => (
    <input type="text" className={`${INPUT} w-full`} placeholder={placeholder} maxLength={maxLength} value={p.value}
      onChange={p.onChange} onFocus={p.onFocus} onBlur={p.onBlur} onKeyDown={p.onKeyDown} />
  );

  const heading = (title: string, text: string) => (
    <div className="border-b border-gray-100 pb-2 dark:border-gray-700">
      <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
      <p className="text-xs text-gray-500">{text}</p>
    </div>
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

        <div className="flex-1 space-y-8 overflow-y-auto p-5">
          {request && (request.status === "approved" || request.status === "on_hold") && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
              {request.status === "approved"
                ? "This request is approved. Changing the openings or salary sends it back for approval."
                : "This request is on hold."}
            </p>
          )}

          <section className="space-y-4">
            {heading("About the request", "For the approvers. This part isn't shown on the job post.")}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {field("Department *", (
                <select className={`${INPUT} w-full`} value={form.department_id ?? ""}
                  onChange={(e) => setForm((f) => ({ ...f, department_id: Number(e.target.value) || null, team_id: null }))}>
                  <option value="">Pick a department</option>
                  {deptChoices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              ), allDepts.length === 0 ? "Add departments under Organisation first." : undefined)}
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
              {field("Priority", select(form.priority, PRIORITIES, (v) => set("priority", v || "normal")))}
              {field("Hiring manager", (
                <select className={`${INPUT} w-full`} value={form.hiring_manager_member_id ?? ""}
                  onChange={(e) => set("hiring_manager_member_id", Number(e.target.value) || null)}>
                  <option value="">Not set</option>
                  {people.map((p) => <option key={p.member_id} value={p.member_id}>{p.name}</option>)}
                </select>
              ))}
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

            {field("Why is this role needed?", (
              <textarea rows={3} maxLength={5000} className={`${INPUT} w-full`} value={form.justification}
                placeholder="Business reason, budget, what happens if it isn't filled"
                onChange={(e) => set("justification", e.target.value)} />
            ))}
          </section>

          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div className="min-w-0 flex-1">
                {heading("The job", "This becomes the job post once the request is approved. Fields marked * are needed to send it for approval.")}
              </div>
              <button type="button" className={BTN_SECONDARY} onClick={openAi}>
                <Sparkles className="h-4 w-4" /> Draft with AI
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {group("Job title *", (
                <JobSearch
                  title={form.title}
                  onChange={(val: JobTitle | null) =>
                    setForm((f) => ({ ...f, title: val?.title || "", job_title_id: val && val.id > 0 ? val.id : null }))}
                  renderInput={(p) => searchInput(p, "e.g. Senior Accountant", 255)}
                />
              ), undefined, "sm:col-span-2 lg:col-span-1")}
              {field("Job type *", select(form.job_type || null, JOB_TYPES, (v) => set("job_type", v || ""), "Select job type"))}
              {field("Experience level *", select(form.experience_level || null, EXPERIENCE_LEVELS,
                (v) => set("experience_level", v || ""), "Select experience level"))}

              {group("Country *", (
                <CountrySearch
                  country={form.country}
                  onChange={(c) => setForm((f) => ({
                    ...f, country: c?.name || "", country_code: c?.code || "", state: "", state_code: "", city: "", postal_code: "",
                  }))}
                  renderInput={(p) => searchInput(p, "e.g. United Arab Emirates", 100)}
                />
              ))}
              {group("State/Region *", (
                <StateSearch
                  state={form.state}
                  countryCode={form.country_code}
                  onChange={(s) => setForm((f) => ({ ...f, state: s?.name || "", state_code: s?.code || "", city: "" }))}
                  renderInput={(p) => searchInput(p, "e.g. Dubai", 100)}
                />
              ))}
              {group("City *", (
                <CitySearch
                  city={form.city}
                  countryCode={form.country_code}
                  stateCode={form.state_code}
                  onChange={(c) => set("city", c?.name || "")}
                  renderInput={(p) => searchInput(p, "e.g. Dubai", 100)}
                />
              ))}
              {field("Postal code (optional)", (
                <input className={`${INPUT} w-full`} maxLength={20} value={form.postal_code} autoComplete="postal-code"
                  onChange={(e) => set("postal_code", e.target.value)} />
              ))}
              {field("Street address (optional)", (
                <input className={`${INPUT} w-full`} maxLength={255} value={form.street_address} autoComplete="street-address"
                  placeholder="e.g. 12 MG Road, 2nd Floor" onChange={(e) => set("street_address", e.target.value)} />
              ), undefined, "sm:col-span-2 lg:col-span-2")}
            </div>

            <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
              <input type="checkbox" className="h-4 w-4 rounded border-gray-300" checked={form.is_remote}
                onChange={(e) => set("is_remote", e.target.checked)} />
              Remote-friendly
            </label>

            {group("Description *", (
              <RichTextEditor value={form.description} onChange={(v) => set("description", v)} noImages
                placeholder="What the role is about: the team, the mission, what makes it interesting." />
            ))}
            {group("Responsibilities *", (
              <RichTextEditor value={form.responsibilities} onChange={(v) => set("responsibilities", v)} noImages
                placeholder="What the person will do day to day." />
            ))}
            {group("Requirements *", (
              <RichTextEditor value={form.requirements} onChange={(v) => set("requirements", v)} noImages
                placeholder="Experience, background or qualifications they must have." />
            ))}

            <div className="grid gap-3 lg:grid-cols-2">
              {group("Required skills *", (
                <SkillsField value={form.required_skills} onChange={(v) => set("required_skills", v)}
                  placeholder="Add a required skill (e.g. Excel) and press Enter" />
              ), "Pick from the list, or press Enter to add your own.")}
              {group("Preferred skills *", (
                <SkillsField value={form.preferred_skills} onChange={(v) => set("preferred_skills", v)}
                  placeholder="Add a preferred skill and press Enter" />
              ))}
            </div>

            {group("Categories/Keywords *", (
              <CategoriesField value={form.categories} onChange={(v) => set("categories", v)}
                placeholder="Add category and press Enter" />
            ))}
          </section>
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

      {ai && form.job_type && form.experience_level && (
        <AiDraftDialog
          input={{
            title: form.title,
            jobType: form.job_type,
            experienceLevel: form.experience_level,
            isRemote: form.is_remote,
            currency: form.currency,
            justification: form.justification,
            requiredSkills: form.required_skills,
          }}
          onClose={() => setAi(false)}
          onPick={applyVariant}
        />
      )}
    </div>
  );
}
