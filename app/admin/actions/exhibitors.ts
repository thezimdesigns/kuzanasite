"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { adminFormAction, runAdmin } from "@/lib/admin-action";
import { createClaimToken } from "@/lib/claim";
import { diffExhibitor, logExhibitorChange } from "@/lib/exhibitor-changes";
import { db } from "@/lib/db";
import { keptKeys, preserveHistory } from "@/lib/edition-records";
import { emailConfigured, sendEmail } from "@/lib/email/send";
import { enquiryDigest, pendingEnquiries } from "@/lib/enquiries";
import { emailEnabled } from "@/lib/email/notify";
import { emailFooter } from "@/lib/email/settings";
import { requireCurrentEdition } from "@/lib/edition";
import { checkbox, optionalEmail, optionalText, optionalUrl, phone, requiredText } from "@/lib/forms";
import { ExhibitorMediaKind, ExhibitorStatus, PublishStatus } from "@/lib/generated/prisma/enums";
import { storedImageSize } from "@/lib/image-size";
import { OPPORTUNITIES } from "@/lib/options";
import { siteUrl } from "@/lib/site";
import { uniqueSlug } from "@/lib/slug";
import { deleteObject } from "@/lib/storage";

const mediaJson = z
  .string()
  .default("[]")
  .transform((s, ctx) => {
    try {
      return z
        .array(
          z.object({
            key: z.string().max(300),
            kind: z.enum(ExhibitorMediaKind),
            mimeType: z.string().max(120),
            size: z.number().int(),
            fileName: z.string().max(200).optional(),
            width: z.number().int().optional(),
            height: z.number().int().optional(),
          }),
        )
        .parse(JSON.parse(s));
    } catch {
      ctx.addIssue({ code: "custom", message: "Invalid uploads." });
      return z.NEVER;
    }
  });

// ---------------------------------------------------------------------------
// Staff fast capture (about one minute per stand)
// ---------------------------------------------------------------------------

const captureSchema = z.object({
  name: requiredText("Organisation name"),
  contactName: requiredText("Contact person"),
  phone,
  categoryId: optionalText(40),
  hall: optionalText(60),
  stand: optionalText(60),
  email: optionalEmail,
  notes: optionalText(2000),
  publishNow: checkbox,
  media: mediaJson,
});

export const captureExhibitor = adminFormAction("exhibitors", captureSchema, async (d, user) => {
  const edition = await requireCurrentEdition();
  const slug = await uniqueSlug(d.name, async (s) => !!(await db.exhibitor.findUnique({ where: { slug: s } })));
  const { media, publishNow, notes, ...data } = d;
  await db.exhibitor.create({
    data: {
      ...data,
      slug,
      editionId: edition.id,
      years: { connect: { id: edition.id } },
      source: "STAFF",
      status: publishNow ? "APPROVED" : "PENDING",
      reviewNotes: notes ? `Capture notes: ${notes}` : null,
      createdById: user.id,
      updatedById: user.id,
      logoKey: media.find((m) => m.kind === "LOGO")?.key,
      media: { create: media.map((m, i) => ({ ...m, sortOrder: i })) },
    },
  });
  return {
    ok: true,
    message: `${d.name} captured${publishNow ? " and published" : ""}. Ready for the next stand.`,
  };
});

// ---------------------------------------------------------------------------
// Edit / review
// ---------------------------------------------------------------------------

const exhibitorSchema = z.object({
  id: z.string(),
  name: requiredText("Organisation name"),
  // Optional here: rows imported from a register may lack a contact or number.
  contactName: optionalText(120),
  phone: optionalText(30),
  email: optionalEmail,
  showContact: checkbox,
  categoryId: optionalText(40),
  hall: optionalText(60),
  stand: optionalText(60),
  description: optionalText(3000),
  showcasing: optionalText(3000),
  products: optionalText(3000),
  website: optionalUrl,
  facebook: optionalUrl,
  instagram: optionalUrl,
  linkedin: optionalUrl,
  tiktok: optionalUrl,
  whatsapp: optionalText(30),
  address: optionalText(300),
  opportunities: z.array(z.enum(OPPORTUNITIES)).default([]),
  seeking: optionalText(3000),
  offering: optionalText(3000),
  reviewNotes: optionalText(5000),
  yearIds: z.array(z.string()).min(1, "Tick at least one year they exhibited."),
  media: mediaJson,
});

