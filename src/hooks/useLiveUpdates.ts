"use client";

import { useEffect, useRef } from "react";
import { live, type LiveEvent } from "@/lib/live";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";

interface Options {
  /** Wait this long after the last matching change before reloading (bursts become one reload). */
  delay?: number;
  /** Reload at least this often while changes keep coming. */
  maxWait?: number;
  enabled?: boolean;
}

/**
 * Re-run `onChange` when a teammate or the system changes something this screen shows.
 * `match` picks the signals that matter; "resync" (after a reconnect) always counts.
 */
export function useLiveUpdates(
  match: (e: LiveEvent) => boolean,
  onChange: () => void,
  { delay = 600, maxWait = 3000, enabled = true }: Options = {},
) {
  const { isAuthenticated } = useRecruiterAuth();
  const matchRef = useRef(match);
  const changeRef = useRef(onChange);
  useEffect(() => {
    matchRef.current = match;
    changeRef.current = onChange;
  });

  useEffect(() => {
    if (!isAuthenticated || !enabled) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let firstAt = 0;
    const fire = () => {
      timer = null;
      firstAt = 0;
      changeRef.current();
    };
    const unsubscribe = live.subscribe((e) => {
      if (e.t !== "resync" && !matchRef.current(e)) return;
      const now = Date.now();
      if (!firstAt) firstAt = now;
      if (timer) clearTimeout(timer);
      timer = setTimeout(fire, now - firstAt >= maxWait ? 0 : delay);
    });
    return () => {
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [isAuthenticated, enabled, delay, maxWait]);
}
