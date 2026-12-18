import "server-only";
import { cookies, headers } from "next/headers";
import { db } from "@/lib/db";
import { emailConfigured, sendEmail } from "@/lib/email/send";
import { emailFooter } from "@/lib/email/settings";
import { layout } from "@/lib/email/templates";
import { rateLimitKey } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { signToken, verifyToken } from "@/lib/signed";
import { SITE_NAME, siteUrl } from "@/lib/site";
import { ACCESS_KEEP_DAYS, countryOf, deviceInfo, networkHash } from "@/lib/access-core";
import {
  CODE_TTL_MS,
  codeMatches,
  codeProblem,
  DEFAULT_LINK_DAYS,
  hashCode,
  hashToken,
  linkProblem,
  looksLikeToken,
  newCode,
  newToken,
  VISIT_TTL_SECONDS,
  visitCookieName,
} from "@/lib/share-core";
import type { ShareEvent, ShareTarget } from "@/lib/generated/prisma/client";

/**
 * Private links: each is bound to one recipient's email, and every visit needs a fresh six-digit code sent to
 * that address. A forwarded link shows only a masked address and cannot get a code.
 */

const secret = () => {
  const s = process.env.BETTER_AUTH_SECRET;
  if (!s) throw new Error("BETTER_AUTH_SECRET is not set.");
  return s;
};

export const shareHref = (token: string) => `/s/${token}`;

/** Email sending is set up (codes cannot be delivered otherwise). */
export const shareEmailReady = () => emailConfigured();

export const TARGET_LABELS: Record<ShareTarget, string> = {
  NEWS: "News story",
  DOCUMENT: "Document",
  REPORT: "Report",
};

/** Where staff manage the item behind a link. */
export const targetAdminPath = (target: ShareTarget, id: string) =>
  target === "NEWS" ? `/admin/news/${id}` : target === "DOCUMENT" ? `/admin/documents/${id}` : `/admin/reports/${id}`;

/** Records one event for a link: network hash, country and device type only. */
export async function logAccess(linkId: string, event: ShareEvent) {
  const h = await headers();
  const ip = await clientIp();
  const device = deviceInfo(h.get("user-agent"));
  await db.shareAccess.create({
    data: {
      linkId,
      event,
      networkHash: networkHash(ip, secret()),
      country: countryOf(h.get("cf-ipcountry")),
      deviceClass: device.deviceClass,
      browserFamily: device.browserFamily,
      deleteAfter: new Date(Date.now() + ACCESS_KEEP_DAYS * 86_400_000),
    },
  });
}

/** Deletes access events past their 90 days (run when links open and when staff view the overview). */
export const pruneAccessLog = () => db.shareAccess.deleteMany({ where: { deleteAfter: { lt: new Date() } } });

async function send(kind: "share.link" | "share.code", to: string, subject: string, title: string, body: string, cta?: { url: string; label: string }) {
  const { html, text } = layout({ title, body, ctaUrl: cta?.url ?? null, ctaLabel: cta?.label, footer: await emailFooter() });
  return sendEmail({ kind, to, subject, html, text });
}

/** Creates a link and emails it to the recipient. Returns the link and whether the email went. */
export async function createShareLink(input: {
  target: ShareTarget;
  targetId: string;
  title: string;
  recipientName: string;
  recipientEmail: string;
  days?: number;
  createdById: string | null;
  note?: string | null;
}) {
  const token = newToken();
  const link = await db.shareLink.create({
    data: {
      tokenHash: hashToken(token),
      target: input.target,
      targetId: input.targetId,
      recipientName: input.recipientName,
      recipientEmail: input.recipientEmail.toLowerCase(),
      expiresAt: new Date(Date.now() + (input.days ?? DEFAULT_LINK_DAYS) * 86_400_000),
      createdById: input.createdById,
    },
  });
  const sent = await sendLinkEmail(token, input.title, input.recipientName, link.recipientEmail, link.expiresAt, input.note);
  return { link, sent };
}

/** A fresh token for an existing link (the old one stops working), emailed again. */
export async function resendShareLink(linkId: string, title: string) {
  const link = await db.shareLink.findUnique({ where: { id: linkId } });
  if (!link || linkProblem(link)) return { sent: false };
  const token = newToken();
  await db.shareLink.update({ where: { id: linkId }, data: { tokenHash: hashToken(token) } });
  const sent = await sendLinkEmail(token, title, link.recipientName, link.recipientEmail, link.expiresAt, null);
  return { sent };
}

