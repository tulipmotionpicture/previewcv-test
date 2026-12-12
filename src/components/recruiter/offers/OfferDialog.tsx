"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Printer, RotateCcw, Send, X } from "lucide-react";
import {
  CURRENCIES, OFFER_STATUS, offersApi,
  type ApplicationOffers, type Offer, type OfferTemplatesResponse, type OfferTerms,
} from "@/lib/offersApi";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, dateTime, errorMessage, shortDate } from "../ats/atsUi";
import LetterEditor, { LetterPaper, printLetter, withSignature } from "./LetterEditor";

interface Props {
  applicationId: number;
  onClose: () => void;
  /** Something changed (sent, withdrawn, ...): refresh the board or list. */
  onChanged?: () => void;
}

type Mode = "loading" | "view" | "edit" | "confirm";

const browserZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
};

/** Gulf salaries are quoted per month; elsewhere per year. */
const MONTHLY = new Set(["AED", "SAR", "QAR", "KWD", "BHD", "OMR"]);
const periodFor = (currency: string): OfferTerms["salary_period"] => (MONTHLY.has(currency) ? "month" : "year");

const EMPTY_TERMS = (currency: string, days: number, signatory: string): OfferTerms => ({
  salary_amount: null, currency, salary_period: periodFor(currency), start_date: null, location: "", employment_type: "Full-time",
  reporting_to: "", joining_bonus: "", benefits: "", signatory_name: signatory, signatory_title: "", expiry_days: days,
});

