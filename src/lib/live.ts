// Live updates for the recruiter area: one shared stream from GET /api/v1/recruiters/live
// (Server-Sent Events, read with fetch so the bearer token goes in a header, not the URL).
// The stream carries "this changed" signals with ids only; screens re-fetch what they show.
//
// - Opens when the first screen subscribes and closes a few seconds after the last leaves.
// - Reconnects with backoff (the server also ends each stream after ~25 min); after any
//   reconnect it emits "resync" so screens reload once, covering anything missed.
// - A 401 refreshes the session once; a 404 means live updates are off on the server.

import { API_BASE_URL, api } from "./api";

export type LiveEventType =
  | "ready"
  | "resync"
  | "application"
  | "interview"
  | "note"
  | "message"
  | "job"
  | "stages"
  | "invitation"
  | "requisition"
  | "notification";

export interface LiveEvent {
  t: LiveEventType;
  job?: number;
  app?: number;
  iv?: number;
  /** Job request id (requisition events and notes on a request). */
  req?: number;
}

type Listener = (e: LiveEvent) => void;

const TOKEN_KEY = "recruiter_access_token";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class LiveClient {
  private listeners = new Set<Listener>();
  private running = false;
  private abort: AbortController | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private disabled = false;

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    if (!this.running && !this.disabled) void this.run();
    return () => {
      this.listeners.delete(fn);
      if (this.listeners.size === 0 && !this.stopTimer) {
        // Brief grace so moving between screens doesn't reconnect.
        this.stopTimer = setTimeout(() => {
          this.stopTimer = null;
          if (this.listeners.size === 0) this.abort?.abort();
        }, 5000);
      }
    };
  }

  private emit(e: LiveEvent) {
    this.listeners.forEach((fn) => {
      try {
        fn(e);
      } catch {
        /* one screen's handler mustn't stop the others */
      }
    });
  }

  private async run() {
    this.running = true;
    let delay = 1000;
    let connectedBefore = false;
    let refreshed = false;
    try {
      while (this.listeners.size > 0) {
        const token = typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null;
        if (!token) {
          await sleep(5000);
          continue;
        }
        this.abort = new AbortController();
        try {
          const res = await fetch(`${API_BASE_URL}/api/v1/recruiters/live`, {
            headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
            signal: this.abort.signal,
            cache: "no-store",
          });
          if (res.status === 401 && !refreshed) {
            refreshed = true;
            if (await api.refreshRecruiterSession()) continue;
          }
          if (res.status === 404) {
            this.disabled = true; // switched off on the server
            return;
          }
          if (!res.ok || !res.body) throw new Error(`live ${res.status}`);
          refreshed = false;
          delay = 1000;
          await this.read(res.body, () => {
            if (connectedBefore) this.emit({ t: "resync" });
            connectedBefore = true;
          });
        } catch {
          if (this.abort?.signal.aborted && this.listeners.size === 0) return;
        }
        if (this.listeners.size === 0) return;
        await sleep(delay);
        delay = Math.min(delay * 2, 30_000);
      }
    } finally {
      this.running = false;
      this.abort = null;
    }
  }

  private async read(body: ReadableStream<Uint8Array>, onReady: () => void) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      buf += decoder.decode(value, { stream: true });
      let cut: number;
      while ((cut = buf.indexOf("\n\n")) !== -1) {
        const block = buf.slice(0, cut);
        buf = buf.slice(cut + 2);
        const data = block
          .split("\n")
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trim())
          .join("");
        if (!data) continue; // comment / heartbeat
        let e: LiveEvent;
        try {
          e = JSON.parse(data);
        } catch {
          continue;
        }
        if (e.t === "ready") onReady();
        else this.emit(e);
      }
    }
  }
}

export const live = new LiveClient();