export const updateExhibitor = adminFormAction(
  "exhibitors",
  exhibitorSchema,
  async (d, user) => {
    const { id, media, yearIds, ...fields } = d;
    await preserveHistory("exhibitor", id);
    // The record's own edition stays one of its years: the latest ticked one if it was unticked.
    const [current, years] = await Promise.all([
      db.exhibitor.findUniqueOrThrow({ where: { id } }),
      db.edition.findMany({ where: { id: { in: yearIds } }, orderBy: { year: "desc" }, select: { id: true } }),
    ]);
    if (!years.length) return { ok: false, message: "Tick at least one year they exhibited.", errors: { yearIds: "Tick at least one year." } };
    const editionId = years.some((y) => y.id === current.editionId) ? current.editionId : years[0].id;
    const data = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v ?? null])) as Record<string, unknown>;
    const count = await db.exhibitorMedia.count({ where: { exhibitorId: id } });
    const logo = media.find((m) => m.kind === "LOGO");
    const after = { ...data, contactName: d.contactName ?? "", phone: d.phone ?? "", ...(logo && { logoKey: logo.key }) };
    const changes = diffExhibitor(current, after);
    if (media.some((m) => m.kind !== "LOGO"))
      changes.push({ field: "media", label: "Photos and files", from: "", to: `${media.filter((m) => m.kind !== "LOGO").length} added` });
    await db.exhibitor.update({
      where: { id },
      data: {
        ...data,
        contactName: d.contactName ?? "",
        phone: d.phone ?? "",
        showContact: d.showContact,
        opportunities: d.opportunities,
        editionId,
        years: { set: years.map((y) => ({ id: y.id })) },
        updatedById: user.id,
        ...(logo && { logoKey: logo.key }),
        media: {
          create: media.map((m, i) => ({ ...m, sortOrder: count + i })),
        },
      },
    });
    await logExhibitorChange({ exhibitorId: id, by: "STAFF", actorId: user.id, actorLabel: user.name, changes });
    return { ok: true, message: "Exhibitor saved." };
  },
  { arrays: ["opportunities", "yearIds"] },
);

export async function setExhibitorStatus(id: string, status: ExhibitorStatus) {
  return runAdmin("exhibitors", async (user) => {
    const before = await db.exhibitor.findUniqueOrThrow({ where: { id }, select: { status: true } });
    await db.exhibitor.update({
      where: { id },
      data: { status, updatedById: user.id },
    });
    await logExhibitorChange({ exhibitorId: id, by: "STAFF", actorId: user.id, actorLabel: user.name, changes: diffExhibitor(before, { status }) });
  });
}

export async function deleteExhibitor(id: string) {
  await runAdmin("exhibitors", async () => {
    const media = await db.exhibitorMedia.findMany({
      where: { exhibitorId: id },
    });
    await preserveHistory("exhibitor", id);
    await db.exhibitor.delete({ where: { id } });
    // Keep the logo when a past edition's record still shows it.
    const kept = await keptKeys(media.map((m) => m.key));
    await Promise.all(media.filter((m) => !kept.has(m.key)).map((m) => deleteObject(m.key)));
  });
  redirect("/admin/exhibitors");
}

