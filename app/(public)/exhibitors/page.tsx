import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { getCurrentEdition } from "@/lib/edition";
import { ExhibitorCard } from "@/components/public/cards";
import { ShareButtons } from "@/components/public/share-buttons";
import { Button, EmptyState, Input, PageHeader, Section, Select } from "@/components/ui";

export const metadata: Metadata = {
  title: "Exhibitors",
  description: "Explore KUZANA SCEEZ exhibitors: search by name, sector and hall.",
};

export default async function ExhibitorsPage({ searchParams }: PageProps<"/exhibitors">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const sector = typeof sp.sector === "string" ? sp.sector : "";
  const hall = typeof sp.hall === "string" ? sp.hall : "";

  // Years with approved exhibitors. Default: the current edition, or the latest year that has any.
  const [yearRows, current] = await Promise.all([
    db.edition.findMany({
      where: { exhibitedBy: { some: { status: "APPROVED" } } },
      orderBy: { year: "desc" },
      select: { year: true, _count: { select: { exhibitedBy: { where: { status: "APPROVED" } } } } },
    }),
    getCurrentEdition(),
  ]);
  const years = yearRows.map((y) => y.year);
  const requested = typeof sp.year === "string" ? sp.year : "";
  const year =
    requested === "all" ? null : years.find((y) => String(y) === requested) ?? (current && years.includes(current.year) ? current.year : (years[0] ?? null));

  const where: Prisma.ExhibitorWhereInput = {
    status: "APPROVED",
    ...(year && { years: { some: { year } } }),
    ...(sector && { category: { slug: sector } }),
    ...(hall && { hall }),
    ...(q && {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { showcasing: { contains: q, mode: "insensitive" } },
        { products: { contains: q, mode: "insensitive" } },
        { stand: { contains: q, mode: "insensitive" } },
      ],
    }),
  };

  const [exhibitors, sectors, halls, total] = await Promise.all([
    db.exhibitor.findMany({
      where,
      orderBy: { name: "asc" },
      include: {
        category: true,
        media: {
          where: { kind: "BOOTH" },
          take: 1,
          orderBy: { sortOrder: "asc" },
        },
      },
      take: 300,
    }),
    db.exhibitorCategory.findMany({ orderBy: { sortOrder: "asc" } }),
    db.exhibitor.findMany({
      where: { status: "APPROVED", hall: { not: null }, ...(year && { years: { some: { year } } }) },
      distinct: ["hall"],
      select: { hall: true },
      orderBy: { hall: "asc" },
    }),
    db.exhibitor.count({ where: { status: "APPROVED", ...(year && { years: { some: { year } } }) } }),
  ]);

  return (
    <>
      <PageHeader
        title={year ? `Exhibitors ${year}` : "Exhibitors"}
        intro={`${total} organisations ${year ? `exhibited at KUZANA SCEEZ ${year}` : "have exhibited at KUZANA SCEEZ"}. Search by name or product, or filter by sector and hall.`}
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <ShareButtons title="Explore KUZANA SCEEZ exhibitors" path="/exhibitors" />
          <Link href="/exhibitors/access" className="text-sm font-semibold text-green-800 underline underline-offset-2 hover:text-green-900">
            Exhibiting? Edit your profile
          </Link>
        </div>
      </PageHeader>
      <Section>
        {years.length > 1 && (
          <nav aria-label="Year exhibited" className="mb-5 flex flex-wrap gap-2">
            {[...years.map((y) => ({ key: String(y), label: String(y), active: year === y })), { key: "all", label: "All years", active: year === null }].map((t) => (
              <Link
                key={t.key}
                href={`/exhibitors?year=${t.key}`}
                aria-current={t.active ? "page" : undefined}
                className={
                  t.active
                    ? "rounded-full bg-green-900 px-4 py-1.5 text-sm font-semibold text-white"
                    : "rounded-full border border-line bg-white px-4 py-1.5 text-sm font-semibold text-green-900 hover:border-green-800"
                }
              >
                {t.label}
              </Link>
            ))}
          </nav>
        )}
        <form className="mb-6 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]" role="search">
          <input type="hidden" name="year" value={year ? String(year) : "all"} />
          <label className="relative">
            <span className="sr-only">Search exhibitors</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
            <Input name="q" defaultValue={q} placeholder="Search name, product or stand" className="pl-10" type="search" />
          </label>
          <Select name="sector" defaultValue={sector} aria-label="Sector">
            <option value="">All sectors</option>
            {sectors.map((s) => (
              <option key={s.id} value={s.slug}>
                {s.name}
              </option>
            ))}
          </Select>
          <Select name="hall" defaultValue={hall} aria-label="Hall">
            <option value="">All halls</option>
            {halls.map((h) => (
              <option key={h.hall} value={h.hall!}>
                Hall {h.hall}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>

        {exhibitors.length ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {exhibitors.map((x) => (
              <ExhibitorCard key={x.id} exhibitor={x} />
            ))}
          </div>
        ) : (
          <EmptyState>{q || sector || hall ? "No exhibitors match your search." : "Exhibitors are being added as stands are registered."}</EmptyState>
        )}
      </Section>
    </>
  );
}
