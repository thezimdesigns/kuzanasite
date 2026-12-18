import "server-only";
import { randomInt } from "node:crypto";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/site";

/** Letters and digits that can't be mistaken for each other when typed from a printed page. */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

/** A new, unused short code for /r/<code>. */
export async function newReportCode() {
  for (;;) {
    const code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    if (!(await db.report.findUnique({ where: { code }, select: { id: true } }))) return code;
  }
}

/** The permanent address printed as the report's QR code: it downloads the PDF once published. */
export function reportShortUrl(code: string) {
  return siteUrl(`/r/${code}`);
}

const QR_COLOURS = { dark: "#00512d", light: "#ffffff" };

/**
 * QR code images for a report's short link. High error correction, so the code
 * still scans when printed small on a PDF page or partly covered.
 */
export async function reportQr(code: string) {
  const url = reportShortUrl(code);
  const opts = { margin: 2, errorCorrectionLevel: "H" as const, color: QR_COLOURS };
  const [svg, png] = await Promise.all([QRCode.toString(url, { ...opts, type: "svg" }), QRCode.toDataURL(url, { ...opts, width: 1200 })]);
  return { url, svg, svgDataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, png };
}

/** What the public may see: published reports, plus archived ones by direct link. */
export const PUBLIC_REPORT = { publishStatus: { in: ["PUBLISHED", "ARCHIVED"] as ("PUBLISHED" | "ARCHIVED")[] } };

export async function reportCategories() {
  return db.reportCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
}

/** Years that have published reports, newest first, with counts. */
export async function reportYears() {
  const rows = await db.$queryRaw<{ year: number; count: bigint }[]>`
    SELECT EXTRACT(YEAR FROM "publishedAt")::int AS year, COUNT(*) AS count
    FROM "Report" WHERE "publishStatus" = 'PUBLISHED' GROUP BY 1 ORDER BY 1 DESC`;
  return rows.map((r) => ({ year: r.year, count: Number(r.count) }));
}
