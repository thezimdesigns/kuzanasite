import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { editionYears, readList } from "@/lib/admin-list";
import { FilterSelect, ListFilters, ListSummary, Pager, PUBLISH_OPTIONS } from "@/components/admin/list-tools";
import { can, requireStaff } from "@/lib/permissions";
import { formatDate } from "@/lib/time";
import { AlbumForm } from "@/components/admin/album-form";
import { AdminPage, Panel, PublishBadge, RowLink, Table } from "@/components/admin/ui";

export const metadata = { title: "Galleries" };

export default async function AdminGalleries({ searchParams }: PageProps<"/admin/galleries">) {
  const user = await requireStaff();
  const list = readList("/admin/galleries", await searchParams, { filters: { status: Object.keys(PUBLISH_OPTIONS), empty: ["yes"] } });
  const { status, empty } = list.filter;
  const where: Prisma.PhotoAlbumWhereInput = {
    ...(list.year && { edition: { year: list.year } }),
    ...(list.q && { title: { contains: list.q, mode: "insensitive" } }),
    ...(status && { publishStatus: status as "PUBLISHED" }),
    ...(empty && { photos: { none: {} } }),
  };
  const [total, albums, events, years] = await Promise.all([
    db.photoAlbum.count({ where }),
    db.photoAlbum.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      skip: list.skip,
      take: list.per,
      include: { _count: { select: { photos: true } }, edition: { select: { year: true } } },
    }),
    db.event.findMany({
      orderBy: { startsAt: "asc" },
      select: { id: true, title: true },
    }),
    editionYears(),
  ]);
  return (
    <AdminPage title="Photo galleries" description="Create an album, then upload photos straight from a phone or laptop.">
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        {can(user, "media") && (
          <Panel title="New album">
            <AlbumForm
              events={events}
              values={{
                title: "",
                slug: "",
                description: "",
                date: "",
                eventId: "",
                photographer: "",
                sortOrder: 0,
                publishStatus: "PUBLISHED",
              }}
            />
          </Panel>
        )}
        <div>
          <ListFilters list={list} placeholder="Search albums" years={years}>
            <FilterSelect name="status" value={status} any="Any status" options={PUBLISH_OPTIONS} />
            <FilterSelect name="empty" value={empty} any="With or without photos" options={{ yes: "Empty albums" }} />
          </ListFilters>
          <ListSummary list={list} total={total} noun="albums" />
          <Table className="h-fit">
            <thead>
              <tr>
                <th>Album</th>
                <th>Photos</th>
                <th>Year</th>
                <th>Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {albums.map((a) => (
                <tr key={a.id}>
                  <td>
                    <RowLink href={`/admin/galleries/${a.id}`}>{a.title}</RowLink>
                  </td>
                  <td>{a._count.photos}</td>
                  <td className="tabular-nums">{a.edition.year}</td>
                  <td className="whitespace-nowrap">{a.date ? formatDate(a.date) : "-"}</td>
                  <td>
                    <PublishBadge status={a.publishStatus} />
                  </td>
                </tr>
              ))}
              {albums.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-muted">
                    {list.filtered ? "No albums match these filters." : "No albums yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </Table>
          <Pager list={list} total={total} />
        </div>
      </div>
    </AdminPage>
  );
}
