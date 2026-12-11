"use server";

import { CreateEmailIdentityCommand, DeleteSuppressedDestinationCommand } from "@aws-sdk/client-sesv2";
import { z } from "zod";
import { adminFormAction, runAdmin } from "@/lib/admin-action";
import { isKuzanaIdentity, isKuzanaRecipient, kuzanaDomains } from "@/lib/aws-ses";
import { db } from "@/lib/db";
import { EMAILS, type EmailKind } from "@/lib/email/catalog";
import { activeProvider, sendEmail, sesClient, sesConfigured } from "@/lib/email/send";
import { emailFooter, emailKey, FOOTER_KEY, getSendingSettings, SENDING_KEY, splitAddresses } from "@/lib/email/settings";
import { prepareFooterHtml } from "@/lib/email/footer";
import { layout } from "@/lib/email/templates";
import { checkbox, optionalEmail, optionalText, requiredText } from "@/lib/forms";

const KINDS = EMAILS.map((e) => e.kind) as [EmailKind, ...EmailKind[]];

const sendingSchema = z.object({
  provider: z.enum(["auto", "ses", "resend"]),
  fromName: requiredText("Sender name", 80),
  fromAddress: z.email("Enter the sender address, e.g. noreply@kuzana.org.zw"),
  replyTo: optionalEmail,
  teamInbox: z.email("Enter the team inbox address"),
});

export const saveSendingSettings = adminFormAction("site", sendingSchema, async (d) => {
  const value = JSON.stringify({ ...d, replyTo: d.replyTo ?? "" });
  await db.siteSetting.upsert({ where: { key: SENDING_KEY }, create: { key: SENDING_KEY, value }, update: { value } });
  return { ok: true, message: "Sending settings saved." };
});

const emailSchema = z.object({
  kind: z.enum(KINDS),
  enabled: checkbox,
  to: optionalText(1000),
  subject: optionalText(200),
  title: optionalText(200),
  body: optionalText(5000),
  ctaLabel: optionalText(60),
});

export const saveEmailSettings = adminFormAction("site", emailSchema, async ({ kind, to, ...d }) => {
  if (to && !splitAddresses(to).length) return { ok: false, message: "Enter one or more email addresses, separated by commas.", errors: { to: "Enter valid email addresses." } };
  const value = JSON.stringify({ ...d, to: to ? splitAddresses(to).join(", ") : "" });
  await db.siteSetting.upsert({ where: { key: emailKey(kind) }, create: { key: emailKey(kind), value }, update: { value } });
  return { ok: true, message: "Email saved." };
});

/** Back to the built-in wording, on, to the team inbox. */
export async function resetEmailSettings(kind: EmailKind) {
  return runAdmin("site", async () => {
    await db.siteSetting.deleteMany({ where: { key: emailKey(kind) } });
    return { ok: true };
  });
}

export async function sendTestEmail(to: string): Promise<{ ok: boolean; message: string }> {
  return runAdmin("site", async (user) => {
    const address = splitAddresses(to)[0] ?? user.email;
    const s = await getSendingSettings();
    const provider = activeProvider(s);
    if (!provider) return { ok: false, message: "No email provider is set up. Add the SES or Resend keys on the server." };
    const { html, text } = layout({
      title: "Test email",
      body: `This is a test from the KUZANA website admin, sent by ${user.name} through ${provider === "ses" ? "Amazon SES" : "Resend"}.\n\nIf you can read this, email is working. The footer below is the one visitors see.`,
      footer: await emailFooter(),
    });
    const ok = await sendEmail({ kind: "test", to: address, subject: "KUZANA website: test email", html, text });
    return ok
      ? { ok, message: `Sent to ${address} through ${provider === "ses" ? "Amazon SES" : "Resend"}. Check the inbox (and spam).` }
      : { ok, message: "The test failed. The Log tab shows the reason." };
  });
}

/** Lets SES send to an address again after a bounce or complaint. */
export async function removeSuppression(email: string): Promise<{ ok: boolean; message: string }> {
  return runAdmin("site", async () => {
    if (!sesConfigured()) return { ok: false, message: "SES isn't set up." };
    if (!(await isKuzanaRecipient(email))) return { ok: false, message: "That address isn't one KUZANA has dealt with." };
    try {
      await sesClient().send(new DeleteSuppressedDestinationCommand({ EmailAddress: email }));
      return { ok: true, message: `${email} removed from the suppression list.` };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  });
}

const domainSchema = z.object({
  identity: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^([a-z0-9-]+\.)+[a-z]{2,}$|^[^@\s]+@[^@\s]+\.[^@\s]+$/, "Enter a domain (kuzana.org.zw) or an email address."),
});

/** Starts verification of a domain or address in SES; the DNS records then show in the list. */
export const addSesIdentity = adminFormAction("site", domainSchema, async ({ identity }) => {
  if (!sesConfigured()) return { ok: false, message: "SES isn't set up." };
  if (!isKuzanaIdentity(identity))
    return { ok: false, message: `Only ${kuzanaDomains().join(", ")} (or an address on it) can be added here.`, errors: { identity: "Use a KUZANA domain or address." } };
  try {
    await sesClient().send(new CreateEmailIdentityCommand({ EmailIdentity: identity }));
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
  return {
    ok: true,
    message: identity.includes("@")
      ? `AWS has emailed ${identity} a verification link.`
      : `${identity} added. Add the three DKIM records shown below to the domain's DNS.`,
  };
});

const footerSchema = z.object({ enabled: checkbox, html: z.string().max(1_500_000).optional().nullable() });

/**
 * Saves the footer on emails to the public. The HTML is cleaned and any
 * embedded images move to our storage; empty goes back to the website footer details.
 */
export const saveEmailFooter = adminFormAction("site", footerSchema, async ({ enabled, html }) => {
  const prepared = html?.trim() ? await prepareFooterHtml(html) : "";
  const value = JSON.stringify({ enabled: !!enabled, html: prepared });
  await db.siteSetting.upsert({ where: { key: FOOTER_KEY }, create: { key: FOOTER_KEY, value }, update: { value } });
  return { ok: true, message: prepared || !html?.trim() ? "Email footer saved." : "Nothing usable was left after cleaning, so the default footer is back." };
});
