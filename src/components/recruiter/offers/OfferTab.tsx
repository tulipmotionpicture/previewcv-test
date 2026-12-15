"use client";

import { useCallback, useEffect, useState } from "react";
import { FileSignature } from "lucide-react";
import { OFFER_STATUS, offersApi, type ApplicationOffers } from "@/lib/offersApi";
import { BTN_PRIMARY, BTN_SECONDARY, dateTime, shortDate } from "../ats/atsUi";
import OfferDialog from "./OfferDialog";

interface Props {
  applicationId: number;
  onChanged: () => void;
  /** Bumped when someone picks the Offer stage: open the offer (or the draft) at once. */
  startOffer?: number;
  /** Shown when the candidate isn't at Offer yet: move them there with no letter. */
  onMoveWithoutLetter?: () => void;
}

/** The offer for one application, in the candidate panel. Candidates reach the Offer stage when
 *  their letter is sent, which is also when they're told. */
export default function OfferTab({ applicationId, onChanged, startOffer = 0, onMoveWithoutLetter }: Props) {
  const [data, setData] = useState<ApplicationOffers | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [started, setStarted] = useState(0);

  const load = useCallback(() => {
    offersApi.forApplication(applicationId).then(setData).catch(() => setFailed(true));
  }, [applicationId]);
  useEffect(load, [load]);

  // Picking the Offer stage opens the offer: a waiting draft, or a new one if one can be made.
  // An offer already out just shows here.
  useEffect(() => {
    if (!data || !startOffer || startOffer === started) return;
    setStarted(startOffer);
    const hasDraft = data.offers.some((o) => o.status === "draft");
    const out = data.offers.some((o) => o.status === "sent" || o.status === "viewed");
    if (hasDraft || (!out && data.can_make)) setOpen(true);
  }, [data, startOffer, started]);

  if (failed) return <p className="text-sm text-gray-500">Offers aren&apos;t available right now.</p>;
  if (!data) return <p className="text-sm text-gray-500">Loading...</p>;

  const draft = data.offers.find((o) => o.status === "draft");
  const latest = data.offers.find((o) => o.status !== "draft");

  return (
    <div className="space-y-3">
      {latest ? (
        <div className="rounded-lg border border-gray-200 p-4 text-sm dark:border-gray-700">
          <div className="flex items-center justify-between">
            <span className="font-medium text-gray-900 dark:text-gray-100">
              Offer{latest.revision > 1 ? ` (revision ${latest.revision})` : ""}
            </span>
            <span className={`rounded-full px-2 py-0.5 text-xs ${OFFER_STATUS[latest.status].pill}`}>
              {OFFER_STATUS[latest.status].label}
            </span>
          </div>
          <p className="mt-2 text-gray-700 dark:text-gray-300">
            {latest.summary.salary}
            {latest.summary.start_date ? ` · starts ${latest.summary.start_date}` : ""}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Sent {dateTime(latest.sent_at)}
            {latest.viewed_at ? ` · opened ${dateTime(latest.viewed_at)}` : ""}
            {["sent", "viewed"].includes(latest.status) ? ` · reply by ${latest.expiry}` : ""}
          </p>
          {latest.decline_reason && <p className="mt-2 text-xs text-red-700">Reason: {latest.decline_reason}</p>}
        </div>
      ) : (
        <p className="text-sm text-gray-500">{data.blocked_reason || "No offer yet."}</p>
      )}
      {draft && <p className="text-xs text-amber-700">A draft offer hasn&apos;t been sent yet.</p>}
      {data.auto_close_at && (
        <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
          If no revised offer is sent, the application closes automatically on {shortDate(data.auto_close_at)}.
        </p>
      )}
      <button
        className={`${latest && !draft ? BTN_SECONDARY : BTN_PRIMARY} w-full justify-center`}
        onClick={() => setOpen(true)}
        disabled={!latest && !draft && !data.can_make}
      >
        <FileSignature className="h-4 w-4" />
        {draft ? "Continue the draft" : latest ? "Open the offer" : "Make an offer"}
      </button>
      {!latest && (
        <p className="text-xs text-gray-500">
          The candidate is told when the letter is sent, with the letter attached.
        </p>
      )}
      {onMoveWithoutLetter && (
        <button className="text-xs font-medium text-primary-blue hover:underline" onClick={onMoveWithoutLetter}>
          Move to Offer without a letter
        </button>
      )}
      {open && (
        <OfferDialog
          applicationId={applicationId}
          onClose={() => {
            setOpen(false);
            load();
          }}
          onChanged={() => {
            load();
            onChanged();
          }}
        />
      )}
    </div>
  );
}
