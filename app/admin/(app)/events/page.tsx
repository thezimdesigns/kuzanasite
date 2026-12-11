import Link from "next/link";
import { Plus } from "lucide-react";
import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { editionYears, readList } from "@/lib/admin-list";
import { FilterSelect, ListFilters, ListSummary, Pager, PUBLISH_OPTIONS } from "@/components/admin/list-tools";
import { getCurrentEdition } from "@/lib/edition";
import { can, requireStaff } from "@/lib/permissions";
import { computeStatus, formatRange, STATUS_LABELS } from "@/lib/time";
import { StatusControl } from "@/components/admin/status-control";
import { AdminPage, PublishBadge, RowLink, Table } from "@/components/admin/ui";
import { Badge, ButtonLink } from "@/components/ui";

export const metadata = { title: "Events" };

const SORTS = { date: "By date", latest: "Latest first", title: "Title A–Z" };

export default async function AdminEvents({ searchParams }: PageProps<"/admin/events">) {
  const user = await requireStaff();
  const editable = can(user, "programme");
  const edition = await getCurrentEdition();
  const [venues, categories, years] = await Promise.all([
    db.venue.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.eventCategory.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    editionYears(),
  ]);
  const list = readList("/admin/events", await searchParams, {
    sorts: Object.keys(SORTS),
    defaultYear: edition?.year ?? null,
    filters: {
      status: Object.keys(PUBLISH_OPTIONS),
      venue: venues.map((v) => v.id),
      category: categories.map((c) => c.id),
      type: ["conference", "single"],
    },
  });
  const { status, venue, category, type } = list.filter;
  const where: Prisma.EventWhereInput = {
    ...(list.year && { edition: { year: list.year } }),
    ...(list.q && { title: { contains: list.q, mode: "insensitive" } }),
    ...(status && { publishStatus: status as "PUBLISHED" }),
    ...(venue && { venueId: venue }),
    ...(category && { categoryId: category }),
    ...(type && { isConference: type === "conference" }),
  };
  const orderBy: Prisma.EventOrderByWithRelationInput[] =
    list.sort === "latest" ? [{ startsAt: "desc" }] : list.sort === "title" ? [{ title: "asc" }] : [{ startsAt: "asc" }, { sortOrder: "asc" }];
  const [total, events] = await Promise.all([
    db.event.count({ where }),
    db.event.findMany({
      where,
      orderBy,
      skip: list.skip,
      take: list.per,
      include: {
        venue: true,
        category: true,
        edition: { select: { year: true } },
        _count: { select: { sessions: true } },
      },
    }),
  ]);
  const now = new Date();

  return (
    <AdminPage
      title="Events & sessions"
      description={list.year ? `KUZANA SCEEZ ${list.year}` : "Every year"}
      actions={
        editable && (
          <ButtonLink href="/admin/events/new" size="sm">
            <Plus className="size-4" /> New event
          </ButtonLink>
        )
      }
    >
      <ListFilters list={list} placeholder="Search events" years={years} allYearsValue="all" sorts={SORTS}>
        <FilterSelect name="venue" value={venue} any="Any venue" options={Object.fromEntries(venues.map((v) => [v.id, v.name]))} />
        <FilterSelect name="category" value={category} any="Any category" options={Object.fromEntries(categories.map((c) => [c.id, c.name]))} />
        <FilterSelect name="type" value={type} any="Any kind" options={{ conference: "Conferences (with sessions)", single: "Single events" }} />
        <FilterSelect name="status" value={status} any="Any status" options={PUBLISH_OPTIONS} />
      </ListFilters>
      <ListSummary list={list} total={total} noun="events" />
      <Table>
        <thead>
          <tr>
            <th>Event</th>
            <th>When</th>
            <th>Venue</th>
            <th>Now</th>
            <th>Override</th>
            <th>Publish</th>
          </tr>
        </thead>
        <tbody>
          {events.map((e) => (
            <tr key={e.id}>
              <td>
                <RowLink href={`/admin/events/${e.id}`}>{e.title}</RowLink>
                <div className="text-xs text-muted">
                  {!list.year && `${e.edition.year} · `}
                  {e.category?.name}
                  {e.isConference && ` · ${e._count.sessions} sessions`}
                </div>
              </td>
              <td className="whitespace-nowrap">{formatRange(e.startsAt, e.endsAt, e.timeTbc, e.dailyHours)}</td>
              <td>{e.venue?.name ?? "-"}</td>
              <td>
                <Badge tone={computeStatus(e, now) === "LIVE" ? "orange" : "neutral"}>{STATUS_LABELS[computeStatus(e, now)]}</Badge>
              </td>
              <td>{editable ? <StatusControl id={e.id} value={e.statusOverride} note={e.statusNote} /> : (e.statusOverride ?? "auto")}</td>
              <td>
                <PublishBadge status={e.publishStatus} />
              </td>
            </tr>
          ))}
          {events.length === 0 && (
            <tr>
              <td colSpan={6} className="py-8 text-center text-muted">
                {list.filtered ? (
                  "No events match these filters."
                ) : list.year ? (
                  <>
                    No events for {list.year} yet.{" "}
                    <Link href={list.href({ year: "all" })} className="font-semibold text-green-800 underline underline-offset-2">
                      Show every year
                    </Link>
                  </>
                ) : (
                  "No events yet."
                )}
              </td>
            </tr>
          )}
        </tbody>
      </Table>
      <Pager list={list} total={total} />
    </AdminPage>
  );
}
