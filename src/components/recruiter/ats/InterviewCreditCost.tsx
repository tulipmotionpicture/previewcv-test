"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { CREDITS_PAGE, interviewCreditsApi } from "@/lib/interviewCreditsApi";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import type { InterviewCreditQuote } from "@/types/interviewCredits";

type Kind = InterviewCreditQuote["kind"];

/**
 * What sending or scheduling this interview sets aside from the company's interview credits.
 * `blocked` is true when the company can't cover it (or can't use this kind of interview), so the
 * dialog can disable its button; the server checks again either way.
 */
export function useInterviewCreditCost(kind: Kind, minutes: number, interviewers = 1): { blocked: boolean; node: ReactNode } {
  const { can } = useRecruiterAuth();
  const [quote, setQuote] = useState<InterviewCreditQuote | null>(null);
  const [liveAllowed, setLiveAllowed] = useState(true);

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      interviewCreditsApi
        .quote(kind, minutes, Math.max(1, interviewers))
        .then((q) => live && setQuote(q))
        .catch(() => live && setQuote(null)); // no credits API: nothing to show, the server decides
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [kind, minutes, interviewers]);

  useEffect(() => {
    if (kind === "ai_screening") return;
    interviewCreditsApi
      .summary()
      .then((s) => setLiveAllowed(s.live_interviews_allowed))
      .catch(() => {});
  }, [kind]);

  if (!liveAllowed) {
    return {
      blocked: true,
      node: (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-900/20 dark:text-amber-200">
          Live interviews aren&apos;t available for your company. Contact PreviewCV to turn them on.
        </p>
      ),
    };
  }
  if (!quote || !quote.charging || quote.credits === 0) return { blocked: false, node: null };

  const n = (x: number) => `${x} interview credit${x === 1 ? "" : "s"}`;
  if (quote.enough) {
    return {
      blocked: false,
      node: (
        <p className="text-xs text-gray-500">
          Sets aside {n(quote.credits)} (you have {quote.balance}). You&apos;re charged only for what&apos;s used; the rest
          comes back.
        </p>
      ),
    };
  }
  return {
    blocked: true,
    node: (
      <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800 dark:bg-red-900/20 dark:text-red-200">
        Not enough interview credits: this needs {quote.credits} and your company has {quote.balance}.{" "}
        {can("billing.manage") ? (
          <Link href={CREDITS_PAGE} className="font-medium underline">
            Buy credits
          </Link>
        ) : (
          "Ask your account owner to add credits."
        )}
      </p>
    ),
  };
}