/** Make, check and send an offer letter for one application; see its offers and act on them. */
export default function OfferDialog({ applicationId, onClose, onChanged }: Props) {
  const toast = useToast();
  const { can } = useRecruiterAuth();
  const canDecide = can("applicants.decide");
  const [mode, setMode] = useState<Mode>("loading");
  const [data, setData] = useState<ApplicationOffers | null>(null);
  const [tpls, setTpls] = useState<OfferTemplatesResponse | null>(null);
  const [draftId, setDraftId] = useState<number | null>(null);
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [body, setBody] = useState("");
  const [terms, setTerms] = useState<OfferTerms | null>(null);
  const [preview, setPreview] = useState<{ html: string; expiry: string } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showOlder, setShowOlder] = useState(false);

  const openDraft = (o: Offer) => {
    setDraftId(o.id);
    setTemplateId(o.template_id ?? null);
    setBody(o.body || "");
    setTerms({ ...EMPTY_TERMS(o.fields.currency || "USD", 7, ""), ...(o.fields as OfferTerms) });
    setPreview(null);
    setMode("edit");
  };

  const load = useCallback(async (startNew = false) => {
    try {
      const [d, t] = await Promise.all([offersApi.forApplication(applicationId), offersApi.templates()]);
      setData(d);
      setTpls(t);
      const draft = d.offers.find((o) => o.status === "draft");
      if (draft && canDecide) return openDraft(draft);
      if ((startNew || d.offers.length === 0) && d.can_make) {
        const first = t.templates[0];
        setDraftId(null);
        setTemplateId(first?.id ?? null);
        setBody(first?.body || t.starter);
        setTerms(EMPTY_TERMS(first?.currency || d.default_currency, first?.expiry_days || 7, d.default_signatory.name));
        setPreview(null);
        return setMode("edit");
      }
      setMode("view");
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't load the offer"));
      onClose();
    }
     
  }, [applicationId, canDecide]);

  useEffect(() => {
    load();
  }, [load]);

  const name = data?.candidate_name || "the candidate";
  const sent = useMemo(() => (data?.offers || []).filter((o) => o.status !== "draft"), [data]);
  const latest = sent[0];
  const editingRevision = data?.offers.find((o) => o.id === draftId)?.revision ?? 1;

  const pickTemplate = (id: number) => {
    const t = tpls?.templates.find((x) => x.id === id);
    if (!t || !terms) return;
    const current = tpls?.templates.find((x) => x.id === templateId);
    if (current && body !== current.body && !window.confirm("Replace the letter with this template's wording?")) return;
    setTemplateId(t.id);
    setBody(t.body);
    setTerms({ ...terms, currency: t.currency, salary_period: periodFor(t.currency), expiry_days: t.expiry_days });
  };

  const set = <K extends keyof OfferTerms>(k: K, v: OfferTerms[K]) => terms && setTerms({ ...terms, [k]: v });

  /** Saves the draft (creating it the first time) and returns its id. */
  const save = async (): Promise<number | null> => {
    if (!terms) return null;
    const input = { template_id: templateId, body, fields: terms, timezone: browserZone() };
    try {
      const o = draftId ? await offersApi.update(draftId, input) : await offersApi.create(applicationId, input);
      setDraftId(o.id);
      return o.id;
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the offer"));
      return null;
    }
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const saveDraft = () =>
    run(async () => {
      if (await save()) {
        toast.success("Draft saved");
        onChanged?.();
      }
    });

  const review = () =>
    run(async () => {
      if (!terms?.salary_amount || !terms.start_date) {
        toast.error("Add the salary and start date first.");
        return;
      }
      const id = await save();
      if (!id) return;
      setPreview(await offersApi.preview(id));
      setMode("confirm");
    });

  const send = () =>
    run(async () => {
      if (!draftId) return;
      try {
        await offersApi.send(draftId, message.trim() || undefined);
        toast.success(`Offer sent to ${name}`);
        setMessage("");
        onChanged?.();
        await load();
      } catch (e) {
        toast.error(errorMessage(e, "Couldn't send the offer"));
      }
    });

  const discard = () =>
    run(async () => {
      if (draftId) {
        if (!window.confirm("Delete this draft offer?")) return;
        try {
          await offersApi.remove(draftId);
          onChanged?.();
        } catch (e) {
          return toast.error(errorMessage(e));
        }
      }
      setDraftId(null);
      if (!sent.length) return onClose();
      setData(await offersApi.forApplication(applicationId));
      setMode("view");
    });

  const revise = (o: Offer) =>
    run(async () => {
      try {
        openDraft(await offersApi.revise(o.id));
        const d = await offersApi.forApplication(applicationId);
        setData(d);
      } catch (e) {
        toast.error(errorMessage(e));
      }
    });

  const withdraw = (o: Offer) => {
    const reason = window.prompt(`Withdraw the offer to ${name}? They'll be emailed. Reason (optional):`, "");
    if (reason === null) return;
    run(async () => {
      try {
        await offersApi.withdraw(o.id, reason);
        toast.success("Offer withdrawn");
        onChanged?.();
        await load();
      } catch (e) {
        toast.error(errorMessage(e));
      }
    });
  };

  const backedOut = (o: Offer) => {
    const reason = window.prompt(
      `Record that ${name} backed out of the accepted offer? Their application closes as withdrawn; they aren't emailed. Reason (optional):`,
      "",
    );
    if (reason === null) return;
    run(async () => {
      try {
        await offersApi.backedOut(o.id, reason);
        toast.success("Recorded");
        onChanged?.();
        await load();
      } catch (e) {
        toast.error(errorMessage(e));
      }
    });
  };

  const field = (label: string, el: React.ReactNode, hint?: string) => (
    <label className="block text-sm">
      <span className="text-gray-600 dark:text-gray-300">{label}</span>
      <div className="mt-1">{el}</div>
      {hint && <span className="mt-0.5 block text-xs text-gray-400">{hint}</span>}
    </label>
  );

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-2 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="offer-title">
      <div className="flex max-h-[95vh] w-full max-w-6xl flex-col rounded-xl bg-white shadow-xl dark:bg-[#282727]">
        <div className="flex items-start justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-700">
          <div>
            <h2 id="offer-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">
              {mode === "edit" ? (editingRevision > 1 ? "Revise offer" : "Make an offer") :
                mode === "confirm" ? "Check and send" : "Offer"}
              {data ? ` · ${name}` : ""}
            </h2>
            {data && <p className="text-sm text-gray-500">{data.job_title}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {mode === "loading" && <p className="text-sm text-gray-500">Loading...</p>}

          {mode === "edit" && terms && tpls && (
            <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
              <div className="space-y-3">
                {field("Template", (
                  <select className={`${INPUT} w-full`} value={templateId ?? ""} onChange={(e) => pickTemplate(Number(e.target.value))}>
                    {tpls.templates.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                ))}
                <div className="grid grid-cols-[1fr_90px] gap-2">
                  {field("Salary", (
                    <input type="number" min={0} className={`${INPUT} w-full`} value={terms.salary_amount ?? ""}
                      onChange={(e) => set("salary_amount", e.target.value === "" ? null : Number(e.target.value))} />
                  ))}
                  {field("Currency", (
                    <select className={`${INPUT} w-full`} value={terms.currency} onChange={(e) => terms && setTerms({ ...terms, currency: e.target.value, salary_period: periodFor(e.target.value) })}>
                      {Array.from(new Set([terms.currency, ...CURRENCIES])).map((c) => <option key={c}>{c}</option>)}
                    </select>
                  ))}
                </div>
                {field("Paid", (
                  <select className={`${INPUT} w-full`} value={terms.salary_period}
                    onChange={(e) => set("salary_period", e.target.value as OfferTerms["salary_period"])}>
                    <option value="year">Per year</option>
                    <option value="month">Per month</option>
                    <option value="hour">Per hour</option>
                  </select>
                ))}
                {field("Start date", (
                  <input type="date" className={`${INPUT} w-full`} value={terms.start_date || ""}
                    onChange={(e) => set("start_date", e.target.value || null)} />
                ))}
                {field("Location", <input className={`${INPUT} w-full`} maxLength={255} value={terms.location || ""} onChange={(e) => set("location", e.target.value)} />)}
                {field("Employment", <input className={`${INPUT} w-full`} maxLength={100} placeholder="e.g. Full-time, permanent" value={terms.employment_type || ""} onChange={(e) => set("employment_type", e.target.value)} />)}
                {field("Reporting to", <input className={`${INPUT} w-full`} maxLength={255} value={terms.reporting_to || ""} onChange={(e) => set("reporting_to", e.target.value)} />)}
                {field("Joining bonus", <input className={`${INPUT} w-full`} maxLength={255} placeholder="Optional" value={terms.joining_bonus || ""} onChange={(e) => set("joining_bonus", e.target.value)} />)}
                {field("Benefits", <textarea rows={3} className={`${INPUT} w-full`} maxLength={4000} placeholder="One per line" value={terms.benefits || ""} onChange={(e) => set("benefits", e.target.value)} />)}
                <div className="grid grid-cols-2 gap-2">
                  {field("Signed by", <input className={`${INPUT} w-full`} maxLength={255} value={terms.signatory_name || ""} onChange={(e) => set("signatory_name", e.target.value)} />)}
                  {field("Their title", <input className={`${INPUT} w-full`} maxLength={255} value={terms.signatory_title || ""} onChange={(e) => set("signatory_title", e.target.value)} />)}
                </div>
                {field("Days to reply", (
                  <input type="number" min={1} max={60} className={`${INPUT} w-24`} value={terms.expiry_days}
                    onChange={(e) => set("expiry_days", Math.max(1, Math.min(60, Number(e.target.value) || 7)))} />
                ), "The offer expires at the end of that day, in your time zone. The candidate gets a reminder the day before.")}
              </div>
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">Letter</p>
                <LetterEditor value={body} onChange={setBody} fields={tpls.fields} />
                <p className="mt-2 text-xs text-gray-500">
                  Changes here are for this offer only. To change the wording for future offers, edit the template under Offers.
                </p>
              </div>
            </div>
          )}

          {mode === "confirm" && preview && (
            <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
              <LetterPaper html={preview.html} />
              <div className="space-y-3 text-sm">
                <div className="rounded-lg bg-gray-50 p-3 dark:bg-gray-800/50">
                  <p className="text-gray-700 dark:text-gray-200">
                    {name} gets an email from you via PreviewCV with a link to this letter. They can accept it by signing with
                    their name, or decline it.
                  </p>
                  <p className="mt-2 text-gray-700 dark:text-gray-200">Reply by: <span className="font-medium">{preview.expiry}</span></p>
                </div>
                {field("A note in the email (optional)", (
                  <textarea rows={4} maxLength={2000} className={`${INPUT} w-full`} value={message}
                    placeholder="e.g. We really enjoyed meeting you. Happy to talk through any questions."
                    onChange={(e) => setMessage(e.target.value)} />
                ))}
                <p className="text-xs text-gray-500">The application moves to the Offer stage when you send it.</p>
              </div>
            </div>
          )}

          {mode === "view" && data && (
            <div className="space-y-4">
              {!latest && (
                <p className="text-sm text-gray-500">
                  {data.blocked_reason || "No offer has been made yet."}
                </p>
              )}
              {latest && (
                <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
                  <LetterPaper html={latest.letter_html || ""} />
                  <div className="space-y-3">
                    <OfferFacts offer={latest} />
                    {data.auto_close_at && (
                      <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
                        If no revised offer is sent, the application closes automatically on {shortDate(data.auto_close_at)}.
                      </p>
                    )}
                  </div>
                </div>
              )}
              {sent.length > 1 && (
                <div>
                  <button className="text-sm text-primary-blue hover:underline" onClick={() => setShowOlder(!showOlder)}>
                    {showOlder ? "Hide" : "Show"} earlier offers ({sent.length - 1})
                  </button>
                  {showOlder && (
                    <ul className="mt-2 space-y-2">
                      {sent.slice(1).map((o) => (
                        <li key={o.id} className="flex items-center justify-between rounded-lg border border-gray-200 p-3 text-sm dark:border-gray-700">
                          <span>
                            Offer {o.revision} · {o.summary.salary} · sent {dateTime(o.sent_at)}
                          </span>
                          <span className={`rounded-full px-2 py-0.5 text-xs ${OFFER_STATUS[o.status].pill}`}>{OFFER_STATUS[o.status].label}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-5 py-3 dark:border-gray-700">
          {mode === "edit" && (
            <>
              <button className={BTN_SECONDARY} disabled={busy} onClick={discard}>
                {draftId ? "Delete draft" : "Cancel"}
              </button>
              <div className="flex gap-2">
                <button className={BTN_SECONDARY} disabled={busy} onClick={saveDraft}>Save draft</button>
                <button className={BTN_PRIMARY} disabled={busy} onClick={review}>Preview and send</button>
              </div>
            </>
          )}
          {mode === "confirm" && (
            <>
              <button className={BTN_SECONDARY} disabled={busy} onClick={() => setMode("edit")}>
                <ArrowLeft className="h-4 w-4" /> Back to edit
              </button>
              <button className={BTN_PRIMARY} disabled={busy} onClick={send}>
                <Send className="h-4 w-4" /> {busy ? "Sending..." : `Send offer to ${name}`}
              </button>
            </>
          )}
          {mode === "view" && (
            <>
              <div>
                {latest?.letter_html && (
                  <button className={BTN_SECONDARY} onClick={() => printLetter(withSignature(latest.letter_html!, latest.status === "accepted" ? latest.accepted_name : null, latest.responded_at), `Offer - ${name}`)}>
                    <Printer className="h-4 w-4" /> Print or save PDF
                  </button>
                )}
              </div>
              {canDecide && (
                <div className="flex flex-wrap gap-2">
                  {latest && ["sent", "viewed"].includes(latest.status) && (
                    <button className={BTN_SECONDARY} disabled={busy} onClick={() => withdraw(latest)}>Withdraw offer</button>
                  )}
                  {latest?.status === "accepted" && (
                    <button className={BTN_SECONDARY} disabled={busy} onClick={() => backedOut(latest)}>Candidate backed out</button>
                  )}
                  {latest && ["sent", "viewed", "declined", "expired"].includes(latest.status) && data?.blocked_reason === null && (
                    <button className={BTN_PRIMARY} disabled={busy} onClick={() => revise(latest)}>
                      <RotateCcw className="h-4 w-4" /> Revise offer
                    </button>
                  )}
                  {(!latest || latest.status === "withdrawn") && data?.can_make && (
                    <button className={BTN_PRIMARY} disabled={busy} onClick={() => load(true)}>Make an offer</button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Status and timeline of a sent offer. */
export function OfferFacts({ offer }: { offer: Offer }) {
  const s = OFFER_STATUS[offer.status];
  const rows: [string, string | null | undefined][] = [
    ["Salary", offer.summary.salary],
    ["Start date", offer.summary.start_date],
    ["Location", offer.summary.location],
    ["Sent", offer.sent_at ? `${dateTime(offer.sent_at)}${offer.sent_by_name ? ` by ${offer.sent_by_name}` : ""}` : null],
    ["Opened", offer.viewed_at ? dateTime(offer.viewed_at) : offer.sent_at ? "Not yet" : null],
    ["Reply by", ["sent", "viewed", "expired"].includes(offer.status) ? offer.expiry : null],
    [offer.status === "accepted" ? "Accepted" : offer.status === "declined" ? "Declined" : offer.status === "withdrawn" ? "Withdrawn" : "",
      offer.responded_at ? dateTime(offer.responded_at) : null],
  ];
  return (
    <div className="space-y-3 text-sm">
      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${s.pill}`}>
        {s.label}{offer.revision > 1 ? ` · revision ${offer.revision}` : ""}
      </span>
      <dl className="space-y-1.5">
        {rows.filter(([k, v]) => k && v).map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3">
            <dt className="whitespace-nowrap text-gray-500">{k}</dt>
            <dd className="text-right text-gray-800 dark:text-gray-100">{v}</dd>
          </div>
        ))}
      </dl>
      {offer.accepted_name && (
        <p className="rounded-lg bg-green-50 p-3 text-green-800 dark:bg-green-900/30 dark:text-green-200">
          Signed as <span className="font-medium">{offer.accepted_name}</span>
        </p>
      )}
      {offer.decline_reason && (
        <p className="rounded-lg bg-red-50 p-3 text-red-800 dark:bg-red-900/30 dark:text-red-200">
          Their reason: {offer.decline_reason}
        </p>
      )}
      {offer.withdrawn_reason && (
        <p className="rounded-lg bg-gray-50 p-3 text-gray-700 dark:bg-gray-800/50 dark:text-gray-200">
          {offer.status === "reneged" ? "Backed out" : "Withdrawn"}: {offer.withdrawn_reason}
        </p>
      )}
    </div>
  );
}
