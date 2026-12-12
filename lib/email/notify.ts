import "server-only";
import { after } from "next/server";
import { EMAIL_BY_KIND, fillTemplate, type EmailKind } from "@/lib/email/catalog";
import { emailConfigured, logSkipped, sendEmail, teamInbox } from "@/lib/email/send";
import { emailFooter, getEmailOverride, isEnabled, resolveWording, splitAddresses } from "@/lib/email/settings";
import { layout } from "@/lib/email/templates";
import { siteUrl } from "@/lib/site";

type Row = [label: string, value: string | null | undefined];

/** Plain "Label: value" lines, skipping empty answers. */
const rowsText = (rows: Row[]) =>
  rows
    .filter(([, v]) => v && v.trim())
    .map(([k, v]) => `${k}: ${v!.trim()}`)
    .join("\n\n");

/**
 * Tells the team about a form submission, after the response is sent so the
 * visitor never waits on email. Replies go straight to the person who wrote in.
 * Staff can switch each alert off or send it to other people (admin → Email).
 */
export function notifyTeam(opts: { kind: EmailKind; subject: string; intro: string; rows: Row[]; adminPath: string; replyTo?: string | null }) {
  if (!emailConfigured()) return;
  after(async () => {
    const o = await getEmailOverride(opts.kind);
    const subject = `[KUZANA] ${opts.subject}`;
    if (!isEnabled(o)) return logSkipped(opts.kind, "team", subject, "Switched off in admin");
    const recipients = splitAddresses(o.to);
    const to = recipients.length ? recipients : [await teamInbox()];
    const { html, text } = layout({
      title: opts.subject,
      body: `${opts.intro}\n\n${rowsText(opts.rows)}`,
      ctaUrl: siteUrl(opts.adminPath),
      ctaLabel: "Open in admin",
      footer: await emailFooter(),
    });
    for (const address of to) await sendEmail({ kind: opts.kind, to: address, subject, html, text, replyTo: opts.replyTo ?? undefined });
  });
}

/**
 * A short "we got it" email to the person who filled in a form (only when they
 * gave an email). The wording comes from admin → Email, filled with vars.
 */
export function confirmToSender(opts: { kind: EmailKind; to: string | null | undefined; vars: Record<string, string | null | undefined>; ctaPath?: string }) {
  if (!opts.to || !emailConfigured()) return;
  const to = opts.to;
  after(async () => {
    const o = await getEmailOverride(opts.kind);
    const w = resolveWording(opts.kind, o);
    const subject = fillTemplate(w.subject, opts.vars);
    if (!isEnabled(o)) return logSkipped(opts.kind, to, subject, "Switched off in admin");
    const { html, text } = layout({
      title: fillTemplate(w.title, opts.vars),
      body: fillTemplate(w.body, opts.vars),
      ctaUrl: opts.ctaPath && w.ctaLabel ? siteUrl(opts.ctaPath) : null,
      ctaLabel: w.ctaLabel,
      footer: await emailFooter(),
    });
    await sendEmail({ kind: opts.kind, to, subject, html, text });
  });
}

/** Whether staff left this email switched on. */
export async function emailEnabled(kind: EmailKind) {
  return EMAIL_BY_KIND[kind].toggle ? isEnabled(await getEmailOverride(kind)) : true;
}
