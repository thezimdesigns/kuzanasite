import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/** Short signed passes (HMAC-SHA256 with the app secret), e.g. a private link's one-hour visit. */

function secret() {
  const s = process.env.BETTER_AUTH_SECRET;
  if (!s) throw new Error("BETTER_AUTH_SECRET is not set.");
  return s;
}

const sign = (body: string) => createHmac("sha256", `${secret()}:signed-pass`).update(body).digest("base64url");

/** `payload` plus an expiry, as "<data>.<signature>". */
export function signToken(payload: Record<string, unknown>, ttlSeconds: number) {
  const body = Buffer.from(JSON.stringify({ ...payload, x: Math.floor(Date.now() / 1000) + ttlSeconds })).toString("base64url");
  return `${body}.${sign(body)}`;
}

/** The payload when the signature is right and it has not expired; otherwise null. */
export function verifyToken<T extends Record<string, unknown>>(token: string): T | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(body));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString()) as T & { x?: number };
    if (typeof data.x !== "number" || data.x < Date.now() / 1000) return null;
    return data;
  } catch {
    return null;
  }
}
