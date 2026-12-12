"use client";

import { useCallback, useEffect, useState } from "react";
import { OFFER_STATUS, offersApi, type Offer, type OfferStatus } from "@/lib/offersApi";
import { useToast } from "@/context/ToastContext";
import { CARD, errorMessage, shortDate } from "../ats/atsUi";
import OfferDialog from "./OfferDialog";
import OfferTemplatesPanel from "./OfferTemplatesPanel";
import Pager, { usePaged } from "../ats/Pager";

type View = "offers" | "templates";
const FILTERS: (OfferStatus | "")[] = ["", "draft", "sent", "viewed", "accepted", "declined", "expired", "withdrawn", "reneged"];

/** Every offer the company has made, by status, and the letter templates. */
export default function OffersPage() {
  const toast = useToast();
  const [view, setView] = useState<View>("offers");
  const [filter, setFilter] = useState<OfferStatus | "">("");
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [open, setOpen] = useState<number | null>(null);

  const load = useCallback(() => {
    offersApi
      .list()
      .then((r) => {
        setOffers(r.offers.filter((o) => o.status !== "replaced"));
        setCounts(r.counts);
      })
      .catch((e) => toast.error(errorMessage(e, "Couldn't load offers")));
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const shown = (offers || []).filter((o) => !filter || o.status === filter);
  const paged = usePaged(shown, 25, filter);
  const total = Object.entries(counts).filter(([k]) => k !== "replaced").reduce((a, [, n]) => a + n, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Offers</h1>
          <p className="text-sm text-gray-500">
            Make an offer from a candidate in the hiring pipeline. Candidates accept or decline it online.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-gray-200 p-0.5 dark:border-gray-700">
          {(["offers", "templates"] as View[]).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`rounded-md px-3 py-1.5 text-sm ${view === v ? "bg-primary-blue text-white" : "text-gray-600 dark:text-gray-300"}`}
            >
              {v === "offers" ? "Offers" : "Letter templates"}
            </button>
          ))}
        </div>
      </div>

      {view === "templates" && <OfferTemplatesPanel />}

      {view === "offers" && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f || "all"}
                onClick={() => setFilter(f)}
                className={`rounded-full border px-3 py-1 text-xs ${filter === f
                  ? "border-primary-blue bg-primary-blue/10 text-primary-blue"
                  : "border-gray-200 text-gray-600 dark:border-gray-700 dark:text-gray-300"}`}
              >
                {f ? OFFER_STATUS[f].label : "All"} ({f ? counts[f] || 0 : total})
              </button>
            ))}
          </div>
          <div className={`${CARD} overflow-x-auto`}>
            {offers === null ? (
              <p className="p-6 text-sm text-gray-500">Loading...</p>
            ) : shown.length === 0 ? (
              <p className="p-6 text-sm text-gray-500">
                {offers.length === 0
                  ? "No offers yet. Open a candidate in the hiring pipeline and choose Make an offer."
                  : "No offers with this status."}
              </p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-700">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Candidate</th>
                    <th className="px-4 py-2.5 font-medium">Job</th>
                    <th className="px-4 py-2.5 font-medium">Salary</th>
                    <th className="px-4 py-2.5 font-medium">Start</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Sent</th>
                    <th className="px-4 py-2.5 font-medium">Reply by</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.pageItems.map((o) => (
                    <tr
                      key={o.id}
                      onClick={() => setOpen(o.application_id)}
                      className="cursor-pointer border-b border-gray-50 last:border-0 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-800/40"
                    >
                      <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-100">{o.candidate_name}</td>
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-300">{o.job_title}</td>
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-300">{o.summary.salary || "-"}</td>
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-300">{o.summary.start_date || "-"}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2 py-0.5 text-xs ${OFFER_STATUS[o.status].pill}`}>
                          {OFFER_STATUS[o.status].label}
                        </span>
                        {o.revision > 1 && <span className="ml-1 text-xs text-gray-400">rev {o.revision}</span>}
                      </td>
                      <td className="px-4 py-3 text-gray-500">{o.sent_at ? shortDate(o.sent_at) : "-"}</td>
                      <td className="px-4 py-3 text-gray-500">
                        {["sent", "viewed"].includes(o.status) && o.expires_at ? shortDate(o.expires_at) : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <Pager {...paged} onPage={paged.setPage} noun="offer" className="border-t border-gray-100 px-4 py-2 dark:border-gray-700" />
          </div>
        </>
      )}

      {open !== null && <OfferDialog applicationId={open} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  );
}
