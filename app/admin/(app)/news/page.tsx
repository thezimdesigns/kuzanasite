import { Plus } from "lucide-react";
import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { editionYears, readList, yearRange } from "@/lib/admin-list";
import { FilterSelect, ListFilters, ListSummary, Pager, PUBLISH_OPTIONS } from "@/components/admin/list-tools";
import { fileUrl } from "@/lib/files";
import { can, requireStaff } from "@/lib/permissions";
import { formatDate } from "@/lib/time";
import { AdminPage, PublishBadge, RowLink, Table } from "@/components/admin/ui";
import { Badge, ButtonLink } from "@/components/ui";

export const metadata = { title: "News" };

const KINDS = { UPDATE: "News updates", STORY: "Participant stories", INTERVIEW: "Interviews", series: "Series parts" };
const SORTS = { newest: "Newest first", oldest: "Oldest first", title: "Headline A–Z", updated: "Recently edited" };

export default async function AdminNews({ searchParams }: PageProps<"/admin/news">) {
  const user = await requireStaff();
  const list = readList("/admin/news", await searchParams, {
    sorts: Object.keys(SORTS),
    filters: { status: Object.keys(PUBLISH_OPTIONS), kind: Object.keys(KINDS), lead: ["yes"] },
  });
  const { status, kind, lead } = list.filter;
  const where: Prisma.NewsPostWhereInput = {
    AND: [
      // A post belongs to the year it is filed under, or else the year it was published.
      ...(list.year ? [{ OR: [{ edition: { year: list.year } }, { editionId: null, publishedAt: yearRange(list.year) }] }] : []),
      ...(list.q
        ? [{ OR: [{ title: { contains: list.q, mode: "insensitive" as const } }, { excerpt: { contains: list.q, mode: "insensitive" as const } }] }]
        : []),
      ...(status ? [{ publishStatus: status as Prisma.EnumPublishStatusFilter["equals"] }] : []),
      ...(kind === "series" ? [{ seriesId: { not: null } }] : kind ? [{ kind: kind as "UPDATE" | "STORY" | "INTERVIEW", seriesId: null }] : []),
      ...(lead ? [{ featured: true }] : []),
    ],
  };
  const orderBy: Prisma.NewsPostOrderByWithRelationInput =
    list.sort === "oldest"
      ? { publishedAt: "asc" }
      : list.sort === "title"
        ? { title: "asc" }
        : list.sort === "updated"
          ? { updatedAt: "desc" }
          : { publishedAt: "desc" };
  const [total, posts, years] = await Promise.all([
    db.newsPost.count({ where }),
    db.newsPost.findMany({ where, orderBy, skip: list.skip, take: list.per, include: { series: { select: { title: true } } } }),
    editionYears(),
  ]);
  return (
    <AdminPage
      title="News"
      description="News updates, participant stories, interviews and series parts. Stories and series also appear on the Stories page."
      actions={
        can(user, "press") && (
          <>
            <ButtonLink href="/admin/series" size="sm" variant="outline">
              Series
            </ButtonLink>
            <ButtonLink href="/admin/news/new?kind=STORY" size="sm" variant="outline">
              <Plus className="size-4" /> New participant story
            </ButtonLink>
            <ButtonLink href="/admin/news/new" size="sm">
              <Plus className="size-4" /> New update
            </ButtonLink>
          </>
        )
      }
    >
      <ListFilters list={list} placeholder="Search headlines" years={years} sorts={SORTS}>
        <FilterSelect name="kind" value={kind} any="Every kind" options={KINDS} />
        <FilterSelect name="status" value={status} any="Any status" options={PUBLISH_OPTIONS} />
        <FilterSelect name="lead" value={lead} any="Lead or not" options={{ yes: "Lead stories only" }} />
      </ListFilters>
      <ListSummary list={list} total={total} noun="posts" />
      <Table>
        <thead>
          <tr>
            <th />
            <th>Headline</th>
            <th>Date</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {posts.map((p) => (
            <tr key={p.id}>
              <td className="w-20">
                {p.coverKey && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={fileUrl(p.coverKey)!} alt="" className="h-10 w-16 rounded object-cover" loading="lazy" />
                )}
              </td>
              <td>
                <RowLink href={`/admin/news/${p.id}`}>{p.title}</RowLink> {p.featured && <Badge tone="orange">lead</Badge>}{" "}
                {p.series ? (
                  <Badge tone="green">
                    {p.series.title}
                    {p.seriesPart ? ` · Part ${p.seriesPart}` : ""}
                  </Badge>
                ) : (
                  p.kind !== "UPDATE" && <Badge tone="gold">{p.kind === "STORY" ? "story" : "interview"}</Badge>
                )}
              </td>
              <td className="whitespace-nowrap">{formatDate(p.publishedAt)}</td>
              <td>
                <PublishBadge status={p.publishStatus} />
              </td>
            </tr>
          ))}
          {posts.length === 0 && (
            <tr>
              <td colSpan={4} className="py-8 text-center text-muted">
                {list.filtered ? "Nothing matches these filters." : "No stories yet."}
              </td>
            </tr>
          )}
        </tbody>
      </Table>
      <Pager list={list} total={total} />
    </AdminPage>
  );
}
