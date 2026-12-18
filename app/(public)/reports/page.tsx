import type { Metadata } from "next";
import Link from "next/link";
import { Download, Search } from "lucide-react";
import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { readList, yearRange } from "@/lib/admin-list";
import { formatBytes } from "@/lib/files";
import { reportCategories, reportYears } from "@/lib/reports";
import { formatDate } from "@/lib/time";
import { AutoSubmitForm } from "@/components/admin/auto-submit";
import { Pager } from "@/components/admin/list-tools";
import { ReportCover } from "@/components/public/report-cover";
import { Input, PageHeader, Section, Select, cn } from "@/components/ui";

export const metadata: Metadata = {
  title: "Reports",
  description: "Reports from KUZANA SCEEZ events, activities and meetings, free to read and download as PDF.",
  alternates: { canonical: "/reports" },
};

const SORTS = { new: "Newest first", old: "Oldest first", title: "Title, A to Z" } as const;
const ORDER: Record<keyof typeof SORTS, Prisma.ReportOrderByWithRelationInput[]> = {
  new: [{ publishedAt: "desc" }, { createdAt: "desc" }],
  old: [{ publishedAt: "asc" }, { createdAt: "asc" }],
  title: [{ title: "asc" }],
};

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const [categories, years] = await Promise.all([reportCategories(), reportYears()]);
  const list = readList("/reports", await searchParams, {
    sorts: Object.keys(SORTS),
    filters: { category: categories.map((c) => c.slug) },
    sizes: [12, 24, 48],
    defaultPer: 12,
  });
  const category = categories.find((c) => c.slug === list.filter.category);
  const base: Prisma.ReportWhereInput = {
    publishStatus: "PUBLISHED",
    ...(list.year && { publishedAt: yearRange(list.year) }),
    ...(list.q && {
      OR: [
        { title: { contains: list.q, mode: "insensitive" } },
        { intro: { contains: list.q, mode: "insensitive" } },
        { summary: { contains: list.q, mode: "insensitive" } },
        { location: { contains: list.q, mode: "insensitive" } },
      ],
    }),
  };
  const where = { ...base, ...(category && { categoryId: category.id }) };
  const [total, reports, perCategory] = await Promise.all([
    db.report.count({ where }),
    db.report.findMany({
      where,
      orderBy: ORDER[list.sort as keyof typeof SORTS],
      skip: list.skip,
      take: list.per,
      include: { category: { select: { name: true, slug: true } } },
    }),
    db.report.groupBy({ by: ["categoryId"], where: base, _count: true }),
  ]);
  const countFor = (id?: string) => (id ? (perCategory.find((g) => g.categoryId === id)?._count ?? 0) : perCategory.reduce((n, g) => n + g._count, 0));
  const shownCategories = categories.filter((c) => countFor(c.id) > 0 || c.id === category?.id);

  const categoryLinks = [
    { slug: null, name: "All reports", count: countFor() },
    ...shownCategories.map((c) => ({ slug: c.slug, name: c.name, count: countFor(c.id) })),
  ];

  return (
    <>
      <PageHeader
        title={category ? category.name : "Reports"}
        intro={category?.description ?? "Reports from KUZANA events, activities and meetings. Read them online or download the PDF."}
        back={category ? { href: list.href({ category: null }), label: "All reports" } : undefined}
      />
      <Section>
        <div className="grid gap-8 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
          <nav aria-label="Report categories" className="lg:sticky lg:top-24 lg:self-start">
            <h2 className="mb-2 hidden font-heading font-bold text-green-900 lg:block">Categories</h2>
            <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:block lg:space-y-0.5 lg:overflow-visible lg:px-0">
              {categoryLinks.map((c) => {
                const on = (c.slug ?? undefined) === category?.slug;
                return (
                  <li key={c.slug ?? "all"} className="shrink-0">
                    <Link
                      href={list.href({ category: c.slug })}
                      aria-current={on ? "page" : undefined}
                      className={cn(
                        "flex items-center justify-between gap-3 rounded-[var(--radius-control)] px-3 py-2 text-sm font-semibold whitespace-nowrap transition-colors",
                        on
                          ? "bg-green-900 text-white"
                          : "border border-line bg-white text-green-900 hover:border-green-800 lg:border-transparent lg:bg-transparent lg:hover:bg-cream-dark",
                      )}
                    >
                      {c.name}
                      <span className={cn("tabular-nums", on ? "text-white/75" : "text-muted")}>{c.count}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="min-w-0">
            <AutoSubmitForm role="search" className="flex flex-wrap gap-2 [&>*]:min-w-[9rem] [&>*]:flex-1">
              {category && <input type="hidden" name="category" value={category.slug} />}
              {list.per !== list.defaultPer && <input type="hidden" name="per" value={list.per} />}
              <label className="relative min-w-[14rem]! flex-[2]!">
                <span className="sr-only">Search reports</span>
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
                <Input name="q" type="search" defaultValue={list.q} placeholder="Search titles and summaries" className="pl-9" />
              </label>
              <Select name="year" defaultValue={list.year ? String(list.year) : ""} aria-label="Year published">
                <option value="">Any year</option>
                {years.map((y) => (
                  <option key={y.year} value={y.year}>
                    {y.year}
                  </option>
                ))}
              </Select>
              <Select name="sort" defaultValue={list.sort} aria-label="Sort">
                {Object.entries(SORTS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </AutoSubmitForm>

            <div className="mt-4 mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm text-muted">
              <p aria-live="polite">
                {total === 0
                  ? "No reports"
                  : list.skip >= total
                    ? `There are only ${total} reports.`
                    : `Showing ${list.skip + 1}-${Math.min(list.skip + list.per, total)} of ${total} ${total === 1 ? "report" : "reports"}`}
                {list.filtered && (
                  <>
                    {" "}
                    <Link href="/reports" className="font-semibold text-green-800 underline underline-offset-2">
                      Clear filters
                    </Link>
                  </>
                )}
              </p>
              {total > list.sizes[0] && (
                <div className="flex items-center gap-1" role="group" aria-label="Reports per page">
                  <span className="mr-1">Show</span>
                  {list.sizes.map((n) => (
                    <Link
                      key={n}
                      href={list.href({ per: n === list.defaultPer ? null : n })}
                      aria-current={n === list.per ? "true" : undefined}
                      className={cn(
                        "grid h-8 min-w-8 place-items-center rounded-[var(--radius-control)] px-2 font-semibold tabular-nums",
                        n === list.per ? "bg-green-900 text-white" : "text-green-800 hover:bg-cream-dark",
                      )}
                    >
                      {n}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {reports.length > 0 ? (
              <ol className="space-y-4">
                {reports.map((r) => (
                  <li key={r.id}>
                    <article className="group relative grid grid-cols-[5.5rem_minmax(0,1fr)] gap-4 rounded-[var(--radius-card)] border border-line bg-white p-3 transition-[border-color,box-shadow] duration-300 ease-[var(--ease-out-expo)] hover:border-green-800/40 hover:shadow-[var(--shadow-lift)] sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:gap-6 sm:p-4">
                      <ReportCover report={r} sizes="120px" className="text-[0.62rem] sm:text-xs" />
                      <div className="flex min-w-0 flex-col">
                        <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
                          {r.category && <span className="font-semibold text-green-900">{r.category.name}</span>}
                          <span>{r.heldOn ? `Held ${formatDate(r.heldOn)}` : `Published ${formatDate(r.publishedAt)}`}</span>
                          {r.location && <span>{r.location}</span>}
                        </p>
                        <h2 className="mt-1 font-heading text-lg leading-snug font-bold text-balance text-ink sm:text-xl">
                          <Link href={`/reports/${r.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none">
                            {r.title}
                          </Link>
                        </h2>
                        <p className="mt-1 line-clamp-2 text-sm text-muted sm:line-clamp-3">{r.intro}</p>
                        {r.key && (
                          <a
                            href={`/r/${r.code}`}
                            className="relative z-10 mt-auto inline-flex w-fit items-center gap-1.5 pt-3 text-sm font-semibold text-green-800 hover:text-orange-dark"
                          >
                            <Download className="size-4" aria-hidden /> Download PDF
                            {r.size ? <span className="font-normal text-muted">({formatBytes(r.size)})</span> : null}
                          </a>
                        )}
                      </div>
                    </article>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="rounded-[var(--radius-card)] border border-dashed border-line bg-white px-6 py-12 text-center">
                <p className="font-heading text-lg font-bold text-green-900">{list.filtered ? "No reports match your search" : "Reports will appear here"}</p>
                <p className="mt-1 text-sm text-muted">
                  {list.filtered ? (
                    <>
                      Try other words, or{" "}
                      <Link href="/reports" className="font-semibold text-green-800 underline underline-offset-2">
                        see all reports
                      </Link>
                      .
                    </>
                  ) : (
                    "Reports from KUZANA events, activities and meetings are published here once they are ready."
                  )}
                </p>
              </div>
            )}
            <Pager list={list} total={total} />
          </div>
        </div>
      </Section>
    </>
  );
}
