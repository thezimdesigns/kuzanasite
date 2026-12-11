import "server-only";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { db } from "@/lib/db";
import type { EmailKind } from "@/lib/email/catalog";
import { getSendingSettings, type SendingSettings } from "@/lib/email/settings";

/**
 * Outgoing email through Amazon SES or Resend. Staff choose the provider,
 * sender and team inbox in admin → Email; keys stay in the environment:
 *   SES: AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
 *   Resend: RESEND_KEY
 * "auto" uses SES when its keys are set, otherwise Resend.
 *
 * sendEmail never throws, so an email outage never breaks a page or a form.
 * Every attempt is written to EmailLog.
 */

const resendKey = () => process.env.RESEND_KEY || process.env.RESEND_API_KEY;
export const sesConfigured = () => !!(process.env.AWS_REGION && process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY);
export const resendConfigured = () => !!resendKey();

export function emailConfigured() {
  return sesConfigured() || resendConfigured();
}

/** Which provider a send would use right now, or null when none is usable. */
export function activeProvider(s: Pick<SendingSettings, "provider">): "ses" | "resend" | null {
  if (s.provider === "ses") return sesConfigured() ? "ses" : null;
  if (s.provider === "resend") return resendConfigured() ? "resend" : null;
  return sesConfigured() ? "ses" : resendConfigured() ? "resend" : null;
}

/** Where form notifications go when an email has no recipients of its own. */
export async function teamInbox() {
  return (await getSendingSettings()).teamInbox;
}

export type EmailInput = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Replies go here instead of the default reply address (e.g. the visitor who filled in a form). */
  replyTo?: string;
  unsubscribeUrl?: string;
  /** Which email this is, for the log. */
  kind?: EmailKind;
};

type Result = { ok: boolean; messageId?: string; error?: string };

export async function sendEmail(input: EmailInput) {
  const settings = await getSendingSettings();
  const provider = activeProvider(settings);
  let result: Result;
  if (provider === "ses") result = await sendWithSes(input, settings);
  else if (provider === "resend") result = await sendWithResend(input, settings);
  else result = { ok: false, error: "No email provider is set up" };
  await log(input, provider, result);
  return result.ok;
}

/** Records an email that was deliberately not sent (switched off, no address). */
export async function logSkipped(kind: EmailKind, to: string, subject: string, reason: string) {
  await log({ kind, to, subject, html: "", text: "" }, null, { ok: false, error: reason }, "SKIPPED");
}

async function log(input: EmailInput, provider: string | null, r: Result, status?: "SKIPPED") {
  await db.emailLog
    .create({
      data: {
        kind: input.kind ?? "other",
        to: input.to.slice(0, 320),
        subject: input.subject.slice(0, 300),
        provider,
        status: status ?? (r.ok ? "SENT" : "FAILED"),
        messageId: r.messageId ?? null,
        error: r.error?.slice(0, 500) ?? null,
      },
    })
    .catch((e) => console.error("Email log failed", e));
}

const from = (s: SendingSettings) => `${s.fromName} <${s.fromAddress}>`;

async function sendWithResend({ to, subject, text, html, replyTo, unsubscribeUrl }: EmailInput, s: SendingSettings): Promise<Result> {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: from(s),
        to: [to],
        subject,
        html,
        text,
        reply_to: replyTo || s.replyTo || undefined,
        headers: unsubscribeUrl ? { "List-Unsubscribe": `<${unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : undefined,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      const body = (await res.text()).slice(0, 300);
      console.error("Resend send failed", res.status, body);
      return { ok: false, error: `Resend ${res.status}: ${body}` };
    }
    const json = (await res.json().catch(() => ({}))) as { id?: string };
    return { ok: true, messageId: json.id };
  } catch (error) {
    console.error("Resend send failed", error);
    return { ok: false, error: error instanceof Error ? error.message : "Resend error" };
  }
}

let ses: SESv2Client | null = null;
export const sesClient = () => (ses ??= new SESv2Client({ region: process.env.AWS_REGION }));

async function sendWithSes({ to, subject, text, html, replyTo, unsubscribeUrl }: EmailInput, s: SendingSettings): Promise<Result> {
  const reply = replyTo || s.replyTo;
  try {
    const out = await sesClient().send(
      new SendEmailCommand({
        FromEmailAddress: from(s),
        Destination: { ToAddresses: [to] },
        ReplyToAddresses: reply ? [reply] : undefined,
        Content: {
          Simple: {
            Subject: { Data: subject, Charset: "UTF-8" },
            Body: { Text: { Data: text, Charset: "UTF-8" }, Html: { Data: html, Charset: "UTF-8" } },
            Headers: unsubscribeUrl
              ? [
                  { Name: "List-Unsubscribe", Value: `<${unsubscribeUrl}>` },
                  { Name: "List-Unsubscribe-Post", Value: "List-Unsubscribe=One-Click" },
                ]
              : undefined,
          },
        },
      }),
    );
    return { ok: true, messageId: out.MessageId };
  } catch (error) {
    console.error("SES send failed", error);
    const e = error as { name?: string; message?: string };
    return { ok: false, error: `${e.name ?? "SES"}: ${e.message ?? "send failed"}` };
  }
}
