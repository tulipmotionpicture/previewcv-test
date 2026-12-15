import { api } from "@/lib/api";
import { atsApi } from "@/lib/atsApi";
import { errorMessage } from "./atsUi";

interface Toasts {
  success: (m: string) => void;
  error: (m: string) => void;
  info?: (m: string) => void;
}

/**
 * Zip the CVs of the given applicants (or everyone the plan lets you see), wait for
 * the background job, then open the download. Resolves when it's done or failed.
 */
export async function downloadCvs(jobId: number, applicationIds: number[] | undefined, toast: Toasts): Promise<void> {
  try {
    const task = await atsApi.downloadCvs(jobId, applicationIds);
    (toast.info ?? toast.success)(
      `Preparing ${task.resume_count} CV${task.resume_count === 1 ? "" : "s"}…` +
        (task.skipped_count ? ` ${task.skipped_count} without a downloadable CV were skipped.` : ""),
    );
    const started = Date.now();
    while (Date.now() - started < 5 * 60_000) {
      await new Promise((r) => setTimeout(r, 2000));
      const st = await api.getTaskStatus(task.task_id);
      if (st.status === "success" || st.status === "completed") {
        const url = st.file_url || st.result?.download_url;
        if (url) {
          window.open(url, "_blank", "noopener");
          toast.success("Your CV download is ready");
        } else {
          toast.error("The ZIP was made but no download link came back.");
        }
        return;
      }
      if (st.status === "failed" || st.status === "failure") {
        toast.error(st.error || "Couldn't prepare the CVs");
        return;
      }
    }
    toast.error("Preparing the CVs is taking long. Try again in a minute.");
  } catch (e) {
    toast.error(errorMessage(e, "Couldn't prepare the CVs"));
  }
}
