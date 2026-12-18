"use server";

import { syncPrivateFiles } from "@/lib/private-files";
import { redirect } from "next/navigation";
import { z } from "zod";
import { adminFormAction, runAdmin } from "@/lib/admin-action";
import { db } from "@/lib/db";
import { optionalText, requiredText, type FormState } from "@/lib/forms";
import { PublishStatus } from "@/lib/generated/prisma/enums";
import { newReportCode } from "@/lib/reports";
import { slugify, uniqueSlug } from "@/lib/slug";
import { deleteObject } from "@/lib/storage";
import { parseLocalInput } from "@/lib/time";

// Reports sit with documents and press: the "press" area.

const optionalDay = z
  .string()
  .optional()
  .transform((v) => parseLocalInput(v) ?? null);

const uploaded = z
  .string()
  .optional()
  .transform((s) => {
    if (!s) return null;
    try {
      return z.object({ key: z.string().startsWith("staff/"), mimeType: z.string(), size: z.number(), fileName: z.string().optional() }).parse(JSON.parse(s));
    } catch {
      return null;
    }
  });

const reportSchema = z.object({
  id: optionalText(40),
  title: requiredText("Title", 200),
  slug: z.string().trim().max(90).optional(),
  intro: requiredText("Short introduction", 300),
  summary: optionalText(50000),
  categoryId: optionalText(40),
  publishedAt: optionalDay,
  heldOn: optionalDay,
  location: optionalText(160),
  publishStatus: z.enum(PublishStatus),
  file: uploaded,
  /** "1" when staff removed the PDF. */
  removeFile: z.string().optional(),
  cover: z.string().trim().max(300).optional(),
});

export const saveReport = adminFormAction("press", reportSchema, async (d, user): Promise<FormState> => {
  if (d.file && d.file.mimeType !== "application/pdf") {
    return { ok: false, errors: { file: "Upload the report as a PDF." }, message: "Upload the report as a PDF." };
  }
  const old = d.id ? await db.report.findUniqueOrThrow({ where: { id: d.id } }) : null;
  const hasFile = !!d.file || (!!old?.key && d.removeFile !== "1");
  // A report without its PDF can be prepared (and its QR code made) but not published.
  if (d.publishStatus === "PUBLISHED" && !hasFile) {
    return {
      ok: false,
      errors: { file: "Upload the PDF before publishing." },
      message: "Upload the PDF before publishing. You can save it as a draft for now.",
    };
  }
  const data = {
    title: d.title,
    intro: d.intro,
    summary: d.summary ?? "",
    categoryId: d.categoryId || null,
    publishedAt: d.publishedAt ?? old?.publishedAt ?? new Date(),
    heldOn: d.heldOn,
    location: d.location ?? null,
    publishStatus: d.publishStatus,
    coverKey: d.cover?.startsWith("staff/") ? d.cover : null,
    ...(d.file
      ? { key: d.file.key, mimeType: d.file.mimeType, size: d.file.size, fileName: d.file.fileName ?? null }
      : d.removeFile === "1"
        ? { key: null, mimeType: null, size: null, fileName: null }
        : {}),
  };

  if (!old) {
    const slug = await uniqueSlug(d.slug || d.title, async (s) => !!(await db.report.findUnique({ where: { slug: s } })));
    const report = await db.report.create({ data: { ...data, slug, code: await newReportCode(), createdById: user.id } });
    await syncPrivateFiles("REPORT", report.id);
    redirect(`/admin/reports/${report.id}?saved=1`);
  }

  const slug = d.slug ? slugify(d.slug) : old.slug;
  if (slug !== old.slug && (await db.report.findFirst({ where: { slug, id: { not: old.id } } }))) {
    return { ok: false, errors: { slug: "Another report uses this address." }, message: "Another report uses this address." };
  }
  await db.report.update({ where: { id: old.id }, data: { ...data, slug } });
  // Replaced or removed files are deleted from storage.
  const newKey = "key" in data ? data.key : old.key;
  if (old.key && old.key !== newKey) await deleteObject(old.key).catch(() => null);
  if (old.coverKey && old.coverKey !== data.coverKey) await deleteObject(old.coverKey).catch(() => null);
  await syncPrivateFiles("REPORT", old.id);
  return { ok: true, message: d.publishStatus === "PUBLISHED" ? "Report saved and published." : "Report saved." };
});

export async function deleteReport(id: string) {
  await runAdmin("press", async () => {
    const r = await db.report.delete({ where: { id } });
    for (const key of [r.key, r.coverKey]) if (key) await deleteObject(key).catch(() => null);
  });
  redirect("/admin/reports");
}

const categorySchema = z.object({
  id: optionalText(40),
  name: requiredText("Name", 80),
  slug: z.string().trim().max(60).optional(),
  description: optionalText(200),
  sortOrder: z.coerce.number().int().min(0).max(999).catch(0),
});

export const saveReportCategory = adminFormAction("press", categorySchema, async (d): Promise<FormState> => {
  const slug = slugify(d.slug || d.name);
  const clash = await db.reportCategory.findFirst({ where: { slug, ...(d.id && { id: { not: d.id } }) } });
  if (clash) return { ok: false, errors: { slug: "Another category uses this short name." }, message: "Another category uses this short name." };
  const data = { name: d.name, slug, description: d.description ?? null, sortOrder: d.sortOrder };
  if (d.id) await db.reportCategory.update({ where: { id: d.id }, data });
  else await db.reportCategory.create({ data });
  return { ok: true, message: d.id ? "Category saved." : "Category added." };
});

/** Reports in a deleted category stay, without a category. */
export async function deleteReportCategory(id: string) {
  return runAdmin("press", () => db.reportCategory.delete({ where: { id } }));
}