export async function deleteExhibitorMedia(mediaId: string) {
  return runAdmin("exhibitors", async () => {
    const media = await db.exhibitorMedia.findUniqueOrThrow({ where: { id: mediaId }, select: { exhibitorId: true } });
    await preserveHistory("exhibitor", media.exhibitorId);
    const m = await db.exhibitorMedia.delete({ where: { id: mediaId } });
    await db.exhibitor.updateMany({
      where: { id: m.exhibitorId, logoKey: m.key },
      data: { logoKey: null },
    });
    if (!(await keptKeys([m.key])).has(m.key)) await deleteObject(m.key);
  });
}

export async function setExhibitorLogo(exhibitorId: string, key: string) {
  return runAdmin("exhibitors", async () => {
    await preserveHistory("exhibitor", exhibitorId);
    await db.exhibitor.update({ where: { id: exhibitorId }, data: { logoKey: key } });
  });
}

/** "Request more information": creates a completion link to send by WhatsApp, SMS or email. */
export async function createCompletionLink(exhibitorId: string, markNeedsInfo: boolean) {
  return runAdmin("exhibitors", async (user) => {
    const code = await createClaimToken(exhibitorId, user.id);
    if (markNeedsInfo)
      await db.exhibitor.update({
        where: { id: exhibitorId },
        data: { status: "NEEDS_INFORMATION" },
      });
    return siteUrl(`/exhibitors/claim/${code}`);
  });
}

