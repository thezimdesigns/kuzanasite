import "server-only";
import { db } from "@/lib/db";
import { deleteObject, getObject, putObject } from "@/lib/storage";

/**
 * A private item's PDF lives under private/, which the public /files route never serves; any other status
 * moves it back under staff/. Only private links (/s/<token>/file) and signed-in staff (/admin/files) can
 * download a private file, and never from a cache.
 *
 * Cover photos and in-story images stay where they are: they are served by unguessable addresses and never
 * listed while an item is private.
 */

export const isPrivateKey = (key: string | null | undefined) => !!key?.startsWith("private/");

const swapKey = (key: string, toPrivate: boolean) => (toPrivate ? key.replace(/^staff\//, "private/") : key.replace(/^private\//, "staff/"));

/** Moves one object to private (or back) and returns its new key. Unchanged when it is already there or missing. */
async function placeKey(key: string | null, toPrivate: boolean): Promise<string | null> {
  if (!key || isPrivateKey(key) === toPrivate) return key;
  const next = swapKey(key, toPrivate);
  if (next === key) return key;
  const obj = await getObject(key);
  if (!obj) return key;
  await putObject(next, Buffer.from(await new Response(obj.body).arrayBuffer()), obj.contentType);
  await deleteObject(key).catch(() => null);
  return next;
}

/** Call after every save of a report, document or news story: puts its PDF where its status says. */
export async function syncPrivateFiles(target: "REPORT" | "DOCUMENT" | "NEWS", id: string) {
  if (target === "REPORT") {
    const r = await db.report.findUnique({ where: { id }, select: { key: true, publishStatus: true } });
    if (!r) return;
    const key = await placeKey(r.key, r.publishStatus === "PRIVATE");
    if (key !== r.key) await db.report.update({ where: { id }, data: { key } });
  } else if (target === "DOCUMENT") {
    const d = await db.document.findUnique({ where: { id }, select: { key: true, publishStatus: true } });
    if (!d) return;
    const key = await placeKey(d.key, d.publishStatus === "PRIVATE");
    if (key !== d.key) await db.document.update({ where: { id }, data: { key } });
  } else {
    const n = await db.newsPost.findUnique({ where: { id }, select: { pdfKey: true, publishStatus: true } });
    if (!n) return;
    const pdfKey = await placeKey(n.pdfKey, n.publishStatus === "PRIVATE");
    if (pdfKey !== n.pdfKey) await db.newsPost.update({ where: { id }, data: { pdfKey } });
  }
}
