// src/lib/sso/config.ts

/**
 * Origins that are permitted to participate in SSO.
 * MUST match the backend SSO_ALLOWED_ORIGINS env var AND the
 * letsmakecv frontend's copy of this list byte-for-byte.
 */
export const SSO_ALLOWED_ORIGINS = [
  "https://letsmakecv.com",
  "https://www.letsmakecv.com",
  "https://previewcv.com",
  "https://www.previewcv.com",
  "http://localhost:3000",
  "http://localhost:3001",
  // Staging (Dokploy): its own pair, so staging never hands sessions to production.
  "https://staging.letsmakecv.com",
  "https://staging.previewcv.com",
] as const;

/**
 * Map every allowed origin to its peer.
 * - apex ↔ apex
 * - www  ↔ www
 * - localhost: letsmakecv runs on :3000, previewcv runs on :3001.
 */
export const SSO_PEER: Record<string, string | null> = {
  "https://letsmakecv.com": "https://previewcv.com",
  "https://www.letsmakecv.com": "https://www.previewcv.com",
  "https://previewcv.com": "https://letsmakecv.com",
  "https://www.previewcv.com": "https://www.letsmakecv.com",
  "http://localhost:3000": "http://localhost:3001",
  "http://localhost:3001": "http://localhost:3000",
  "https://staging.letsmakecv.com": "https://staging.previewcv.com",
  "https://staging.previewcv.com": "https://staging.letsmakecv.com",
};

/**
 * Raw backend API base URL from env. Other modules in this repo may rely on
 * this being set without a trailing /api/v1 (see src/lib/api.ts which appends
 * /api/v1 itself), so we keep it as-is.
 */
export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "https://letsmakecv.tulip-software.com").trim();

/**
 * Build a backend URL for an SSO endpoint regardless of whether
 * NEXT_PUBLIC_API_URL ends with /api/v1 or not, or has a trailing slash.
 *
 * Example: apiUrl("auth/sso/ticket")
 *   env="https://x.com"            -> "https://x.com/api/v1/auth/sso/ticket"
 *   env="https://x.com/"           -> "https://x.com/api/v1/auth/sso/ticket"
 *   env="https://x.com/api/v1"     -> "https://x.com/api/v1/auth/sso/ticket"
 *   env="https://x.com/api/v1/"    -> "https://x.com/api/v1/auth/sso/ticket"
 *   env=" https://x.com/api/v1/ "  -> "https://x.com/api/v1/auth/sso/ticket"
 */
export function apiUrl(path: string): string {
  let base = API_BASE_URL.replace(/\/+$/, ""); // strip trailing slashes
  if (/\/api\/v1$/i.test(base)) {
    base = base.replace(/\/api\/v1$/i, "");
  }
  const cleanPath = path.replace(/^\/+/, ""); // strip leading slashes
  return `${base}/api/v1/${cleanPath}`;
}

/** Hard timeout for the SSO bootstrap iframe (ms). */
export const SSO_BOOTSTRAP_TIMEOUT_MS = 3000;

/** localStorage keys – keep identical to what /auth/login uses today. */
export const LS_ACCESS_TOKEN = "access_token";
export const LS_REFRESH_TOKEN = "refresh_token";
export const LS_USER_TYPE = "user_type";

/**
 * Recruiter session token key. Candidate SSO must NOT run when a recruiter is
 * logged in, otherwise the cross-site handoff clobbers the recruiter session.
 */
export const LS_RECRUITER_ACCESS_TOKEN = "recruiter_access_token";

/** Normalize an origin string the same way the backend does. */
export function normalizeOrigin(o: string | null | undefined): string | null {
  if (!o) return null;
  return o.trim().replace(/\/+$/, "").toLowerCase();
}

/** Get the current page's normalized origin (browser only). */
export function currentOrigin(): string | null {
  if (typeof window === "undefined") return null;
  return normalizeOrigin(window.location.origin);
}

/** Get the peer origin for the current site (or null if none). */
export function peerOriginForCurrentSite(): string | null {
  const here = currentOrigin();
  if (!here) return null;
  return SSO_PEER[here] ?? null;
}

/** Allowlist membership check. */
export function isAllowedOrigin(o: string | null): o is string {
  return !!o && (SSO_ALLOWED_ORIGINS as readonly string[]).includes(o);
}