async function sendLinkEmail(token: string, title: string, name: string, email: string, expiresAt: Date, note: string | null | undefined) {
  const url = siteUrl(shareHref(token));
  const until = expiresAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Harare" });
  return send(
    "share.link",
    email,
    `${SITE_NAME} has shared "${title}" with you`,
    "Shared with you privately",
    [
      `Dear ${name},`,
      `${SITE_NAME} has shared "${title}" with you. It is not public yet.`,
      note ?? "",
      `Open it here: ${url}`,
      `Each time you open the link we email a one-time code to this address, to confirm it is you. The link is for you only and works until ${until}. Please do not forward it.`,
      "The KUZANA team",
    ]
      .filter(Boolean)
      .join("\n\n"),
    { url, label: "Open the private link" },
  );
}

/** The link behind a token, or why there is none. Never says which item a bad link was for. */
export async function resolveShareLink(token: string) {
  if (!looksLikeToken(token)) return { link: null, problem: "missing" as const };
  const link = await db.shareLink.findUnique({ where: { tokenHash: hashToken(token) } });
  const problem = linkProblem(link);
  return { link: problem ? null : link, problem };
}

/** Emails a new six-digit code for one visit. Limited to 5 a link per hour. */
export async function requestCode(linkId: string) {
  const link = await db.shareLink.findUnique({ where: { id: linkId } });
  if (!link || linkProblem(link)) return { ok: false as const, reason: "link" as const };
  if (!(await rateLimitKey(`share-code:${linkId}`, 5, 3600))) return { ok: false as const, reason: "limit" as const };
  const code = newCode();
  await db.shareCode.create({ data: { linkId, codeHash: hashCode(code, linkId, secret()), expiresAt: new Date(Date.now() + CODE_TTL_MS) } });
  // The code goes in the body only: subjects are kept in the email log.
  const sent = await send(
    "share.code",
    link.recipientEmail,
    `Your ${SITE_NAME} one-time code`,
    "Your one-time code",
    [
      `Your code for the private ${SITE_NAME} link is:`,
      code,
      "It works once, for the next 10 minutes. If you did not ask for it, you can ignore this email: nobody can open the link without it.",
    ].join("\n\n"),
  );
  await logAccess(linkId, "CODE_SENT");
  return sent ? { ok: true as const } : { ok: false as const, reason: "email" as const };
}

/** Checks a code against the latest one for the link. On success, opens the link for this visit. */
export async function verifyCode(linkId: string, given: string) {
  const code = await db.shareCode.findFirst({ where: { linkId }, orderBy: { createdAt: "desc" } });
  const problem = codeProblem(code);
  if (problem || !code) {
    await logAccess(linkId, "REFUSED");
    return { ok: false as const, reason: problem ?? "none" };
  }
  if (!codeMatches(given, linkId, code.codeHash, secret())) {
    await db.shareCode.update({ where: { id: code.id }, data: { attempts: { increment: 1 } } });
    await logAccess(linkId, "CODE_WRONG");
    return { ok: false as const, reason: code.attempts + 1 >= 5 ? ("locked" as const) : ("wrong" as const) };
  }
  await db.shareCode.update({ where: { id: code.id }, data: { usedAt: new Date() } });
  // A session cookie (gone when the browser closes) carrying a signed one-hour pass for this link only.
  (await cookies()).set(visitCookieName(linkId), signToken({ l: linkId }, VISIT_TTL_SECONDS), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/s/",
  });
  return { ok: true as const };
}

/** The visitor has passed the code check for this link in this visit. */
export async function hasVisit(linkId: string) {
  const raw = (await cookies()).get(visitCookieName(linkId))?.value;
  const pass = raw ? verifyToken<{ l: string }>(raw) : null;
  return pass?.l === linkId;
}

/** Counts an open and logs it. */
export async function recordOpen(linkId: string, event: "OPENED" | "FILE" = "OPENED") {
  await db.shareLink.update({ where: { id: linkId }, data: { views: { increment: 1 }, lastViewedAt: new Date() } });
  await logAccess(linkId, event);
}

/** The title of a link's item, for emails and the admin. Null when the item no longer exists. */
export async function shareTargetTitle(target: ShareTarget, targetId: string): Promise<string | null> {
  const select = { title: true } as const;
  switch (target) {
    case "NEWS":
      return (await db.newsPost.findUnique({ where: { id: targetId }, select }))?.title ?? null;
    case "DOCUMENT":
      return (await db.document.findUnique({ where: { id: targetId }, select }))?.title ?? null;
    case "REPORT":
      return (await db.report.findUnique({ where: { id: targetId }, select }))?.title ?? null;
  }
}
