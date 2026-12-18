"use server";

import { rateLimit } from "@/lib/rate-limit";
import { requestCode, resolveShareLink, verifyCode } from "@/lib/share-links";

export type CodeState = { step: "start" | "sent" | "open"; message?: string; error?: string };

const GONE: CodeState = { step: "start", error: "This link has expired or was withdrawn. Ask the person who sent it for a new one." };

/** Emails a one-time code to the address the link was sent to. Only ever on a button press (never on page load). */
export async function sendShareCode(token: string): Promise<CodeState> {
  if (!(await rateLimit("share-send", 20, 3600))) return { step: "start", error: "Too many requests from this connection. Please try again later." };
  const { link } = await resolveShareLink(token);
  if (!link) return GONE;
  const r = await requestCode(link.id);
  if (r.ok) return { step: "sent", message: "We have emailed you a six-digit code. It works once, for 10 minutes." };
  if (r.reason === "limit") return { step: "sent", error: "Several codes have been sent in the last hour. Use the latest one, or try again later." };
  if (r.reason === "email") return { step: "start", error: "The email could not be sent just now. Please try again in a few minutes." };
  return GONE;
}

/** Checks the code. When it is right, this visit can open the link. */
export async function checkShareCode(token: string, _prev: CodeState, fd: FormData): Promise<CodeState> {
  if (!(await rateLimit("share-check", 30, 600))) return { step: "sent", error: "Too many tries from this connection. Please wait a few minutes." };
  const { link } = await resolveShareLink(token);
  if (!link) return GONE;
  const r = await verifyCode(link.id, String(fd.get("code") ?? ""));
  if (r.ok) return { step: "open" };
  const errors: Record<string, string> = {
    wrong: "That code is not right. Check the latest email and try again.",
    locked: "Too many wrong tries for this code. Ask for a new one.",
    expired: "That code has expired. Ask for a new one.",
    used: "That code has already been used. Ask for a new one.",
    none: "Ask for a code first.",
  };
  return { step: r.reason === "wrong" ? "sent" : "start", error: errors[r.reason] };
}
