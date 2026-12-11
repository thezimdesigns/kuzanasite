import { Plus } from "lucide-react";
import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { editionYears, readList } from "@/lib/admin-list";
import { FilterSelect, ListFilters, ListSummary, Pager, PUBLISH_OPTIONS } from "@/components/admin/list-tools";
import { formatBytes } from "@/lib/files";
import { DOCUMENT_TYPE_LABELS } from "@/lib/options";
import { can, requireStaff } from "@/lib/permissions";
import { formatDate } from "@/lib/time";
import { AdminPage, PublishBadge, RowLink, Table } from "@/components/admin/ui";
import { ButtonLink } from "@/components/ui";

export const metadata = { title: "Documents & press" };

export default async function AdminDocuments({ searchParams }: PageProps<"/admin/documents">) {
  const user = await requireStaff();
  const list = readList("/admin/documents", await searchParams, {
    filters: { status: Object.keys(PUBLISH_OPTIONS), type: Object.keys(DOCUMENT_TYPE_LABELS), file: ["yes", "no"] },
  });
  const { status, type, file } = list.filter;
  const where: Prisma.DocumentWhereInput = {
    ...(list.year && { edition: { year: list.year } }),
    ...(list.q && { title: { contains: list.q, mode: "insensitive" } }),
    ...(status && { publishStatus: status as "PUBLISHED" }),
    ...(type && { type: type as keyof typeof DOCUMENT_TYPE_LABELS }),
    ...(file === "yes" ? { key: { not: null } } : file === "no" ? { key: null } : {}),
  };
  const [total, docs, years] = await Promise.all([
    db.document.count({ where }),
    db.document.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      skip: list.skip,
      take: list.per,
      include: { event: { select: { title: true } }, edition: { select: { year: true } } },
    }),
    editionYears(),
  ]);
  return (
    <AdminPage
      title="Documents & press"
      description="Press releases, speeches, presentations, press kits and reports for the media centre."
      actions={
        can(user, "press") && (
          <ButtonLink href="/admin/documents/new" size="sm">
            <Plus className="size-4" /> New document
          </ButtonLink>
        )
      }
    >
      <ListFilters list={list} placeholder="Search documents" years={years}>
        <FilterSelect name="type" value={type} any="Any type" options={DOCUMENT_TYPE_LABELS} />
        <FilterSelect name="status" value={status} any="Any status" options={PUBLISH_OPTIONS} />
        <FilterSelect name="file" value={file} any="With or without a file" options={{ yes: "Has a file", no: "Text only" }} />
      </ListFilters>
      <ListSummary list={list} total={total} noun="documents" />
      <Table>
        <thead>
          <tr>
            <th>Title</th>
            <th>Year</th>
            <th>Type</th>
            <th>Date</th>
            <th>File</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {docs.map((d) => (
            <tr key={d.id}>
              <td>
                <RowLink href={`/admin/documents/${d.id}`}>{d.title}</RowLink>
                {d.event && <div className="text-xs text-muted">{d.event.title}</div>}
              </td>
              <td className="tabular-nums">{d.edition.year}</td>
              <td>{DOCUMENT_TYPE_LABELS[d.type]}</td>
              <td className="whitespace-nowrap">{d.date ? formatDate(d.date) : "-"}</td>
              <td>{d.key ? formatBytes(d.size) : "text only"}</td>
              <td>
                <PublishBadge status={d.publishStatus} />
              </td>
            </tr>
          ))}
          {docs.length === 0 && (
            <tr>
              <td colSpan={6} className="py-8 text-center text-muted">
                {list.filtered ? "No documents match these filters." : "No documents yet."}
              </td>
            </tr>
          )}
        </tbody>
      </Table>
      <Pager list={list} total={total} />
    </AdminPage>
  );
}
