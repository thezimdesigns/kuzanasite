import Link from "next/link";
import { Camera, ChevronLeft, ChevronRight } from "lucide-react";
import type { Prisma } from "@/lib/generated/prisma/client";
import { ExhibitorSource, ExhibitorStatus } from "@/lib/generated/prisma/enums";
import { db } from "@/lib/db";
import { fileUrl } from "@/lib/files";
import { EXHIBITOR_STATUS_LABELS } from "@/lib/options";
import { requireStaff } from "@/lib/permissions";
import { formatDay, formatTime } from "@/lib/time";
import { AutoSubmitForm } from "@/components/admin/auto-submit";
import { AdminPage, RowLink, Table, Tabs } from "@/components/admin/ui";
import { Badge, ButtonLink, Input, Select, cn } from "@/components/ui";

export const metadata = { title: "Exhibitors" };

const TONE = {
  PENDING: "gold",
  APPROVED: "green",
  REJECTED: "red",
  NEEDS_INFORMATION: "orange",
} as const;

const SOURCE_LABELS: Record<ExhibitorSource, string> = { PUBLIC: "Registered online", STAFF: "Added by staff", IMPORT: "Imported" };
const PAGE_SIZES = [25, 50, 100, 200] as const;
const SORTS = {
  newest: { label: "Newest first", orderBy: [{ createdAt: "desc" }, { name: "asc" }] },
  oldest: { label: "Oldest first", orderBy: [{ createdAt: "asc" }, { name: "asc" }] },
  name: { label: "Name A–Z", orderBy: [{ name: "asc" }] },
  updated: { label: "Recently edited", orderBy: [{ updatedAt: "desc" }] },
} satisfies Record<string, { label: string; orderBy: Prisma.ExhibitorOrderByWithRelationInput[] }>;
const CONTACT = { email: "Has email", phone: "Has phone", none: "No phone or email" } as const;

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");

