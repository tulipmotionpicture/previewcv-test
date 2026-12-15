"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { atsApi } from "@/lib/atsApi";

// The call runs only in the browser (WebRTC), so skip server rendering.
const InterviewRoom = dynamic(() => import("@/components/recruiter/ats/room/InterviewRoom"), {
  ssr: false,
  loading: () => <div className="flex min-h-screen items-center justify-center bg-[#111] text-sm text-gray-300">Opening the interview room…</div>,
});

export default function RecruiterInterviewPage() {
  const params = useParams<{ id: string }>();
  const raw = params?.id ?? "";
  // Links carry an unguessable key; a plain number (older links) still works.
  const numeric = /^\d+$/.test(raw) ? Number(raw) : null;
  const [resolved, setResolved] = useState<number | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (numeric !== null || !raw) return;
    let live = true;
    atsApi
      .interviewByKey(raw)
      .then((iv) => live && setResolved(iv.id))
      .catch(() => live && setMissing(true));
    return () => {
      live = false;
    };
  }, [raw, numeric]);

  const id = numeric ?? resolved;
  if (missing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 bg-[#111] p-6 text-center text-sm text-gray-300">
        <p className="text-base font-semibold text-white">Can&apos;t open the interview</p>
        <p>It may belong to another company, or you&apos;re signed in with a different account.</p>
      </div>
    );
  }
  if (!id) return <div className="flex min-h-screen items-center justify-center bg-[#111] text-sm text-gray-300">Opening the interview room…</div>;
  return <InterviewRoom interviewId={id} />;
}
