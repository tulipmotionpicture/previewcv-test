"use client";

import { useEffect, useRef, useState } from "react";
import { MailPlus } from "lucide-react";
import type { JobInvitation } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { BTN_SECONDARY, shortDate } from "./atsUi";

/** Who was invited to this job, and whether they've applied yet. Hidden when nobody was. */
export default function InvitationsButton({ jobId }: { jobId: number }) {
  const [items, setItems] = useState<JobInvitation[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    atsApi.invitations(jobId).then(setItems).catch(() => setItems([]));
  }, [jobId]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  if (!items.length) return null;
  const applied = items.filter((i) => i.application_id).length;
  return (
    <div className="relative" ref={box}>
      <button className={BTN_SECONDARY} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <MailPlus className="h-4 w-4" /> Invited {items.length}
        {applied ? ` · ${applied} applied` : ""}
      </button>
      {open && (
        <div className="absolute right-0 z-[55] mt-1 w-80 rounded-xl border border-[#E1E8F1] bg-white p-2 shadow-lg dark:border-gray-700 dark:bg-[#282727]">
          <ul className="max-h-72 divide-y divide-gray-100 overflow-y-auto text-sm dark:divide-gray-700">
            {items.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2 px-2 py-2">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-gray-800 dark:text-gray-100">{i.name || "Candidate"}</span>
                  <span className="block text-xs text-gray-500">
                    {i.kind === "suggested" ? "Suggested" : "Invited"} {shortDate(i.at)} by {i.invited_by}
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] ${
                    i.application_id
                      ? "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-200"
                      : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                  }`}
                >
                  {i.application_id ? "Applied" : i.declined_at ? "No thanks" : "Not yet"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