export default async function AdminExhibitors({ searchParams }: PageProps<"/admin/exhibitors">) {
  await requireStaff();
  const sp = await searchParams;
  const status = Object.values(ExhibitorStatus).find((s) => s === sp.status);
  const source = Object.values(ExhibitorSource).find((s) => s === sp.source);
  const q = str(sp.q).slice(0, 100);
  const year = Number(str(sp.year)) || null;
  const sector = str(sp.sector);
  const contact = (Object.keys(CONTACT) as (keyof typeof CONTACT)[]).find((k) => k === sp.contact);
  const sort = (Object.keys(SORTS) as (keyof typeof SORTS)[]).find((k) => k === sp.sort) ?? "newest";
  const per = PAGE_SIZES.find((n) => n === Number(sp.per)) ?? 50;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);

  // Everything except the status tab, so the tab counts follow the other filters.
  const filters: Prisma.ExhibitorWhereInput = {
    ...(source && { source }),
    ...(year && { years: { some: { year } } }),
    ...(sector === "none" ? { categoryId: null } : sector ? { category: { slug: sector } } : {}),
    ...(contact === "email" && { email: { not: null }, NOT: { email: "" } }),
    ...(contact === "phone" && { NOT: { phone: "" } }),
    ...(contact === "none" && { phone: "", OR: [{ email: null }, { email: "" }] }),
    ...(q && {
      AND: [
        {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { contactName: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { phone: { contains: q } },
            { stand: { contains: q, mode: "insensitive" } },
          ],
        },
      ],
    }),
  };
  const where: Prisma.ExhibitorWhereInput = { ...filters, ...(status && { status }) };

  const [total, rows, grouped, editions, sectors] = await Promise.all([
    db.exhibitor.count({ where }),
    db.exhibitor.findMany({
      where,
      orderBy: SORTS[sort].orderBy,
      skip: (page - 1) * per,
      take: per,
      include: {
        category: true,
        years: { select: { year: true }, orderBy: { year: "asc" } },
        media: { where: { kind: "BOOTH" }, take: 1 },
        _count: { select: { media: true } },
      },
    }),
    db.exhibitor.groupBy({ by: ["status"], where: filters, _count: true }),
    db.edition.findMany({ orderBy: { year: "desc" }, select: { year: true, _count: { select: { exhibitedBy: true } } } }),
    db.exhibitorCategory.findMany({ orderBy: { sortOrder: "asc" }, select: { slug: true, name: true } }),
  ]);
  const count = (s?: ExhibitorStatus) => (s ? (grouped.find((g) => g.status === s)?._count ?? 0) : grouped.reduce((n, g) => n + g._count, 0));
  const pages = Math.max(1, Math.ceil(total / per));

  // Links keep every filter, changing only what is passed.
  const current: Record<string, string> = {
    ...(status && { status }),
    ...(q && { q }),
    ...(year && { year: String(year) }),
    ...(sector && { sector }),
    ...(source && { source }),
    ...(contact && { contact }),
    ...(sort !== "newest" && { sort }),
    ...(per !== 50 && { per: String(per) }),
  };
  const href = (change: Record<string, string | null>) => {
    const p = new URLSearchParams(current);
    for (const [k, v] of Object.entries(change)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    const s = p.toString();
    return `/admin/exhibitors${s ? `?${s}` : ""}`;
  };
  const filtered = !!(q || year || sector || source || contact);

  return (
    <AdminPage
      title="Exhibitors"
      actions={
        <ButtonLink href="/admin/capture/exhibitor" size="sm">
          <Camera className="size-4" /> Add exhibitor
        </ButtonLink>
      }
    >
      <Tabs
        current={status ?? "ALL"}
        tabs={[
          { value: "ALL", label: "All", href: href({ status: null, page: null }), count: count() },
          ...Object.values(ExhibitorStatus).map((s) => ({
            value: s,
            label: EXHIBITOR_STATUS_LABELS[s],
            href: href({ status: s, page: null }),
            count: count(s),
          })),
        ]}
      />

      <AutoSubmitForm className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,1.6fr)_repeat(5,minmax(0,1fr))]" role="search">
        {status && <input type="hidden" name="status" value={status} />}
        <Input name="q" defaultValue={q} placeholder="Search name, contact, email, phone or stand" type="search" aria-label="Search" />
        <Select name="year" defaultValue={year ? String(year) : ""} aria-label="Year exhibited">
          <option value="">All years</option>
          {editions.map((e) => (
            <option key={e.year} value={e.year}>
              {e.year} ({e._count.exhibitedBy})
            </option>
          ))}
        </Select>
        <Select name="sector" defaultValue={sector} aria-label="Sector">
          <option value="">All sectors</option>
          {sectors.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.name}
            </option>
          ))}
          <option value="none">No sector</option>
        </Select>
        <Select name="source" defaultValue={source ?? ""} aria-label="Source">
          <option value="">Any source</option>
          {Object.values(ExhibitorSource).map((s) => (
            <option key={s} value={s}>
              {SOURCE_LABELS[s]}
            </option>
          ))}
        </Select>
        <Select name="contact" defaultValue={contact ?? ""} aria-label="Contact details">
          <option value="">Any contact details</option>
          {Object.entries(CONTACT).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
        <Select name="sort" defaultValue={sort} aria-label="Sort">
          {Object.entries(SORTS).map(([k, s]) => (
            <option key={k} value={k}>
              {s.label}
            </option>
          ))}
        </Select>
        {per !== 50 && <input type="hidden" name="per" value={per} />}
      </AutoSubmitForm>

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <p>
          {total === 0 ? "No exhibitors" : `Showing ${(page - 1) * per + 1}–${Math.min(page * per, total)} of ${total}`}
          {filtered && (
            <>
              {" · "}
              <Link href={status ? `/admin/exhibitors?status=${status}` : "/admin/exhibitors"} className="font-semibold text-green-800 underline">
                Clear filters
              </Link>
            </>
          )}
        </p>
        <PageSize per={per} href={href} />
      </div>

      <Table>
        <thead>
          <tr>
            <th />
            <th>Organisation</th>
            <th>Years</th>
            <th>Stand</th>
            <th>Contact</th>
            <th>Status</th>
            <th>Source</th>
            <th>Received</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => {
            const thumb = fileUrl(x.media[0]?.key ?? x.logoKey);
            return (
              <tr key={x.id}>
                <td className="w-14">
                  {thumb && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumb} alt="" className="size-10 rounded object-cover" loading="lazy" />
                  )}
                </td>
                <td>
                  <RowLink href={`/admin/exhibitors/${x.id}`}>{x.name}</RowLink>
                  <div className="text-xs text-muted">
                    {x.category?.name ?? "No sector"} · {x._count.media} files
                  </div>
                </td>
                <td className="text-xs whitespace-nowrap">{x.years.map((y) => y.year).join(", ") || "-"}</td>
                <td className="whitespace-nowrap">{[x.hall && `H ${x.hall}`, x.stand && `S ${x.stand}`].filter(Boolean).join(" · ") || "-"}</td>
                <td>
                  {x.contactName || <span className="text-muted">-</span>}
                  <div className="text-xs text-muted">{x.phone}</div>
                </td>
                <td>
                  <Badge tone={TONE[x.status]}>{EXHIBITOR_STATUS_LABELS[x.status]}</Badge>
                </td>
                <td className="text-xs">{SOURCE_LABELS[x.source]}</td>
                <td className="text-xs whitespace-nowrap">
                  {formatDay(x.createdAt)} {formatTime(x.createdAt)}
                </td>
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={8} className="py-8 text-center text-muted">
                {filtered || status ? (
                  "No exhibitors match these filters."
                ) : (
                  <>
                    No exhibitors here yet.{" "}
                    <Link href="/admin/qr" className="underline">
                      Print the registration QR code
                    </Link>
                    .
                  </>
                )}
              </td>
            </tr>
          )}
        </tbody>
      </Table>

      {pages > 1 && <Pager page={page} pages={pages} href={href} />}
    </AdminPage>
  );
}

