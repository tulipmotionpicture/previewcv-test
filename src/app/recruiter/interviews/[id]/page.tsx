"use client";

import dynamic from "next/dynamic";
import { useParams } from "next/navigation";

// The call runs only in the browser (WebRTC), so skip server rendering.
const InterviewRoom = dynamic(() => import("@/components/recruiter/ats/room/InterviewRoom"), {
  ssr: false,
  loading: () => <div className="flex min-h-screen items-center justify-center bg-[#111] text-sm text-gray-300">Opening the interview room…</div>,
});

export default function RecruiterInterviewPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params?.id);
  if (!id) return null;
  return <InterviewRoom interviewId={id} />;
}
