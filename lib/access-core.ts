import { createHmac } from "node:crypto";

/**
 * Privacy-respecting access logging: patterns, not people. Pure functions (unit-tested).
 * No full IP address or full browser string is ever kept.
 */

export const ACCESS_KEEP_DAYS = 90;
/** The network hash key changes every 30 days, so visits cannot be linked across longer periods. */
export const HASH_PERIOD_DAYS = 30;

/** An address shortened to its network: IPv4 /24 (a.b.c.0), IPv6 /48 (first three groups). Null when not an IP. */
export function networkOf(ip: string): string | null {
  const v = ip.trim();
  const v4 = v.replace(/^::ffff:/i, "");
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v4)) {
    const parts = v4.split(".").map(Number);
    if (parts.some((n) => n > 255)) return null;
    return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
  }
  if (v.includes(":") && /^[0-9a-f:]+$/i.test(v)) {
    // Expand "::" so the first three groups are real groups.
    const [head, tail = ""] = v.split("::");
    const h = head ? head.split(":") : [];
    const t = tail ? tail.split(":") : [];
    const groups = v.includes("::") ? [...h, ...Array(8 - h.length - t.length).fill("0"), ...t] : h;
    if (groups.length !== 8) return null;
    return `${groups
      .slice(0, 3)
      .map((g) => g.toLowerCase().replace(/^0+(?=.)/, ""))
      .join(":")}::/48`;
  }
  return null;
}

/** Which 30-day period a moment falls in (part of the hash key). */
export const hashPeriod = (now: Date) => Math.floor(now.getTime() / (HASH_PERIOD_DAYS * 86_400_000));

/** Keyed, rotating hash of the visitor's network. Same network in the same period gives the same value. */
export function networkHash(ip: string, secret: string, now = new Date()): string | null {
  const net = networkOf(ip);
  if (!net) return null;
  return createHmac("sha256", `${secret}:share-access:${hashPeriod(now)}`)
    .update(net)
    .digest("base64url")
    .slice(0, 16);
}

/** Device type and browser family only, e.g. { deviceClass: "phone", browserFamily: "Chrome on Android" }. */
export function deviceInfo(ua: string | null | undefined): { deviceClass: string; browserFamily: string } {
  const s = ua ?? "";
  const deviceClass = /iPad|Tablet|(Android(?!.*Mobile))/i.test(s) ? "tablet" : /Mobi|iPhone|Android/i.test(s) ? "phone" : s ? "desktop" : "unknown";
  const browser = /Edg\//.test(s)
    ? "Edge"
    : /OPR\/|Opera/.test(s)
      ? "Opera"
      : /SamsungBrowser/.test(s)
        ? "Samsung Internet"
        : /Firefox\//.test(s)
          ? "Firefox"
          : /Chrome\//.test(s)
            ? "Chrome"
            : /Safari\//.test(s)
              ? "Safari"
              : "Other";
  const os = /Android/.test(s)
    ? "Android"
    : /iPhone|iPad|iOS/.test(s)
      ? "iOS"
      : /Windows/.test(s)
        ? "Windows"
        : /Mac OS X|Macintosh/.test(s)
          ? "macOS"
          : /Linux/.test(s)
            ? "Linux"
            : "";
  return { deviceClass, browserFamily: os ? `${browser} on ${os}` : browser };
}

/** Two-letter country from Cloudflare's CF-IPCountry header; nothing for unknown or Tor ("XX", "T1"). */
export function countryOf(header: string | null | undefined): string | null {
  const c = (header ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(c) && c !== "XX" ? c : null;
}

export type AccessRow = { at: Date; event: "CODE_SENT" | "CODE_WRONG" | "OPENED" | "FILE" | "REFUSED"; networkHash: string | null; country: string | null };

/** Patterns worth a look. They inform the team; they never block anyone on their own. */
export function accessFlags(rows: AccessRow[], now = new Date()): string[] {
  const flags: string[] = [];
  const opens = rows.filter((r) => r.event === "OPENED" || r.event === "FILE");
  // Several networks in one day: the link (and the inbox) may be in more hands than expected.
  const byDay = new Map<string, Set<string>>();
  for (const r of opens) {
    if (!r.networkHash) continue;
    const day = r.at.toISOString().slice(0, 10);
    byDay.set(day, (byDay.get(day) ?? new Set()).add(r.networkHash));
  }
  if ([...byDay.values()].some((s) => s.size >= 3)) flags.push("Opened from 3 or more networks in a day");
  // A country not seen before the most recent open.
  const sorted = [...opens].filter((r) => r.country).sort((a, b) => a.at.getTime() - b.at.getTime());
  if (sorted.length >= 2) {
    const last = sorted[sorted.length - 1];
    if (!sorted.slice(0, -1).some((r) => r.country === last.country)) flags.push(`New country: ${last.country}`);
  }
  const wrong = rows.filter((r) => r.event === "CODE_WRONG" && now.getTime() - r.at.getTime() < 7 * 86_400_000).length;
  if (wrong >= 5) flags.push("Repeated wrong codes this week");
  const sent = rows.filter((r) => r.event === "CODE_SENT").length;
  if (sent >= 3 && opens.length === 0) flags.push("Codes requested but never used");
  return flags;
}

/** "jane@example.org" → "j•••@example.org" for the code page. */
export function maskEmail(email: string) {
  const [user, domain] = email.split("@");
  if (!domain) return "•••";
  return `${user.slice(0, 1)}•••@${domain}`;
}