function PageSize({ per, href }: { per: number; href: (c: Record<string, string | null>) => string }) {
  return (
    <div className="flex items-center gap-1">
      <span>Rows</span>
      {PAGE_SIZES.map((n) => (
        <Link
          key={n}
          href={href({ per: n === 50 ? null : String(n), page: null })}
          aria-current={n === per ? "true" : undefined}
          className={cn("rounded-[var(--radius-control)] px-2 py-0.5 font-semibold", n === per ? "bg-green-900 text-white" : "text-green-800 hover:bg-cream-dark")}
        >
          {n}
        </Link>
      ))}
    </div>
  );
}

function Pager({ page, pages, href }: { page: number; pages: number; href: (c: Record<string, string | null>) => string }) {
  // First, last, and two either side of the current page.
  const shown = [...new Set([1, pages, ...[-2, -1, 0, 1, 2].map((d) => page + d)])].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
  const link = (p: number) => href({ page: p === 1 ? null : String(p) });
  const cls = "grid h-9 min-w-9 place-items-center rounded-[var(--radius-control)] px-2 text-sm font-semibold";
  return (
    <nav className="mt-4 flex flex-wrap items-center justify-center gap-1" aria-label="Pages">
      {page > 1 ? (
        <Link href={link(page - 1)} className={cn(cls, "text-green-800 hover:bg-cream-dark")} aria-label="Previous page">
          <ChevronLeft className="size-4" />
        </Link>
      ) : null}
      {shown.map((p, i) => (
        <span key={p} className="flex items-center gap-1">
          {i > 0 && p - shown[i - 1] > 1 && <span className="px-1 text-muted">…</span>}
          <Link href={link(p)} aria-current={p === page ? "page" : undefined} className={cn(cls, p === page ? "bg-green-900 text-white" : "text-green-800 hover:bg-cream-dark")}>
            {p}
          </Link>
        </span>
      ))}
      {page < pages ? (
        <Link href={link(page + 1)} className={cn(cls, "text-green-800 hover:bg-cream-dark")} aria-label="Next page">
          <ChevronRight className="size-4" />
        </Link>
      ) : null}
    </nav>
  );
}
