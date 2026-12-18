import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { fileUrl } from "@/lib/files";
import { PUBLIC_REPORT } from "@/lib/reports";
import { siteUrl } from "@/lib/site";

/**
 * The address inside a report's QR code. It never changes, so the code can be
 * printed on the PDF before the PDF is uploaded. Once the report is published
 * it downloads the file; until then it opens the reports page.
 */
export async function GET(_req: Request, { params }: RouteContext<"/r/[code]">) {
  const code = (await params).code.toLowerCase();
  const report = /^[a-z0-9]{4,12}$/.test(code)
    ? await db.report.findFirst({ where: { code, ...PUBLIC_REPORT }, select: { id: true, slug: true, key: true, fileName: true } })
    : null;
  const go = (path: string) => NextResponse.redirect(siteUrl(path), { status: 302, headers: { "Cache-Control": "no-store" } });
  if (!report) return go("/reports");
  if (!report.key) return go(`/reports/${report.slug}`);
  await db.report.update({ where: { id: report.id }, data: { downloads: { increment: 1 } } }).catch(() => null);
  return go(fileUrl(report.key, report.fileName ?? `${report.slug}.pdf`)!);
}
