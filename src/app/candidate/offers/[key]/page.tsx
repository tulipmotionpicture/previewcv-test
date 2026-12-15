"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { CheckCircle2, Printer, XCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { offersApi, type CandidateOffer } from "@/lib/offersApi";
import { LetterPaper, printLetter, withSignature } from "@/components/recruiter/offers/LetterEditor";

const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/** The candidate's offer: read the letter, accept it by signing with their name, or decline it. */
export default function CandidateOfferPage() {
  const { key } = useParams<{ key: string }>();
  const router = useRouter();
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const [offer, setOffer] = useState<CandidateOffer | null>(null);
  const [error, setError] = useState("");
  const [step, setStep] = useState<"read" | "accept" | "decline">("read");
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace(`/candidate/login?redirect=${encodeURIComponent(`/candidate/offers/${key}`)}`);
    }
  }, [authLoading, isAuthenticated, router, key]);

  const load = useCallback(() => {
    offersApi
      .mineOne(key)
      .then(setOffer)
      .catch((e) => setError(errorText(e, "We couldn't find this offer.")));
  }, [key]);

  useEffect(() => {
    if (isAuthenticated) load();
  }, [isAuthenticated, load]);

  useEffect(() => {
    if (user?.full_name && !name) setName(user.full_name);
     
  }, [user]);

  const act = async (fn: () => Promise<CandidateOffer>) => {
    setBusy(true);
    setActionError("");
    try {
      setOffer({ ...(await fn()), newer_key: null });
      setStep("read");
    } catch (e) {
      setActionError(errorText(e, "Something went wrong. Please try again."));
      load();
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Offer not found</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
          This link may be for a different account. Sign in with the email the offer was sent to.
        </p>
        <Link href="/candidate/dashboard?tab=applications" className="mt-6 inline-block text-sm text-primary-blue hover:underline">
          Go to your applications
        </Link>
      </div>
    );
  }
  if (!offer) return <p className="px-4 py-16 text-center text-sm text-gray-500">Loading your offer...</p>;

  const status = offer.status;
  const banner =
    status === "accepted" ? { tone: "green", text: `You accepted this offer${offer.accepted_name ? `, signed as ${offer.accepted_name}` : ""}. ${offer.company_name} has been told and will be in touch about joining.` } :
    status === "declined" ? { tone: "gray", text: "You declined this offer. The company has been told." } :
    status === "expired" ? { tone: "amber", text: "This offer has expired. If you're still interested, contact the company." } :
    status === "withdrawn" && offer.closed_by === "you" ? { tone: "gray", text: "You withdrew your application, so this offer is closed." } :
    status === "withdrawn" && offer.closed_by === "company" ? { tone: "gray", text: "This offer is closed because the application was closed." } :
    status === "withdrawn" ? { tone: "gray", text: `${offer.company_name} withdrew this offer.${offer.withdrawn_reason ? ` Their note: ${offer.withdrawn_reason}` : ""}` } :
    status === "reneged" ? { tone: "gray", text: "This offer is closed." } :
    status === "replaced" ? { tone: "amber", text: "This offer was replaced by an updated one." } : null;
  const tones: Record<string, string> = {
    green: "bg-green-50 text-green-800 border-green-200",
    gray: "bg-gray-50 text-gray-700 border-gray-200",
    amber: "bg-amber-50 text-amber-800 border-amber-200",
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {offer.company_logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={offer.company_logo_url} alt="" className="h-12 w-12 rounded-lg border border-gray-200 object-contain bg-white" />
          )}
          <div>
            <p className="text-sm text-gray-500">Job offer from {offer.company_name}</p>
            <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{offer.job_title}</h1>
          </div>
        </div>
        <button
          onClick={() => printLetter(withSignature(offer.letter_html || "", offer.status === "accepted" ? offer.accepted_name : null, offer.responded_at), `Offer - ${offer.job_title} - ${offer.company_name}`)}
          className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-transparent dark:text-gray-200"
        >
          <Printer className="h-4 w-4" /> Print or save PDF
        </button>
      </div>

      {banner && (
        <div className={`mb-5 rounded-lg border p-4 text-sm ${tones[banner.tone]}`}>
          {banner.text}
          {status === "replaced" && offer.newer_key && (
            <Link href={`/candidate/offers/${offer.newer_key}`} className="ml-2 font-medium underline">
              Open the latest offer
            </Link>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <LetterPaper html={offer.letter_html || ""} className="sm:p-10" />

        <aside className="space-y-4">
          <div className="rounded-xl border border-gray-200 bg-white p-4 text-sm dark:border-gray-700 dark:bg-[#282727]">
            <h2 className="mb-2 font-semibold text-gray-900 dark:text-gray-100">At a glance</h2>
            <dl className="space-y-1.5">
              {([
                ["Salary", offer.summary.salary],
                ["Start date", offer.summary.start_date],
                ["Location", offer.summary.location],
                ["Employment", offer.summary.employment_type],
                ["Reply by", offer.can_respond ? offer.expiry : ""],
              ] as [string, string][]).filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="whitespace-nowrap text-gray-500">{k}</dt>
                  <dd className="text-right text-gray-900 dark:text-gray-100">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          {offer.can_respond && step === "read" && (
            <div className="space-y-2">
              <button
                onClick={() => setStep("accept")}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-green-700"
              >
                <CheckCircle2 className="h-4 w-4" /> Accept the offer
              </button>
              <button
                onClick={() => setStep("decline")}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-transparent dark:text-gray-200"
              >
                <XCircle className="h-4 w-4" /> Decline
              </button>
              <p className="text-xs text-gray-500">Questions first? Reply to the company from your applications before you decide.</p>
            </div>
          )}

          {offer.can_respond && step === "accept" && (
            <form
              className="space-y-3 rounded-xl border border-green-200 bg-green-50/50 p-4 text-sm dark:border-green-900 dark:bg-green-900/20"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim().length < 2 || !agree) return;
                act(() => offersApi.accept(key, name.trim()));
              }}
            >
              <h2 className="font-semibold text-gray-900 dark:text-gray-100">Accept and sign</h2>
              <label className="block">
                <span className="text-gray-600 dark:text-gray-300">Type your full name to sign</span>
                <input
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 font-serif text-base italic text-gray-900"
                  value={name}
                  maxLength={255}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                />
              </label>
              <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span className="text-gray-700 dark:text-gray-200">
                  I accept this offer from {offer.company_name} on the terms in the letter.
                </span>
              </label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setStep("read")} className="flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-gray-700">
                  Back
                </button>
                <button
                  type="submit"
                  disabled={busy || !agree || name.trim().length < 2}
                  className="flex-1 rounded-lg bg-green-600 px-3 py-2 font-medium text-white hover:bg-green-700 disabled:opacity-50"
                >
                  {busy ? "Accepting..." : "Accept offer"}
                </button>
              </div>
            </form>
          )}

          {offer.can_respond && step === "decline" && (
            <form
              className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 text-sm dark:border-gray-700 dark:bg-[#282727]"
              onSubmit={(e) => {
                e.preventDefault();
                act(() => offersApi.decline(key, reason.trim()));
              }}
            >
              <h2 className="font-semibold text-gray-900 dark:text-gray-100">Decline the offer</h2>
              <label className="block">
                <span className="text-gray-600 dark:text-gray-300">Would you tell {offer.company_name} why? (optional)</span>
                <textarea
                  rows={4}
                  maxLength={2000}
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900"
                  placeholder="e.g. I've accepted another role."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setStep("read")} className="flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-gray-700">
                  Back
                </button>
                <button type="submit" disabled={busy} className="flex-1 rounded-lg bg-gray-800 px-3 py-2 font-medium text-white hover:bg-gray-900 disabled:opacity-50">
                  {busy ? "Sending..." : "Decline offer"}
                </button>
              </div>
            </form>
          )}

          {actionError && <p className="text-sm text-red-600">{actionError}</p>}

          <Link href="/candidate/dashboard?tab=applications" className="block text-sm text-primary-blue hover:underline">
            Back to your applications
          </Link>
        </aside>
      </div>
    </div>
  );
}
