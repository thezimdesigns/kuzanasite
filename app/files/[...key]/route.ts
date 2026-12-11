import { getObject } from "@/lib/storage";

/**
 * Serves stored objects. Keys contain a random UUID and never change, so
 * responses are cached for a year by browsers and Cloudflare.
 */
export async function GET(request: Request, ctx: RouteContext<"/files/[...key]">) {
  const { key } = await ctx.params;
  const objectKey = key.join("/");
  if (!/^(public|staff)\/[\w/.-]+$/.test(objectKey) || objectKey.includes("..")) {
    return new Response("Not found", { status: 404 });
  }
  const object = await getObject(objectKey);
  if (!object) return new Response("Not found", { status: 404 });

  const headers = new Headers({
    "Content-Type": object.contentType,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });
  if (object.size) headers.set("Content-Length", String(object.size));

  // Only these types are ever served as themselves; anything else is a plain download.
  const type = object.contentType.split(";")[0].trim().toLowerCase();
  const image = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(type);
  const pdf = type === "application/pdf";
  if (!image && !pdf) headers.set("Content-Type", "application/octet-stream");
  // Even if a file were opened directly, the page it opens in may not run scripts,
  // load anything, or submit forms. PDFs keep the browser's own viewer working.
  headers.set(
    "Content-Security-Policy",
    pdf
      ? "default-src 'none'; script-src 'none'; object-src 'none'; form-action 'none'; frame-ancestors 'self'"
      : "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  );

  const name = new URL(request.url).searchParams.get("name");
  if (name || (!image && !pdf)) {
    const safe = (name ?? objectKey.split("/").pop() ?? "file").replace(/[^\w .()-]/g, "_").slice(0, 150);
    headers.set("Content-Disposition", `attachment; filename="${safe}"`);
  } else if (pdf) {
    headers.set("Content-Disposition", "inline");
  }
  return new Response(object.body, { headers });
}
