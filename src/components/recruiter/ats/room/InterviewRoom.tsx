"use client";

import "@livekit/components-styles";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AudioConference, LiveKitRoom, RoomAudioRenderer, VideoConference } from "@livekit/components-react";
import { VideoPresets, type RoomOptions } from "livekit-client";
import { Circle, ClipboardCheck, DoorOpen, IdCard, ListChecks, PhoneOff, Users } from "lucide-react";
import type { Interview, JoinInfo, RoomPerson } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { apiDate } from "@/lib/postedDate";
import { errorMessage } from "../atsUi";
import { interviewTime } from "../InterviewList";
import ScorecardPanel from "./ScorecardPanel";
import QuestionsPanel from "./QuestionsPanel";
import CandidateOverlay from "./CandidateOverlay";

/** Same as the apps: each person receives only the quality their tile needs (adaptive stream),
 *  senders stop qualities nobody is watching (dynacast), and the camera is 720p. Kept outside
 *  the component so the room isn't rebuilt on every render. */
const ROOM_OPTIONS: RoomOptions = {
  adaptiveStream: true,
  dynacast: true,
  videoCaptureDefaults: { resolution: VideoPresets.h720.resolution },
};

type Panel = "people" | "questions" | "scorecard";

/** The interviewer's side of a video interview: call, lobby, recording, scorecard. */
export default function InterviewRoom({ interviewId }: { interviewId: number }) {
  const [iv, setIv] = useState<Interview | null>(null);
  const [join, setJoin] = useState<JoinInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);
  const [ended, setEnded] = useState(false);
  const [people, setPeople] = useState<RoomPerson[]>([]);
  const [panel, setPanel] = useState<Panel>("people");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // An unanswered invitation: answer first (the email's "Accept or decline" lands here), then join.
  const [answering, setAnswering] = useState(false);
  // The candidate panel over the call: each interviewer opens or hides it for themselves.
  const [aboutOpen, setAboutOpen] = useState(() => {
    try {
      return localStorage.getItem("ats-room-candidate-open") !== "0";
    } catch {
      return true;
    }
  });
  const toggleAbout = () =>
    setAboutOpen((v) => {
      try {
        localStorage.setItem("ats-room-candidate-open", v ? "0" : "1");
      } catch {
        /* not remembered */
      }
      return !v;
    });

  const refresh = useCallback(async () => {
    try {
      const [next, ppl] = await Promise.all([atsApi.interview(interviewId), atsApi.roomPeople(interviewId)]);
      setIv(next);
      setPeople(ppl);
    } catch {
      /* keep the last state; the call itself doesn't depend on this */
    }
  }, [interviewId]);

  useEffect(() => {
    (async () => {
      try {
        const loaded = await atsApi.interview(interviewId);
        setIv(loaded);
        if (loaded.status === "scheduled" && loaded.my_role && loaded.my_response === null) {
          setAnswering(true);
          return;
        }
        setJoin(await atsApi.joinInterview(interviewId));
      } catch (e) {
        setError(errorMessage(e, "Couldn't open this interview."));
      }
    })();
  }, [interviewId]);

  // Lobby and recording state change outside this page (candidate joining,
  // recording finishing), so poll lightly while in the room.
  useEffect(() => {
    if (!join || ended) return;
    refresh();
    const t = setInterval(refresh, 3000);
    return () => clearInterval(t);
  }, [join, ended, refresh]);

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      if (ok) setNotice(ok);
      await refresh();
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const joinNow = async () => {
    setAnswering(false);
    setError(null);
    try {
      setJoin(await atsApi.joinInterview(interviewId));
    } catch (e) {
      setError(errorMessage(e, "Couldn't open this interview."));
    }
  };

  if (answering && iv) {
    const opensAt = iv.scheduled_at ? apiDate(iv.scheduled_at).getTime() - 60 * 60_000 : null;
    const open = !iv.proposed_slots && opensAt !== null && Date.now() >= opensAt;
    return (
      <Centered>
        <p className="text-lg font-semibold">
          {iv.candidate.name ?? "Candidate"} · {iv.round_name}
        </p>
        <p className="mt-1 text-sm text-gray-300">
          {iv.proposed_slots ? "Waiting for the candidate to pick a time" : interviewTime(iv)}
          {iv.job_title ? ` · ${iv.job_title}` : ""}
        </p>
        <div className="mt-6 w-full max-w-md rounded-xl bg-white p-4 text-left text-gray-900">
          <AnswerPanel iv={iv} onAnswered={setIv} />
        </div>
        {open && (
          <button onClick={joinNow} className="mt-4 rounded-lg bg-primary-blue px-4 py-2 text-sm font-medium text-white">
            Join the room
          </button>
        )}
        <Link href="/recruiter/dashboard?tab=interviews" className="mt-6 text-sm text-blue-300 underline">All interviews</Link>
      </Centered>
    );
  }

  if (error) {
    // Before the room opens (an invitation from an email): answer it here.
    const notOpenYet = !!iv?.scheduled_at && !iv.proposed_slots
      && Date.now() < apiDate(iv.scheduled_at).getTime() - 60 * 60_000;
    if (iv && iv.my_role && iv.status === "scheduled" && (notOpenYet || iv.proposed_slots)) {
      return (
        <Centered>
          <p className="text-lg font-semibold">
            {iv.candidate.name ?? "Candidate"} · {iv.round_name}
          </p>
          <p className="mt-1 text-sm text-gray-300">
            {iv.proposed_slots ? "Waiting for the candidate to pick a time" : interviewTime(iv)}
            {iv.job_title ? ` · ${iv.job_title}` : ""}
          </p>
          <p className="mt-1 text-sm text-gray-400">
            {iv.proposed_slots ? "The room opens once a time is picked." : "The room opens an hour before the start."}
          </p>
          <div className="mt-6 w-full max-w-md rounded-xl bg-white p-4 text-left text-gray-900">
            <AnswerPanel iv={iv} onAnswered={setIv} />
          </div>
          <Link href="/recruiter/dashboard?tab=interviews" className="mt-6 text-sm text-blue-300 underline">All interviews</Link>
        </Centered>
      );
    }
    // After it: the scorecard is what's left to do.
    if (iv && iv.my_role === "interviewer" && (iv.status === "completed" || iv.status === "no_show")) {
      return (
        <Centered>
          <p className="text-lg font-semibold">
            {iv.candidate.name ?? "Candidate"} · {iv.round_name}
          </p>
          <p className="mt-1 text-sm text-gray-300">This interview has ended. Your scorecard is how the team compares candidates.</p>
          <div className="mt-6 w-full max-w-lg rounded-xl bg-white p-4 text-left text-gray-900">
            <ScorecardPanel interviewId={iv.id} />
          </div>
          <Link href="/recruiter/dashboard?tab=interviews" className="mt-6 text-sm text-blue-300 underline">All interviews</Link>
        </Centered>
      );
    }
    return (
      <Centered>
        <p className="text-lg font-semibold">Can&apos;t open the interview</p>
        <p className="mt-2 max-w-md text-sm text-gray-300">{error}</p>
        <Link href="/recruiter/dashboard?tab=pipeline" className="mt-6 text-sm text-blue-300 underline">Back to the pipeline</Link>
      </Centered>
    );
  }
  if (!iv || !join) {
    return (
      <Centered>
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white" />
        <p className="mt-3 text-sm text-gray-300">Opening the interview room…</p>
      </Centered>
    );
  }
  if (ended) {
    return (
      <Centered>
        <p className="text-lg font-semibold">Interview ended</p>
        <p className="mt-2 text-sm text-gray-300">Don&apos;t forget your scorecard: it&apos;s how the team compares candidates.</p>
        <div className="mt-6 w-full max-w-lg rounded-xl bg-white p-4 text-left text-gray-900">
          <ScorecardPanel interviewId={iv.id} />
        </div>
        <div className="mt-4 w-full max-w-lg rounded-xl bg-white p-4 text-left text-gray-900">
          <QuestionsPanel iv={iv} editable={iv.my_role === "interviewer"} light />
        </div>
      </Centered>
    );
  }

  const candidate = people.find((p) => p.role === "candidate");
  const recording = iv.recordings.find((r) => r.status === "starting" || r.status === "recording");
  const isInterviewer = iv.my_role === "interviewer";

  return (
    // A fixed layer: the call never makes the page scroll (chat open, long participant lists).
    <div className="fixed inset-0 z-[55] flex flex-col overflow-hidden bg-[#111] text-white">
      {/* Top bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-2.5">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">
            {iv.round_name} · {iv.candidate.name}
          </p>
          <p className="truncate text-xs text-gray-400">
            {iv.job_title} · {interviewTime(iv)} <Elapsed since={iv.started_at} />
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleAbout}
            aria-pressed={aboutOpen}
            title={aboutOpen ? "Hide the candidate's overview and CV" : "Show the candidate's overview, AI screening and CV"}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${aboutOpen ? "bg-white text-black" : "bg-white/10 hover:bg-white/20"}`}
          >
            <IdCard className="h-3.5 w-3.5" /> Candidate
          </button>
          {recording && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600/90 px-2.5 py-1 text-xs font-semibold">
              <Circle className="h-2.5 w-2.5 animate-pulse fill-white" /> Recording
            </span>
          )}
          {/* Interviews are always recorded: it starts when the candidate is admitted and
              stops when the interview ends. If the recorder dropped out, it can be restarted. */}
          {isInterviewer && !recording && candidate?.admitted && candidate.in_room && (
            <button
              disabled={busy}
              title="The recording stopped unexpectedly. Interviews must be recorded."
              onClick={() => act(() => atsApi.startRecording(iv.id), "Recording restarted")}
              className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-black hover:bg-amber-400"
            >
              <Circle className="h-3.5 w-3.5 fill-red-600 text-red-600" /> Not recording · restart
            </button>
          )}
          {isInterviewer && (
            <button
              disabled={busy}
              onClick={() => {
                if (!window.confirm("End the interview for everyone? The room closes and the recording stops.")) return;
                act(async () => {
                  await atsApi.completeInterview(iv.id);
                  setEnded(true);
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold hover:bg-red-700"
            >
              <PhoneOff className="h-3.5 w-3.5" /> End interview
            </button>
          )}
        </div>
      </header>

      {notice && <div className="bg-white/10 px-4 py-1.5 text-xs">{notice}</div>}

      {/* Lobby banner */}
      {isInterviewer && candidate?.waiting && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-500 px-4 py-2 text-sm font-medium text-black">
          <span className="inline-flex items-center gap-2">
            <DoorOpen className="h-4 w-4" /> {candidate.name} is waiting in the lobby · admitting starts the recording
          </span>
          <button disabled={busy} onClick={() => act(() => atsApi.admit(iv.id, candidate.identity), `${candidate.name} admitted`)}
            className="rounded-md bg-black px-3 py-1 text-xs font-semibold text-white hover:bg-black/80">
            Admit
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <main className="relative min-h-0 min-w-0 flex-1 overflow-hidden" data-lk-theme="default">
          {aboutOpen && <CandidateOverlay iv={iv} onClose={toggleAbout} />}
          {connected ? (
            <LiveKitRoom
              serverUrl={join.url}
              token={join.token}
              connect
              options={ROOM_OPTIONS}
              video={iv.mode !== "audio"}
              audio
              onDisconnected={() => setConnected(false)}
              onError={(e) => setNotice(e.message)}
              style={{ height: "100%" }}
            >
              {iv.mode === "audio" ? <AudioConference /> : <VideoConference />}
              <RoomAudioRenderer />
            </LiveKitRoom>
          ) : (
            <Centered>
              <p className="text-base font-semibold">You&apos;re not connected to the call</p>
              {notice && <p className="mt-1 max-w-sm text-xs text-gray-400">{notice}</p>}
              <button onClick={() => setConnected(true)} className="mt-4 rounded-md bg-white px-4 py-2 text-sm font-semibold text-black">
                Rejoin
              </button>
            </Centered>
          )}
        </main>

        {/* Side panel */}
        <aside className="hidden w-80 shrink-0 flex-col border-l border-white/10 bg-[#1a1a1a] lg:flex">
          <div className="flex border-b border-white/10" role="tablist">
            {([["people", "People", Users], ["questions", "Questions", ListChecks], ["scorecard", "Scorecard", ClipboardCheck]] as const).map(([key, label, Icon]) => (
              <button key={key} role="tab" aria-selected={panel === key} onClick={() => setPanel(key)}
                className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs ${panel === key ? "border-b-2 border-blue-400 text-white" : "text-gray-400 hover:text-white"}`}>
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto p-4 text-sm">
            {panel === "people" ? (
              <ul className="space-y-2">
                {people.map((p) => (
                  <li key={p.identity} className="flex items-center justify-between gap-2 rounded-md bg-white/5 px-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{p.name}</span>
                      <span className="text-xs text-gray-400">
                        {p.role === "candidate" ? "Candidate" : p.role === "observer" ? "Observer" : "Interviewer"} ·{" "}
                        {p.waiting ? "in the lobby" : p.in_room ? "in the call" : "not joined"}
                      </span>
                    </span>
                    {isInterviewer && p.role === "candidate" && p.in_room && !p.waiting && (
                      <button disabled={busy} onClick={() => {
                        if (window.confirm(`Move ${p.name} back to the lobby?`)) act(() => atsApi.removeFromRoom(iv.id, p.identity));
                      }} className="text-xs text-gray-400 hover:text-white">
                        Remove
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : panel === "questions" ? (
              <QuestionsPanel iv={iv} editable={isInterviewer} />
            ) : (
              <div className="rounded-lg bg-white p-3 text-gray-900">
                <ScorecardPanel interviewId={iv.id} compact />
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Accept or decline an interview you're on (the person who scheduled it is told). */
function AnswerPanel({ iv, onAnswered }: { iv: Interview; onAnswered: (iv: Interview) => void }) {
  const [note, setNote] = useState("");
  const [declining, setDeclining] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const send = async (response: "accepted" | "declined") => {
    setBusy(true);
    setMsg(null);
    try {
      onAnswered(await atsApi.respondToInterview(iv.id, response, response === "declined" ? note.trim() : undefined));
      setDeclining(false);
      setMsg(response === "accepted" ? "Accepted. The organiser is told." : "Declined. The organiser is told.");
    } catch (e) {
      setMsg(errorMessage(e, "Couldn't send your answer"));
    } finally {
      setBusy(false);
    }
  };
  const answer = iv.my_response;
  return (
    <div className="space-y-3 text-sm">
      <p className="font-semibold">
        {answer === "accepted" ? "You accepted this interview." : answer === "declined" ? "You declined this interview." : "Will you take this interview?"}
      </p>
      {declining ? (
        <>
          <textarea
            aria-label="Note for the organiser"
            className="w-full rounded-lg border border-gray-300 p-2 text-sm"
            rows={3}
            maxLength={500}
            placeholder="Why, or a time that works better (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex gap-2">
            <button disabled={busy} onClick={() => send("declined")} className="rounded-lg bg-red-600 px-3 py-1.5 font-medium text-white disabled:opacity-50">
              Decline
            </button>
            <button onClick={() => setDeclining(false)} className="rounded-lg border border-gray-300 px-3 py-1.5">
              Back
            </button>
          </div>
        </>
      ) : (
        <div className="flex gap-2">
          {answer !== "accepted" && (
            <button disabled={busy} onClick={() => send("accepted")} className="rounded-lg bg-primary-blue px-3 py-1.5 font-medium text-white disabled:opacity-50">
              Accept
            </button>
          )}
          {answer !== "declined" && (
            <button disabled={busy} onClick={() => setDeclining(true)} className="rounded-lg border border-red-300 px-3 py-1.5 font-medium text-red-600 disabled:opacity-50">
              Decline
            </button>
          )}
        </div>
      )}
      {msg && <p className="text-xs text-gray-600">{msg}</p>}
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex h-full min-h-screen flex-col items-center justify-center bg-[#111] p-6 text-center text-white">{children}</div>;
}

/** "· 12:34" since the interview started. */
function Elapsed({ since }: { since: string | null }) {
  const [now, setNow] = useState(() => Date.now());
  const start = useRef(since ? apiDate(since).getTime() : null);
  useEffect(() => {
    start.current = since ? apiDate(since).getTime() : null;
  }, [since]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!start.current) return null;
  const s = Math.max(0, Math.floor((now - start.current) / 1000));
  return <span className="ml-1 tabular-nums">· {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>;
}
