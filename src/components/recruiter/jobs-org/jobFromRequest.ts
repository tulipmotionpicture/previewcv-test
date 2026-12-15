import type { JobFormState } from "@/components/recruiter/JobManagement";
import type { JobDraftFromRequest } from "@/lib/orgApi";
import type { JobOrgValue } from "./JobOrgFields";

const MAX_VACANCIES = 10000;

/** Years of experience on a request to the job form's level (entry 0-1, junior 1-3, mid 3-5, senior 5-10, lead 10+). */
export function experienceLevelFromYears(
  min: number | null,
  max: number | null,
): JobFormState["experience_level"] | null {
  const years = min ?? max;
  if (years == null || Number.isNaN(years)) return null;
  if (years < 1) return "entry";
  if (years < 3) return "junior";
  if (years < 5) return "mid";
  if (years < 10) return "senior";
  return "lead";
}

/** The city part of a free-text location ("Pune, Maharashtra, India" -> "Pune"). */
export const cityFromLocation = (location: string | null) =>
  (location || "").split(",")[0]?.trim() ?? "";

const list = (v?: string[] | null) => (v || []).map((x) => x.trim()).filter(Boolean).join(", ");

/** The job form with an approved job request's details filled in. */
export function applyJobDraft(prev: JobFormState, d: JobDraftFromRequest): JobFormState {
  const next: JobFormState = { ...prev };
  if (d.title) next.title = d.title;
  if (d.vacancies && d.vacancies >= 1 && d.vacancies <= MAX_VACANCIES) next.vacancies = String(Math.round(d.vacancies));
  if (d.salary_min != null || d.salary_max != null) {
    next.hide_salary = false;
    next.salary_min = d.salary_min != null ? String(Math.round(d.salary_min)) : "";
    next.salary_max = d.salary_max != null ? String(Math.round(d.salary_max)) : "";
  }
  if (d.salary_currency) next.salary_currency = d.salary_currency;
  if (d.salary_type) next.salary_type = d.salary_type;

  const j = d.job_details;
  if (j) {
    // The request was made with the same pickers as this form: copy the job across as it is.
    next.country = j.country || "";
    next.countryCode = j.country_code || "";
    next.state = j.state || "";
    next.stateCode = j.state_code || "";
    next.city = j.city || "";
    next.postal_code = j.postal_code || "";
    next.street_address = j.street_address || "";
    if (j.job_type) next.job_type = j.job_type;
    if (j.experience_level) next.experience_level = j.experience_level;
    else {
      const level = experienceLevelFromYears(d.experience_min, d.experience_max);
      if (level) next.experience_level = level;
    }
    next.is_remote = !!j.is_remote;
    next.is_confidential = !!j.is_confidential;
    next.description = j.description || d.description_html || "";
    next.responsibilities = j.responsibilities || "";
    next.requirements = j.requirements || "";
    next.required_skills = list(j.required_skills?.length ? j.required_skills : d.skills);
    next.preferred_skills = list(j.preferred_skills);
    next.categories = list(j.categories);
    return next;
  }

  // An older request without the job part: map what it has.
  const city = cityFromLocation(d.location);
  if (city) next.city = city;
  if (d.work_mode) next.is_remote = d.work_mode === "remote";
  if (d.employment_type) next.job_type = d.employment_type;
  const level = experienceLevelFromYears(d.experience_min, d.experience_max);
  if (level) next.experience_level = level;
  if (d.skills?.length) next.required_skills = d.skills.join(", ");
  if (d.description_html) next.description = d.description_html;
  return next;
}

export const jobDraftOrg = (d: JobDraftFromRequest): JobOrgValue => ({
  department_id: d.department_id,
  team_id: d.team_id,
  hiring_manager_member_id: d.hiring_manager_member_id,
});
