"use client";

import { useEffect, useState } from "react";
import type { RejectionReason } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";

let cache: Promise<RejectionReason[]> | null = null;

/** Why a candidate was rejected: a fixed list, kept private, used in hiring reports. */
export function useRejectionReasons(): RejectionReason[] {
  const [reasons, setReasons] = useState<RejectionReason[]>([]);
  useEffect(() => {
    cache ??= atsApi.rejectionReasons().catch(() => {
      cache = null;
      return [];
    });
    cache.then(setReasons);
  }, []);
  return reasons;
}
