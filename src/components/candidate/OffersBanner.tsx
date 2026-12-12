"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileSignature } from "lucide-react";
import { offersApi, type CandidateOffer } from "@/lib/offersApi";

/** Offers waiting for the candidate's reply, above their applications. */
export default function OffersBanner() {
  const [offers, setOffers] = useState<CandidateOffer[]>([]);
  useEffect(() => {
    offersApi
      .mine()
      .then((r) => setOffers(r.offers.filter((o) => o.can_respond)))
      .catch(() => setOffers([]));
  }, []);
  if (!offers.length) return null;
  return (
    <div className="mb-4 space-y-2">
      {offers.map((o) => (
        <div
          key={o.key}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 p-4 dark:border-green-900 dark:bg-green-900/20"
        >
          <div className="flex items-center gap-3">
            <FileSignature className="h-5 w-5 text-green-700" />
            <div className="text-sm">
              <p className="font-medium text-gray-900 dark:text-gray-100">
                Job offer from {o.company_name}: {o.job_title}
              </p>
              <p className="text-gray-600 dark:text-gray-300">Reply by {o.expiry}</p>
            </div>
          </div>
          <Link
            href={`/candidate/offers/${o.key}`}
            className="rounded-lg bg-green-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-green-700"
          >
            View offer
          </Link>
        </div>
      ))}
    </div>
  );
}
