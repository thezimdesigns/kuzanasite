import Link from "next/link";
import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { readList } from "@/lib/admin-list";
import { can, requireStaff } from "@/lib/permissions";
import { pruneAccessLog, shareEmailReady, TARGET_LABELS, targetAdminPath } from "@/lib/share-links";
import { FilterSelect, ListFilters, ListSummary, Pager } from "@/components/admin/list-tools";
import { ShareLinkRow } from "@/components/admin/share-panel";
import { AdminPage, Panel } from "@/components/admin/ui";
import { Alert } from "@/components/ui";

export const metadata = { title: "Private links" };

const STATES = { active: "Working", expired: "Expired", revoked: "Withdrawn" };

export default async function PrivateLinks({ searchParams }: PageProps<"/admin/private-links">) {
  const user = await requireStaff();
  const editable = can(user, "press");
  await pruneAccessLog().catch(() => null);
  const list = readList("/admin/private-links", await searchParams, { filters: { state: Object.keys(STATES), target: Object.keys(TARGET_LABELS) } });
  const { state, target } = list.filter;
  const now = new Date();
  const where: Prisma.ShareLinkWhereInput = {
    ...(target && { target: target as "NEWS" }),
    ...(state === "active" && { revokedAt: null, expiresAt: { gt: now } }),
    ...(state === "expired" && { revokedAt: null, expiresAt: { lte: now } }),
    ...(state === "revoked" && { revokedAt: { not: null } }),
    ...(list.q && {
      OR: [{ recipientName: { contains: list.q, mode: "insensitive" } }, { recipientEmail: { contains: list.q, mode: "insensitive" } }],
    }),
  };
  const [total, links] = await Promise.all([
    db.shareLink.count({ where }),
    db.shareLink.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: list.skip,
      take: list.per,
      include: { access: { orderBy: { at: "desc" }, take: 200 } },
    }),
  ]);
  // Titles of the shared items, by kind.
  const ids = (t: "NEWS" | "DOCUMENT" | "REPORT") => links.filter((l) => l.target === t).map((l) => l.targetId);
  const [news, docs, reports] = await Promise.all([
    db.newsPost.findMany({ where: { id: { in: ids("NEWS") } }, select: { id: true, title: true } }),
    db.document.findMany({ where: { id: { in: ids("DOCUMENT") } }, select: { id: true, title: true } }),
    db.report.findMany({ where: { id: { in: ids("REPORT") } }, select: { id: true, title: true } }),
  ]);
  const titles = new Map([...news, ...docs, ...reports].map((x) => [x.id, x.title]));

  return (
    <AdminPage
      title="Private links"
      description="Everything shared privately. To share something, open the news story, report or document and use Private links at the bottom of its page."
    >
      {!shareEmailReady() && (
        <div className="mb-4">
          <Alert tone="orange">Email is not set up on this site, so private links can&apos;t be opened.</Alert>
        </div>
      )}
      <ListFilters list={list} placeholder="Search by name or email">
        <FilterSelect name="state" value={state} any="Any state" options={STATES} />
        <FilterSelect name="target" value={target} any="Anything shared" options={TARGET_LABELS} />
      </ListFilters>
      <ListSummary list={list} total={total} noun="links" />
      <Panel>
        {links.length ? (
          <ul className="divide-y divide-line">
            {links.map((l) => (
              <ShareLinkRow
                key={l.id}
                link={l}
                back="/admin/private-links"
                editable={editable}
                title={
                  <p className="mb-1 text-sm">
                    <span className="text-muted">{TARGET_LABELS[l.target]}: </span>
                    <Link href={targetAdminPath(l.target, l.targetId)} className="font-heading font-bold text-green-900 hover:underline">
                      {titles.get(l.targetId) ?? "Deleted item"}
                    </Link>
                  </p>
                }
              />
            ))}
          </ul>
        ) : (
          <p className="py-8 text-center text-muted">{list.filtered ? "No links match these filters." : "Nothing has been shared privately yet."}</p>
        )}
      </Panel>
      <Pager list={list} total={total} />
    </AdminPage>
  );
}
