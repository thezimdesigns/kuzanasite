import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/** Share-link primitives. Pure (the secret is passed in), so they are unit-tested. */

export const CODE_TTL_MS = 10 * 60_000;
export const CODE_MAX_ATTEMPTS = 5;
export const VISIT_TTL_SECONDS = 60 * 60;
export const DEFAULT_LINK_DAYS = 30;

/** The secret part of a link: 32 random bytes. Only its hash is stored. */
export const newToken = () => randomBytes(32).toString("base64url");

/** SHA-256 of a token, as stored in ShareLink.tokenHash. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** A plausible token shape, checked before any database lookup. */
export const looksLikeToken = (t: string) => /^[A-Za-z0-9_-]{43}$/.test(t);

/** A six-digit code with no modulo bias. */
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

/** Codes are short, so they are hashed with a key (HMAC) bound to the link: a leaked table cannot be brute-forced offline. */
export const hashCode = (code: string, linkId: string, secret: string) =>
  createHmac("sha256", `${secret}:share-code`).update(`${linkId}:${code}`).digest("hex");

export function codeMatches(given: string, linkId: string, storedHash: string, secret: string) {
  const clean = given.replace(/\D/g, "");
  if (clean.length !== 6) return false;
  const a = Buffer.from(hashCode(clean, linkId, secret));
  const b = Buffer.from(storedHash);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The name of the one-visit cookie for a link (scoped by name and by path). */
export const visitCookieName = (linkId: string) => `kzs_${linkId.slice(-12)}`;

export type LinkState = { expiresAt: Date; revokedAt: Date | null };

/** Why a link cannot be used, or null when it can. */
export function linkProblem(link: LinkState | null, now = new Date()): "missing" | "revoked" | "expired" | null {
  if (!link) return "missing";
  if (link.revokedAt) return "revoked";
  if (link.expiresAt.getTime() <= now.getTime()) return "expired";
  return null;
}

export type CodeState = { expiresAt: Date; attempts: number; usedAt: Date | null };

/** Why a code cannot be tried, or null when it can. */
export function codeProblem(code: CodeState | null, now = new Date()): "none" | "used" | "expired" | "locked" | null {
  if (!code) return "none";
  if (code.usedAt) return "used";
  if (code.attempts >= CODE_MAX_ATTEMPTS) return "locked";
  if (code.expiresAt.getTime() <= now.getTime()) return "expired";
  return null;
}
