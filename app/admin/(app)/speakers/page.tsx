import { Plus } from "lucide-react";
import type { Prisma } from "@/lib/generated/prisma/client";
import { PublishStatus } from "@/lib/generated/prisma/enums";
import { db } from "@/lib/db";
import { editionYears, readList } from "@/lib/admin-list";
import { can, requireStaff } from "@/lib/permissions";
import { ListFilters, ListSummary, Pager } from "@/components/admin/list-tools";
import { AdminPage, PublishBadge, RowLink, Table } from "@/components/admin/ui";
import { ButtonLink, Select } from "@/components/ui";

export const metadata = { title: "Speakers" };

const SORTS = { name: "Name A–Z", most: "Most appearances", newest: "Newest first", updated: "Recently edited" };

export default async function AdminSpeakers({ searchParams }: PageProps<"/admin/speakers">) {
  const user = await requireStaff();
  const list = readList("/admin/speakers", await searchParams, {
    sorts: Object.keys(SORTS),
    filters: { status: Object.values(PublishStatus), photo: ["yes", "no"], linked: ["yes", "no"] },
  });
  const { status, photo, linked } = list.filter;
  const inYear: Prisma.PersonWhereInput | undefined = list.year
    ? {
        OR: [
          { eventRoles: { some: { event: { edition: { year: list.year } } } } },
          { sessionRoles: { some: { session: { event: { edition: { year: list.year } } } } } },
        ],
      }
    : undefined;
  const where: Prisma.PersonWhereInput = {
    AND: [
      ...(inYear ? [inYear] : []),
      ...(list.q
        ? [
            {
              OR: [
                { name: { contains: list.q, mode: "insensitive" as const } },
                { organisation: { contains: list.q, mode: "insensitive" as const } },
                { jobTitle: { contains: list.q, mode: "insensitive" as const } },
              ],
            },
          ]
        : []),
      ...(status ? [{ publishStatus: status as PublishStatus }] : []),
      ...(photo === "yes" ? [{ photoKey: { not: null } }] : photo === "no" ? [{ photoKey: null }] : []),
      ...(linked === "no"
        ? [{ eventRoles: { none: {} }, sessionRoles: { none: {} } }]
        : linked === "yes"
          ? [{ OR: [{ eventRoles: { some: {} } }, { sessionRoles: { some: {} } }] }]
          : []),
    ],
  };
  const orderBy: Prisma.PersonOrderByWithRelationInput[] =
    list.sort === "most"
      ? [{ eventRoles: { _count: "desc" } }, { name: "asc" }]
      : list.sort === "newest"
        ? [{ createdAt: "desc" }]
        : list.sort === "updated"
          ? [{ updatedAt: "desc" }]
          : [{ name: "asc" }];

  const [total, people, years] = await Promise.all([
    db.person.count({ where }),
    db.person.findMany({
      where,
      orderBy,
      skip: list.skip,
      take: list.per,
      include: {
        eventRoles: { select: { event: { select: { edition: { select: { year: true } } } } } },
        sessionRoles: { select: { session: { select: { event: { select: { edition: { select: { year: true } } } } } } } },
      },
    }),
    editionYears(),
  ]);

  return (
    <AdminPage
      title="Speakers & participants"
      actions={
        can(user, "programme") && (
          <ButtonLink href="/admin/speakers/new" size="sm">
            <Plus className="size-4" /> New person
          </ButtonLink>
        )
      }
    >
      <ListFilters list={list} placeholder="Search name, title or organisation" years={years} sorts={SORTS}>
        <Select name="status" defaultValue={status ?? ""} aria-label="Status">
          <option value="">Any status</option>
          {Object.values(PublishStatus).map((s) => (
            <option key={s} value={s}>
              {s[0] + s.slice(1).toLowerCase()}
            </option>
          ))}
        </Select>
        <Select name="photo" defaultValue={photo ?? ""} aria-label="Photo">
          <option value="">With or without photo</option>
          <option value="yes">Has a photo</option>
          <option value="no">No photo</option>
        </Select>
        <Select name="linked" defaultValue={linked ?? ""} aria-label="Appearances">
          <option value="">Any appearances</option>
          <option value="yes">In the programme</option>
          <option value="no">Not in any event</option>
        </Select>
      </ListFilters>
      <ListSummary list={list} total={total} noun="people" />
      <Table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Organisation</th>
            <th>Years</th>
            <th>Appearances</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {people.map((p) => {
            const appearances = [...p.eventRoles.map((r) => r.event.edition.year), ...p.sessionRoles.map((r) => r.session.event.edition.year)];
            return (
              <tr key={p.id}>
                <td>
                  <RowLink href={`/admin/speakers/${p.id}`}>{p.name}</RowLink>
                  <div className="text-xs text-muted">{p.jobTitle}</div>
                </td>
                <td>{p.organisation ?? "-"}</td>
                <td className="text-xs whitespace-nowrap tabular-nums">{[...new Set(appearances)].sort().join(", ") || "-"}</td>
                <td className="tabular-nums">{appearances.length}</td>
                <td>
                  <PublishBadge status={p.publishStatus} />
                </td>
              </tr>
            );
          })}
          {people.length === 0 && (
            <tr>
              <td colSpan={5} className="py-8 text-center text-muted">
                {list.filtered ? "No one matches these filters." : "No speakers yet. Add them here or straight from an event or session."}
              </td>
            </tr>
          )}
        </tbody>
      </Table>
      <Pager list={list} total={total} />
    </AdminPage>
  );
}
