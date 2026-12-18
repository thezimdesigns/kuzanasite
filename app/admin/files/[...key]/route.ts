import { getStaff } from "@/lib/permissions";
import { getObject } from "@/lib/storage";

const NOT_FOUND = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });

/** Private files (a private item's PDF) for signed-in staff only. Never cached. */
export async function GET(request: Request, ctx: RouteContext<"/admin/files/[...key]">) {
  const objectKey = (await ctx.params).key.join("/");
  if (!/^private\/[\w/.-]+$/.test(objectKey) || objectKey.includes("..")) return NOT_FOUND();
  const user = await getStaff();
  if (!user || user.role === "QA_MODERATOR") return NOT_FOUND();
  const object = await getObject(objectKey);
  if (!object) return NOT_FOUND();
  const type = object.contentType.split(";")[0].trim().toLowerCase();
  const pdf = type === "application/pdf";
  const name = new URL(request.url).searchParams.get("name");
  const safe = (name ?? objectKey.split("/").pop() ?? "file").replace(/[^\w .()-]/g, "_").slice(0, 150);
  return new Response(object.body, {
    headers: {
      "Content-Type": pdf ? "application/pdf" : "application/octet-stream",
      "Content-Disposition": pdf && !name ? "inline" : `attachment; filename="${safe}"`,
      "Content-Security-Policy": "default-src 'none'; script-src 'none'; object-src 'none'; form-action 'none'; frame-ancestors 'self'",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
