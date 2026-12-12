import "server-only";
import { BRAND_FOOTER_HTML, BRAND_FOOTER_TEXT } from "@/lib/email/brand-footer";
import { db } from "@/lib/db";
import { EMAIL_BY_KIND, type EmailKind } from "@/lib/email/catalog";

/**
 * Email settings staff control in admin → Email, stored as site settings.
 * Keys and secrets never live here: they stay in the server environment.
 */

export const SENDING_KEY = "email.sending";
export const emailKey = (kind: EmailKind) => `email.t.${kind}`;

export type Provider = "auto" | "ses" | "resend";

export type SendingSettings = {
  provider: Provider;
  fromName: string;
  fromAddress: string;
  replyTo: string;
  teamInbox: string;
};

export type EmailOverride = {
  enabled?: boolean;
  /** Comma-separated recipients for team alerts; empty means the team inbox. */
  to?: string;
  subject?: string;
  title?: string;
  body?: string;
  ctaLabel?: string;
};

const parse = <T>(value: string | undefined | null): Partial<T> => {
  try {
    return value ? (JSON.parse(value) as Partial<T>) : {};
  } catch {
    return {};
  }
};

/** Environment values are the defaults; anything saved in the admin wins. */
export async function getSendingSettings(): Promise<SendingSettings> {
  const row = await db.siteSetting.findUnique({ where: { key: SENDING_KEY } }).catch(() => null);
  const saved = parse<SendingSettings>(row?.value);
  const envProvider = process.env.EMAIL_PROVIDER as Provider | undefined;
  return {
    provider: saved.provider || (envProvider && ["auto", "ses", "resend"].includes(envProvider) ? envProvider : "auto"),
    fromName: saved.fromName || process.env.SES_FROM_NAME || "KUZANA SCEEZ",
    fromAddress: saved.fromAddress || process.env.EMAIL_FROM || process.env.SES_FROM_EMAIL || "noreply@kuzana.org.zw",
    replyTo: saved.replyTo ?? process.env.SES_REPLY_TO_EMAIL ?? "",
    teamInbox: saved.teamInbox || process.env.NOTIFY_EMAIL || process.env.SES_REPLY_TO_EMAIL || "technical-partner@kuzana.org.zw",
  };
}

export async function getEmailOverride(kind: EmailKind): Promise<EmailOverride> {
  const row = await db.siteSetting.findUnique({ where: { key: emailKey(kind) } }).catch(() => null);
  return parse<EmailOverride>(row?.value);
}

export async function getAllEmailOverrides(): Promise<Partial<Record<EmailKind, EmailOverride>>> {
  const rows = await db.siteSetting.findMany({ where: { key: { startsWith: "email.t." } } });
  return Object.fromEntries(rows.map((r) => [r.key.slice("email.t.".length), parse<EmailOverride>(r.value)]));
}

/** On unless staff switched it off. */
export const isEnabled = (o: EmailOverride) => o.enabled !== false;

/** The wording to use: staff edits where given, otherwise the built-in defaults. */
export function resolveWording(kind: EmailKind, o: EmailOverride) {
  const d = EMAIL_BY_KIND[kind].defaults ?? { subject: "", title: "", body: "" };
  return {
    subject: o.subject?.trim() || d.subject,
    title: o.title?.trim() || d.title,
    body: o.body?.trim() || d.body,
    ctaLabel: o.ctaLabel?.trim() || d.ctaLabel,
  };
}

/** Splits "a@x.org, b@y.org" into addresses. */
export const splitAddresses = (s: string | undefined) =>
  (s ?? "")
    .split(/[,;\s]+/)
    .map((a) => a.trim())
    .filter((a) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a));

/** Emails sent per kind in the last `days` days, for admin → Email. */
export async function sentCounts(days = 30) {
  const since = new Date(Date.now() - days * 864e5);
  const rows = await db.emailLog.groupBy({ by: ["kind"], where: { createdAt: { gte: since }, status: "SENT" }, _count: true });
  return Object.fromEntries(rows.map((c) => [c.kind, c._count])) as Record<string, number>;
}

// ---------------------------------------------------------------------------
// Footer on emails to the public (confirmations, messages, exhibitor digests)
// ---------------------------------------------------------------------------

export const FOOTER_KEY = "email.footer";
/** html is sanitised, with images on our own storage, when it is saved. */
export type EmailFooterSettings = { enabled: boolean; html: string };

export async function getEmailFooterSettings(): Promise<EmailFooterSettings & { isDefault: boolean }> {
  const row = await db.siteSetting.findUnique({ where: { key: FOOTER_KEY } }).catch(() => null);
  const saved = parse<EmailFooterSettings>(row?.value);
  const html = saved.html?.trim();
  // Until staff design their own, every email carries the KUZANA logo footer.
  return { enabled: saved.enabled !== false, html: html || BRAND_FOOTER_HTML, isDefault: !html };
}

/** The footer for an automatic email, or undefined when switched off. */
export async function emailFooter(): Promise<{ html: string; text: string } | undefined> {
  const s = await getEmailFooterSettings();
  if (!s.enabled || !s.html.trim()) return undefined;
  if (s.isDefault) return { html: BRAND_FOOTER_HTML, text: BRAND_FOOTER_TEXT };
  const { htmlToText } = await import("@/lib/email/footer");
  return { html: s.html, text: htmlToText(s.html) };
}
