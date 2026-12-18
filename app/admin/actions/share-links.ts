"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminFormAction, runAdmin } from "@/lib/admin-action";
import { db } from "@/lib/db";
import { optionalText, requiredText, stringValues, type FormState } from "@/lib/forms";
import { createShareLink, resendShareLink, shareEmailReady, shareTargetTitle } from "@/lib/share-links";

// Private links belong to the press area: whoever edits news, reports and documents can share them.

const schema = z.object({
  target: z.enum(["NEWS", "DOCUMENT", "REPORT"]),
  targetId: requiredText("Item", 40),
  recipientName: requiredText("Their name", 120),
  recipientEmail: z.string().trim().max(200).pipe(z.email("Enter a valid email address.")),
  days: z.coerce.number().int().min(1).max(180).catch(30),
  note: optionalText(600),
  back: optionalText(200),
});

/** Shares one item with one person: creates the link and emails it to them. */
export const shareItem = adminFormAction("press", schema, async (d, user, fd): Promise<FormState> => {
  const title = await shareTargetTitle(d.target, d.targetId);
  if (!title) return { ok: false, message: "This item no longer exists.", values: stringValues(fd) };
  const { link, sent } = await createShareLink({
    target: d.target,
    targetId: d.targetId,
    title,
    recipientName: d.recipientName,
    recipientEmail: d.recipientEmail,
    days: d.days,
    createdById: user.id,
    note: d.note ?? null,
  });
  if (d.back) revalidatePath(d.back);
  revalidatePath("/admin/private-links");
  if (!sent) {
    return {
      ok: false,
      message: shareEmailReady()
        ? `The link was created, but the email to ${link.recipientEmail} could not be sent. Try "Send again" in a moment.`
        : 'The link was created, but email is not set up on this site, so it cannot be sent or opened. Set up email in Admin > Email, then use "Send again".',
    };
  }
  return { ok: true, message: `Shared with ${d.recipientName}. The link is on its way to ${link.recipientEmail}.` };
});

/** Withdraws a link at once. */
export async function revokeShareLink(id: string, back: string) {
  await runAdmin("press", () => db.shareLink.update({ where: { id }, data: { revokedAt: new Date() } }));
  revalidatePath(back);
  revalidatePath("/admin/private-links");
}

/** Emails the recipient a fresh link (the previous one stops working). */
export async function resendShareLinkAction(id: string, back: string) {
  await runAdmin("press", async () => {
    const link = await db.shareLink.findUnique({ where: { id } });
    if (!link) return;
    const title = (await shareTargetTitle(link.target, link.targetId)) ?? "Private item";
    const { sent } = await resendShareLink(id, title);
    if (!sent) throw new Error("The email could not be sent. Try again in a moment.");
  });
  revalidatePath(back);
}
