import { Plus } from "lucide-react";
import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { editionYears, readList } from "@/lib/admin-list";
import { ListFilters, ListSummary, Pager } from "@/components/admin/list-tools";
import { can, requireStaff } from "@/lib/permissions";
import { AdminPage, RowLink, Table } from "@/components/admin/ui";
import { ButtonLink } from "@/components/ui";

export const metadata = { title: "Venues" };

export default async function AdminVenues({ searchParams }: PageProps<"/admin/venues">) {
  const user = await requireStaff();
  const list = readList("/admin/venues", await searchParams);
  const where: Prisma.VenueWhereInput = {
    ...(list.year && { events: { some: { edition: { year: list.year } } } }),
    ...(list.q && { AND: [{ OR: [{ name: { contains: list.q, mode: "insensitive" } }, { address: { contains: list.q, mode: "insensitive" } }] }] }),
  };
  const [total, venues, years] = await Promise.all([
    db.venue.count({ where }),
    db.venue.findMany({
      where,
      orderBy: { sortOrder: "asc" },
      skip: list.skip,
      take: list.per,
      include: { _count: { select: { events: true } }, events: { select: { edition: { select: { year: true } } }, distinct: ["editionId"] } },
    }),
    editionYears(),
  ]);
  return (
    <AdminPage
      title="Venues"
      actions={
        can(user, "programme") && (
          <ButtonLink href="/admin/venues/new" size="sm">
            <Plus className="size-4" /> New venue
          </ButtonLink>
        )
      }
    >
      <ListFilters list={list} placeholder="Search venues" years={years} yearLabel="Used in any year" />
      <ListSummary list={list} total={total} noun="venues" />
      <Table>
        <thead>
          <tr>
            <th>Venue</th>
            <th>Address</th>
            <th>Years used</th>
            <th>Events</th>
          </tr>
        </thead>
        <tbody>
          {venues.map((v) => (
            <tr key={v.id}>
              <td>
                <RowLink href={`/admin/venues/${v.id}`}>{v.name}</RowLink>
              </td>
              <td>{v.address ?? "-"}</td>
              <td className="text-xs tabular-nums">{[...new Set(v.events.map((e) => e.edition.year))].sort().join(", ") || "-"}</td>
              <td>{v._count.events}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Pager list={list} total={total} />
    </AdminPage>
  );
}
