"use client";

import { useEffect, useRef } from "react";

// Open dialogs, oldest first: Escape closes only the newest (a dialog opened over another).
const open: symbol[] = [];

/** Close a dialog with the Escape key. */
export function useEscape(onClose: () => void, enabled = true) {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    if (!enabled) return;
    const me = Symbol("dialog");
    open.push(me);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || open[open.length - 1] !== me) return;
      e.preventDefault();
      latest.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      const i = open.indexOf(me);
      if (i >= 0) open.splice(i, 1);
    };
  }, [enabled]);
}
