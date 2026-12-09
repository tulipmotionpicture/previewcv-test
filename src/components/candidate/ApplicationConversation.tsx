"use client";

import { useCallback, useEffect, useState } from "react";
import { LogOut, MessageSquare, Send } from "lucide-react";
import { candidateAtsApi, type Thread } from "@/lib/candidateAtsApi";
import { parseApiDate } from "@/lib/postedDate";

const CLOSED = ["withdrawn", "rejected", "accepted", "declined"];

interface Props {
  applicationId: number;
  status: string;
  /** Told whether the hiring system is on, so the page can hide the older single-message card. */
  onAvailable?: (on: boolean) => void;
  onWithdrawn?: () => void;
}

/** Messages with the company (reply when they've written) and withdrawing the application. */
export default function ApplicationConversation({ applicationId, status, onAvailable, onWithdrawn }: Props) {
  const [thread, setThread] = useState<Thread | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    try {
      setThread(await candidateAtsApi.thread(applicationId));
      onAvailable?.(true);
    } catch {
      setThread(null);
      onAvailable?.(false); // switched off: the page shows what it always did
    }
  }, [applicationId, onAvailable]);
  useEffect(() => {
    load();
  }, [load]);

  if (!thread) return null;
  const closed = CLOSED.includes(status);

  const send = async () => {
    if (!draft.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await candidateAtsApi.reply(applicationId, draft.trim());
      setDraft("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send it");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20">
            <MessageSquare size={16} />
          </div>
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">Messages</h3>
        </div>
        {thread.messages.length === 0 ? (
          <p className="text-sm text-gray-500">No messages yet. The company will write here, and you can reply.</p>
        ) : (
          <ul className="space-y-2">
            {thread.messages.map((m) => (
              <li key={m.id} className={`flex ${m.from === "you" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
                    m.from === "you"
                      ? "bg-blue-600 text-white"
                      : "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-100"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.body}</p>
                  <p className={`mt-1 text-[10px] ${m.from === "you" ? "text-blue-100" : "text-gray-500"}`}>
                    {m.sender} · {parseApiDate(m.at)?.toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {!closed &&
          (thread.can_reply ? (
            <div className="mt-3 flex gap-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={2000}
                rows={2}
                aria-label="Reply to the company"
                placeholder="Write a reply"
                className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-950"
              />
              <button
                onClick={send}
                disabled={busy || !draft.trim()}
                aria-label="Send reply"
                className="self-end rounded-lg bg-blue-600 px-3 py-2 text-white disabled:opacity-40"
              >
                <Send size={16} />
              </button>
            </div>
          ) : (
            thread.reply_blocked_reason &&
            thread.messages.length > 0 && <p className="mt-3 text-xs text-gray-500">{thread.reply_blocked_reason}</p>
          ))}
        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      </div>

      {!closed && (
        <div className="rounded-xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          {withdrawing ? (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-gray-900 dark:text-white">Withdraw this application?</p>
              <p className="text-xs text-gray-500">
                The company is told and any upcoming interviews are cancelled. You can&apos;t apply to this job again.
              </p>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={1000}
                rows={2}
                aria-label="Reason (optional)"
                placeholder="Reason (optional), e.g. I accepted another offer"
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-950"
              />
              <div className="flex justify-end gap-2">
                <button onClick={() => setWithdrawing(false)} className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm dark:border-gray-700">
                  Keep it
                </button>
                <button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await candidateAtsApi.withdraw(applicationId, reason.trim() || undefined);
                      setWithdrawing(false);
                      onWithdrawn?.();
                    } catch (e) {
                      setError(e instanceof Error ? e.message : "Couldn't withdraw");
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40"
                >
                  Withdraw application
                </button>
              </div>
            </div>
          ) : (
            <button onClick={() => setWithdrawing(true)} className="inline-flex items-center gap-2 text-sm font-medium text-red-600 hover:underline">
              <LogOut size={14} /> Withdraw application
            </button>
          )}
        </div>
      )}
    </div>
  );
}
