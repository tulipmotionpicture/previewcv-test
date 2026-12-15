"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import TeamNotesPanel from "@/components/recruiter/TeamNotesPanel";

interface Props {
  jobId: number;
  jobTitle: string;
  onClose: () => void;
}

/** Right-side panel with the team's discussion about one job (job team notes). */
export default function JobDiscussionDrawer({ jobId, jobTitle, onClose }: Props) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 z-[60] flex justify-end" role="dialog" aria-modal="true" aria-label="Job discussion">
      <button className="absolute inset-0 bg-black/30" aria-label="Close" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-lg flex-col bg-white shadow-2xl dark:bg-[#1f1e1e]">
        <div className="flex items-start gap-3 border-b border-gray-100 p-5 dark:border-gray-700">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Discussion</h2>
            {jobTitle && <p className="truncate text-sm text-[#60768D] dark:text-gray-400">{jobTitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          <TeamNotesPanel key={jobId} targetType="job" targetId={jobId} />
        </div>
      </aside>
    </div>
  );
}
