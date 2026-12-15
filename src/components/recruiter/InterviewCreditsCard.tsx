"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Video, X } from "lucide-react";
import { api } from "@/lib/api";
import { initPaddle, openCheckout } from "@/lib/paddle";
import { apiDate } from "@/lib/postedDate";
import { CREDITS_ANCHOR, SOURCE_LABEL, interviewCreditsApi } from "@/lib/interviewCreditsApi";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import type {
  InterviewCreditItem,
  InterviewCreditPack,
  InterviewCreditRate,
  InterviewCreditSummary,
  InterviewCreditUsage,
  InterviewCreditUsageState,
} from "@/types/interviewCredits";

const ITEMS: [InterviewCreditItem, string][] = [
  ["ai_screening", "AI screening"],
  ["one_to_one", "1:1 interview"],
  ["panel", "Panel interview"],
  ["ai_notes", "AI notes for a live interview"],
];

export function describeRate(r: InterviewCreditRate | undefined, item: InterviewCreditItem): string {
  if (!r) return "";
  const parts: string[] = [];
  if (r.base) parts.push(`${r.base} credit${r.base === 1 ? "" : "s"}`);
  if (r.per_block) parts.push(`${r.per_block} per ${r.block_minutes ?? 1} min (or part)`);
  if ((item === "panel" || item === "ai_notes") && r.per_extra_interviewer) {
    parts.push(`${r.per_extra_interviewer} per interviewer beyond two`);
  }
  return parts.length ? parts.join(" + ") : "Free";
}

const fmtDate = (s: string | null) =>
  s ? apiDate(s).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
const fmtWhen = (s: string | null) =>
  s ? apiDate(s).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";

