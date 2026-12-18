import { Plus } from "lucide-react";
import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { readList, yearRange } from "@/lib/admin-list";
import { formatBytes } from "@/lib/files";
import { can, requireStaff } from "@/lib/permissions";
import { reportCategories } from "@/lib/reports";
import { formatDate } from "@/lib/time";
import { deleteReportCategory } from "@/app/admin/actions/reports";
import { ActionButton } from "@/components/admin/admin-form";
import { FilterSelect, ListFilters, ListSummary, Pager, PUBLISH_OPTIONS } from "@/components/admin/list-tools";
import { ReportCategoryForm } from "@/components/admin/report-form";
import { AdminPage, Panel, PublishBadge, ReadOnlyNotice, RowLink, Table, Tabs } from "@/components/admin/ui";
import { ButtonLink } from "@/components/ui";

export const metadata = { title: "Reports" };

const SORTS = { new: "Newest first", old: "Oldest first", title: "Title A-Z", downloads: "Most downloaded" };
const ORDER: Record<string, Prisma.ReportOrderByWithRelationInput[]> = {
  new: [{ publishedAt: "desc" }, { createdAt: "desc" }],
  old: [{ publishedAt: "asc" }],
  title: [{ title: "asc" }],
  downloads: [{ downloads: "desc" }],
};

export default async function AdminReports({ searchParams }: PageProps<"/admin/reports">) {
  const user = await requireStaff();
  const editable = can(user, "press");
  const sp = await searchParams;
  const tab = sp.tab === "categories" ? "categories" : "reports";
  const [categories, total] = await Promise.all([reportCategories(), db.report.count()]);

  return (
    <AdminPage
      title="Reports"
      description="PDF reports of past events, activities and meetings, shown at /reports. Each report has a QR code that downloads its PDF."
      actions={
        editable && (
          <ButtonLink href="/admin/reports/new" size="sm">
            <Plus className="size-4" /> New report
          </ButtonLink>
        )
      }
    >
      <Tabs
        current={tab}
        tabs={[
          { value: "reports", label: "Reports", href: "/admin/reports", count: total },
          { value: "categories", label: "Categories", href: "/admin/reports?tab=categories", count: categories.length },
        ]}
      />
      {tab === "reports" ? <ReportList sp={sp} categories={categories} /> : <Categories categories={categories} editable={editable} />}
    </AdminPage>
  );
}

async function ReportList({ sp, categories }: { sp: Record<string, string | string[] | undefined>; categories: { id: string; name: string }[] }) {
  const list = readList("/admin/reports", sp, {
    sorts: Object.keys(SORTS),
    filters: { status: Object.keys(PUBLISH_OPTIONS), category: [...categories.map((c) => c.id), "none"], file: ["yes", "no"] },
  });
  const { status, category, file } = list.filter;
  const where: Prisma.ReportWhereInput = {
    ...(list.year && { publishedAt: yearRange(list.year) }),
    ...(list.q && { OR: [{ title: { contains: list.q, mode: "insensitive" } }, { code: list.q.toLowerCase() }] }),
    ...(status && { publishStatus: status as "PUBLISHED" }),
    ...(category && { categoryId: category === "none" ? null : category }),
    ...(file === "yes" ? { key: { not: null } } : file === "no" ? { key: null } : {}),
  };
  const thisYear = new Date().getUTCFullYear();
  const years = Array.from({ length: Math.max(1, thisYear - 2025) }, (_, i) => thisYear - i);
  const [total, reports] = await Promise.all([
    db.report.count({ where }),
    db.report.findMany({ where, orderBy: ORDER[list.sort], skip: list.skip, take: list.per, include: { category: { select: { name: true } } } }),
  ]);

  return (
    <>
      <ListFilters list={list} placeholder="Search titles or QR codes" years={years} sorts={SORTS}>
        <FilterSelect
          name="category"
          value={category}
          any="Any category"
          options={{ ...Object.fromEntries(categories.map((c) => [c.id, c.name])), none: "No category" }}
        />
        <FilterSelect name="status" value={status} any="Any status" options={PUBLISH_OPTIONS} />
        <FilterSelect name="file" value={file} any="With or without PDF" options={{ yes: "PDF uploaded", no: "Waiting for PDF" }} />
      </ListFilters>
      <ListSummary list={list} total={total} noun="reports" />
      <Table>
        <thead>
          <tr>
            <th>Title</th>
            <th>Category</th>
            <th>Published</th>
            <th>PDF</th>
            <th className="text-right">Downloads</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {reports.map((r) => (
            <tr key={r.id}>
              <td>
                <RowLink href={`/admin/reports/${r.id}`}>{r.title}</RowLink>
                <div className="text-xs text-muted">QR /r/{r.code}</div>
              </td>
              <td>{r.category?.name ?? <span className="text-muted">None</span>}</td>
              <td className="whitespace-nowrap">{formatDate(r.publishedAt)}</td>
              <td className="whitespace-nowrap">{r.key ? formatBytes(r.size) : <span className="font-semibold text-orange-dark">Waiting</span>}</td>
              <td className="text-right tabular-nums">{r.downloads}</td>
              <td>
                <PublishBadge status={r.publishStatus} />
              </td>
            </tr>
          ))}
          {reports.length === 0 && (
            <tr>
              <td colSpan={6} className="py-8 text-center text-muted">
                {list.filtered ? "No reports match these filters." : "No reports yet. Add the first with New report."}
              </td>
            </tr>
          )}
        </tbody>
      </Table>
      <Pager list={list} total={total} />
    </>
  );
}

async function Categories({
  categories,
  editable,
}: {
  categories: { id: string; name: string; slug: string; description: string | null; sortOrder: number }[];
  editable: boolean;
}) {
  const counts = await db.report.groupBy({ by: ["categoryId"], _count: true });
  const count = (id: string) => counts.find((c) => c.categoryId === id)?._count ?? 0;
  return (
    <div className="space-y-3">
      {!editable && <ReadOnlyNotice />}
      <p className="max-w-[70ch] text-sm text-muted">
        Visitors filter reports by these on the reports page. Categories with no published reports are hidden there.
      </p>
      {categories.map((c) => (
        <details key={c.id} className="rounded-[var(--radius-card)] border border-line bg-white open:border-green-800/40">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 [&::-webkit-details-marker]:hidden">
            <span className="font-heading font-semibold text-ink">{c.name}</span>
            <span className="min-w-0 flex-1 truncate text-sm text-muted">{c.description}</span>
            <span className="text-xs text-muted tabular-nums">
              {count(c.id)} {count(c.id) === 1 ? "report" : "reports"}
            </span>
          </summary>
          {editable && (
            <div className="border-t border-line px-4 py-4">
              <ReportCategoryForm values={{ id: c.id, name: c.name, slug: c.slug, description: c.description ?? "", sortOrder: c.sortOrder }} />
              <div className="mt-3 border-t border-line pt-3">
                <ActionButton
                  action={deleteReportCategory.bind(null, c.id)}
                  variant="ghost"
                  confirm={`Delete the category "${c.name}"? Its ${count(c.id)} reports stay, without a category.`}
                >
                  Delete category
                </ActionButton>
              </div>
            </div>
          )}
        </details>
      ))}
      {editable && (
        <Panel title="Add a category" className="mt-4">
          <ReportCategoryForm values={{ name: "", slug: "", description: "", sortOrder: categories.length }} />
        </Panel>
      )}
    </div>
  );
}