export async function revokeCompletionLinks(exhibitorId: string) {
  return runAdmin("exhibitors", () =>
    db.exhibitorClaimToken.updateMany({
      where: { exhibitorId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  );
}

// ---------------------------------------------------------------------------
// Floor plans (an uploaded plan image with stall markers)
// ---------------------------------------------------------------------------

const floorPlanSchema = z.object({
  title: requiredText("Title", 120),
  venueId: optionalText(40),
  description: optionalText(1000),
  imageKey: requiredText("Plan image", 300),
  pdfKey: optionalText(300),
  publishStatus: z.enum(PublishStatus),
  sortOrder: z.coerce.number().int().default(0),
});

async function floorPlanData(d: z.infer<typeof floorPlanSchema>, oldImageKey?: string) {
  const size = d.imageKey !== oldImageKey ? await storedImageSize(d.imageKey) : null;
  return {
    title: d.title,
    venueId: d.venueId ?? null,
    description: d.description ?? null,
    imageKey: d.imageKey,
    pdfKey: d.pdfKey ?? null,
    publishStatus: d.publishStatus,
    sortOrder: d.sortOrder,
    ...(size && { imageWidth: size.width, imageHeight: size.height }),
  };
}

export const createFloorPlan = adminFormAction("exhibitors", floorPlanSchema, async (d) => {
  const data = await floorPlanData(d);
  const slug = await uniqueSlug(d.title, async (s) => !!(await db.floorPlan.findUnique({ where: { slug: s } })));
  const plan = await db.floorPlan.create({
    data: {
      ...data,
      slug,
      imageWidth: data.imageWidth!,
      imageHeight: data.imageHeight!,
    },
  });
  redirect(`/admin/floor-plans/${plan.id}`);
});

export const updateFloorPlan = adminFormAction("exhibitors", floorPlanSchema.and(z.object({ id: z.string() })), async (d) => {
  const old = await db.floorPlan.findUniqueOrThrow({ where: { id: d.id } });
  await db.floorPlan.update({
    where: { id: d.id },
    data: await floorPlanData(d, old.imageKey),
  });
  // Stall positions are stored as fractions, so they stay put on a re-exported plan of the same layout.
  if (old.imageKey !== d.imageKey) await deleteObject(old.imageKey);
  if (old.pdfKey && old.pdfKey !== d.pdfKey) await deleteObject(old.pdfKey);
  return { ok: true, message: "Floor plan saved." };
});

export async function deleteFloorPlan(id: string) {
  await runAdmin("exhibitors", async () => {
    const plan = await db.floorPlan.delete({ where: { id } });
    await deleteObject(plan.imageKey);
    if (plan.pdfKey) await deleteObject(plan.pdfKey);
  });
  redirect("/admin/floor-plans");
}

const fraction = z.number().min(0).max(1);
const stallInput = z.object({
  floorPlanId: z.string(),
  label: z.string().trim().min(1, "Enter a stand number.").max(20),
  x: fraction,
  y: fraction,
  exhibitorId: z.string().nullable().optional(),
});

export async function addStall(input: z.input<typeof stallInput>) {
  const d = stallInput.parse(input);
  return runAdmin("exhibitors", () =>
    db.floorPlanStall.create({
      data: { ...d, exhibitorId: d.exhibitorId || null },
    }),
  );
}

export async function moveStall(id: string, x: number, y: number) {
  return runAdmin("exhibitors", () =>
    db.floorPlanStall.update({
      where: { id },
      data: { x: fraction.parse(x), y: fraction.parse(y) },
    }),
  );
}

export async function updateStall(id: string, label: string, exhibitorId: string | null) {
  const clean = z.string().trim().min(1, "Enter a stand number.").max(20).parse(label);
  return runAdmin("exhibitors", () =>
    db.floorPlanStall.update({
      where: { id },
      data: { label: clean, exhibitorId: exhibitorId || null },
    }),
  );
}

export async function deleteStall(id: string) {
  return runAdmin("exhibitors", () => db.floorPlanStall.delete({ where: { id } }));
}

// ---------------------------------------------------------------------------
// Visitor enquiries
// ---------------------------------------------------------------------------

/**
 * Emails each exhibitor (one, or every one with pending enquiries) a digest of
 * its unsent enquiries. Returns a message rather than throwing, so the outcome
 * reaches the screen in production.
 */
export async function emailEnquiries(exhibitorId?: string): Promise<{ ok: boolean; message: string }> {
  return runAdmin("exhibitors", async (user) => {
    if (!emailConfigured()) return { ok: false, message: "Email isn't set up on the server yet. Copy the text or download the CSV instead." };
    if (!(await emailEnabled("exhibitor.enquiries")))
      return { ok: false, message: "Emails to exhibitors are switched off under Email. Copy the text or download the CSV instead." };
    const groups = await pendingEnquiries(exhibitorId);
    const footer = await emailFooter();
    let sent = 0;
    const noEmail: string[] = [];
    const failed: string[] = [];
    for (const x of groups) {
      if (!x.email) {
        noEmail.push(x.name);
        continue;
      }
      const digest = enquiryDigest({ ...x, year: x.edition.year }, x.enquiries, footer);
      if (!(await sendEmail({ kind: "exhibitor.enquiries", to: x.email, subject: digest.subject, html: digest.html, text: digest.text }))) {
        failed.push(x.name);
        continue;
      }
      await db.exhibitorEnquiry.updateMany({
        where: { id: { in: x.enquiries.map((e) => e.id) } },
        data: { forwardedAt: new Date(), forwardedById: user.id, forwardedVia: `email to ${x.email}` },
      });
      sent++;
    }
    const parts = [`Sent to ${sent} exhibitor${sent === 1 ? "" : "s"}.`];
    if (noEmail.length) parts.push(`No email address: ${noEmail.join(", ")}.`);
    if (failed.length) parts.push(`Email failed: ${failed.join(", ")}.`);
    return { ok: !noEmail.length && !failed.length, message: parts.join(" ") };
  });
}

/** For enquiries passed on another way (WhatsApp, in person). */
export async function markEnquiriesForwarded(exhibitorId: string) {
  return runAdmin("exhibitors", (user) =>
    db.exhibitorEnquiry.updateMany({
      where: { exhibitorId, forwardedAt: null },
      data: { forwardedAt: new Date(), forwardedById: user.id, forwardedVia: "marked by staff" },
    }),
  );
}

export async function deleteEnquiry(id: string) {
  return runAdmin("exhibitors", () => db.exhibitorEnquiry.delete({ where: { id } }));
}
