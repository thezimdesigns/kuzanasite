import { db } from "@/lib/db";
import { getObject } from "@/lib/storage";
import { hasVisit, recordOpen, resolveShareLink } from "@/lib/share-links";

const NOT_FOUND = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } });

const SHAREABLE = { publishStatus: { in: ["DRAFT", "PRIVATE", "PUBLISHED"] as ("DRAFT" | "PRIVATE" | "PUBLISHED")[] } };

/** The PDF behind a private link. Only after this visit passed the code check. Always downloaded, never cached. */
export async function GET(_request: Request, ctx: RouteContext<"/s/[token]/file">) {
  const { token } = await ctx.params;
  const { link } = await resolveShareLink(token);
  if (!link || !(await hasVisit(link.id))) return NOT_FOUND();
  const where = { id: link.targetId, ...SHAREABLE };
  const item =
    link.target === "REPORT"
      ? await db.report.findFirst({ where, select: { key: true, fileName: true, title: true } })
      : link.target === "DOCUMENT"
        ? await db.document.findFirst({ where, select: { key: true, fileName: true, title: true } })
        : await db.newsPost
            .findFirst({ where, select: { pdfKey: true, pdfName: true, title: true } })
            .then((n) => n && { key: n.pdfKey, fileName: n.pdfName, title: n.title });
  if (!item?.key) return NOT_FOUND();
  const object = await getObject(item.key);
  if (!object) return NOT_FOUND();
  await recordOpen(link.id, "FILE");
  const ext = item.key.split(".").pop() ?? "pdf";
  const base =
    (item.fileName?.replace(/\.[a-z0-9]+$/i, "") || item.title)
      .replace(/[^\w .()-]+/g, " ")
      .trim()
      .slice(0, 120) || "document";
  return new Response(object.body, {
    headers: {
      "Content-Type": object.contentType.startsWith("application/pdf") ? "application/pdf" : "application/octet-stream",
      "Content-Disposition": `attachment; filename="${base}.${ext}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
    },
  });
}