/** Interview credits on the Subscriptions tab: balance, what things cost, what each interview cost, and packs. */
export default function InterviewCreditsCard() {
  const { can } = useRecruiterAuth();
  const canBuy = can("billing.manage");
  const canSeeUsage = can("billing.view");
  const [summary, setSummary] = useState<InterviewCreditSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [buying, setBuying] = useState(false);
  const [highlight, setHighlight] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    interviewCreditsApi
      .summary()
      .then((s) => {
        setSummary(s);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  // Opened from a "Buy credits" link (…#interview-credits): bring this card into view once loaded.
  useEffect(() => {
    if (!summary || typeof window === "undefined" || window.location.hash !== `#${CREDITS_ANCHOR}`) return;
    cardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setHighlight(true);
    const t = setTimeout(() => setHighlight(false), 2500);
    return () => clearTimeout(t);
  }, [summary]);

  if (failed) return null; // interviews switched off on the server: nothing to show
  if (!summary) {
    return <div className="h-32 animate-pulse rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800" />;
  }

  return (
    <div
      id={CREDITS_ANCHOR}
      ref={cardRef}
      className={`scroll-mt-4 rounded-xl border bg-white shadow-sm transition-shadow dark:bg-gray-800 ${
        highlight ? "border-teal-500 ring-2 ring-teal-500/40" : "border-gray-200 dark:border-gray-700"
      }`}
    >
      <div className="flex items-start justify-between gap-3 p-5">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-teal-100 p-2 dark:bg-teal-900/30">
            <Video className="h-5 w-5 text-teal-700 dark:text-teal-300" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Interview Credits</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              For AI screenings and live 1:1 and panel interviews. Separate from CV credits.
            </p>
          </div>
        </div>
        {canBuy && summary.charging && (
          <button
            onClick={() => setBuying(true)}
            className="shrink-0 rounded-md bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800"
          >
            Buy credits
          </button>
        )}
      </div>

      <div className="space-y-5 border-t border-gray-100 p-5 dark:border-gray-700">
        {!summary.charging && (
          <p className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600 dark:bg-gray-900/40 dark:text-gray-300">
            {summary.free_of_charge
              ? "Your company isn't charged for interviews."
              : "Interviews aren't charged at the moment, so you can use them freely."}
          </p>
        )}

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Available</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{summary.balance}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Set aside</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{summary.held}</p>
            <p className="text-xs text-gray-500">For interviews not over yet; unused credits come back.</p>
          </div>
        </div>

        <div>
          <p className="mb-1 text-sm font-medium text-gray-700 dark:text-gray-200">
            What things cost{summary.own_rates ? " (your company's rates)" : ""}
          </p>
          <ul className="space-y-0.5 text-sm text-gray-600 dark:text-gray-300">
            {ITEMS.map(([item, label]) => (
              <li key={item}>
                {label}: {describeRate(summary.rates[item], item)}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-gray-500">
            The cost is set aside when you send or schedule, and you&apos;re charged only for the minutes used. If a call
            runs longer, the extra minutes are charged too. Cancelled, missed and untaken interviews cost nothing.
          </p>
        </div>

        {summary.lots.length > 0 && (
          <div>
            <p className="mb-1 text-sm font-medium text-gray-700 dark:text-gray-200">Your credits</p>
            <ul className="divide-y divide-gray-100 text-sm dark:divide-gray-700">
              {summary.lots.map((l) => (
                <li key={l.id} className="flex items-center justify-between py-1.5">
                  <span className="text-gray-700 dark:text-gray-200">
                    {l.credits_remaining} of {l.credits_granted} · {SOURCE_LABEL[l.source] ?? l.source}
                  </span>
                  <span className="text-xs text-gray-500">{l.expires_at ? `Expire ${fmtDate(l.expires_at)}` : "Don't expire"}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {canSeeUsage && <UsagePanel />}
      </div>

      {buying && <BuyCreditsModal onClose={() => setBuying(false)} />}
    </div>
  );
}

function BuyCreditsModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [packs, setPacks] = useState<InterviewCreditPack[] | null>(null);
  const [currency, setCurrency] = useState<"USD" | "INR">("USD");
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    interviewCreditsApi.packs().then(setPacks).catch(() => setPacks([]));
    api
      .detectLocation()
      .then((g) => setCurrency((g?.currency || "USD").toUpperCase() === "INR" ? "INR" : "USD"))
      .catch(() => {});
  }, []);

  const buy = async (pack: InterviewCreditPack) => {
    setBusyId(pack.id);
    try {
      const successUrl = `${window.location.origin}/recruiter/billing/success?type=interview`;
      const ctx = await interviewCreditsApi.checkout({ plan_config_id: pack.id, currency_hint: currency, success_url: successUrl });
      const paddle = await initPaddle(ctx.client_token, ctx.environment);
      await openCheckout(
        paddle,
        ctx,
        {
          onCompleted: () => router.push("/recruiter/billing/success?type=interview"),
          onClosed: () => {},
          onError: () => toast.error("Checkout failed. Please try again or contact support."),
        },
        successUrl,
      );
      onClose();
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : "Couldn't open the checkout.");
    } finally {
      setBusyId(null);
    }
  };

  const price = (p: InterviewCreditPack) =>
    currency === "INR" ? `₹${p.price_inr.toLocaleString("en-IN")}` : `$${p.price_usd.toLocaleString("en-US")}`;
  const onSale = (packs ?? []).filter((p) => p.paddle_price_id);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="buy-credits-title">
      <div className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl dark:bg-[#282727]">
        <div className="mb-3 flex items-start justify-between">
          <div>
            <h2 id="buy-credits-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">Buy interview credits</h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">Credits are added to what you have. Paid securely through Paddle.</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        {packs === null ? (
          <p className="text-sm text-gray-500">Loading packs…</p>
        ) : onSale.length === 0 ? (
          <p className="text-sm text-gray-600 dark:text-gray-300">No packs are on sale right now. Contact PreviewCV support for credits.</p>
        ) : (
          <ul className="space-y-2">
            {onSale.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 p-3 dark:border-gray-600">
                <div>
                  <p className="font-medium text-gray-900 dark:text-gray-100">
                    {p.name} · {p.credits} credits
                  </p>
                  <p className="text-xs text-gray-500">
                    Valid for {p.validity_days} days{p.description ? ` · ${p.description}` : ""}
                  </p>
                </div>
                <button
                  disabled={busyId !== null}
                  onClick={() => buy(p)}
                  className="shrink-0 rounded-md bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {busyId === p.id ? "Opening…" : price(p)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const STATE: Record<InterviewCreditUsageState, [string, string]> = {
  charged: ["Charged", "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300"],
  set_aside: ["Set aside", "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300"],
  given_back: ["Given back", "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300"],
};
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** What each interview cost: one line each (the call and AI notes), this and last month's use,
 * and credits added. Replaces the step-by-step history (set aside, charged, given back). */
function UsagePanel() {
  const [u, setU] = useState<InterviewCreditUsage | null>(null);
  const [more, setMore] = useState(false);
  const load = useCallback((limit: number) => {
    interviewCreditsApi.usage(limit, 0).then(setU).catch(() => {});
  }, []);
  useEffect(() => load(5), [load]);
  if (!u) return null;
  const rows = u.interviews;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-gray-700 dark:text-gray-200">What interviews cost</p>
        <p className="text-xs text-gray-500">
          This month: <b className="text-gray-800 dark:text-gray-100">{plural(u.this_month.credits, "credit")}</b> on{" "}
          {plural(u.this_month.interviews, "interview")} · Last month: {plural(u.last_month.credits, "credit")}
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500">No interviews have used credits yet.</p>
      ) : (
        <ul className="divide-y divide-gray-100 text-sm dark:divide-gray-700">
          {rows.map((r) => (
            <li key={r.interview_id ?? r.when} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate font-medium text-gray-800 dark:text-gray-100">
                  {r.candidate ?? "Candidate"}
                  {r.round ? ` · ${r.round}` : ""}
                </p>
                <p className="text-xs text-gray-500">
                  {fmtWhen(r.when)} · {r.kind_label}
                  {r.minutes != null ? ` · ${r.minutes} min` : ""}
                  {r.items.length > 1
                    ? ` · ${r.items.map((i) => `${i.item === "ai_notes" ? "AI notes" : "call"} ${i.state === "set_aside" ? i.set_aside : i.credits}`).join(", ")}`
                    : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-right font-semibold tabular-nums text-gray-900 dark:text-white">
                  {r.state === "set_aside" ? r.set_aside : r.credits}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-xs ${STATE[r.state][1]}`}>{STATE[r.state][0]}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {u.total > rows.length && (
        <button
          className="text-sm font-medium text-primary-blue hover:underline"
          onClick={() => {
            setMore(true);
            load(Math.min(100, rows.length + 20));
          }}
        >
          {more ? "Show more" : `Show all ${u.total}`}
        </button>
      )}
      {u.other.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm text-gray-600 dark:text-gray-300">Credits added or removed</summary>
          <ul className="mt-1 divide-y divide-gray-100 text-sm dark:divide-gray-700">
            {u.other.map((o, i) => (
              <li key={i} className="flex justify-between gap-3 py-1.5">
                <span className="text-gray-700 dark:text-gray-200">
                  {o.label}
                  {o.note ? <span className="text-xs text-gray-500"> · {o.note}</span> : null}
                  <span className="text-xs text-gray-500"> · {fmtDate(o.when)}</span>
                </span>
                <span className={`font-semibold tabular-nums ${o.credits < 0 ? "text-red-600" : "text-gray-900 dark:text-white"}`}>
                  {o.credits > 0 ? `+${o.credits}` : o.credits}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="text-xs text-gray-500">
        Credits are set aside when an interview is sent or scheduled and charged for what was used when it ends; the rest
        goes back. If a call runs longer, the extra minutes are charged too. A no-show or cancellation costs nothing.
      </p>
    </div>
  );
}
