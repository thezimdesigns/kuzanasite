import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ListState } from "@/lib/admin-list";
import { AutoSubmitForm } from "@/components/admin/auto-submit";
import { Input, Select, cn } from "@/components/ui";

/**
 * Search box, expo year and any extra selects (children) for an admin list.
 * Selects apply as soon as they change; search applies on Enter.
 */
export function ListFilters({
  list,
  placeholder = "Search",
  years,
  yearLabel = "All years",
  allYearsValue = "",
  hidden = {},
  sorts,
  children,
}: {
  list: ListState;
  placeholder?: string;
  /** Expo years to offer; leave out for lists that aren't split by year. */
  years?: { year: number; count?: number }[] | number[];
  yearLabel?: string;
  /** Value sent for "All years", for lists that default to the current year. */
  allYearsValue?: string;
  /** Params carried along unchanged, e.g. the status tab. */
  hidden?: Record<string, string | undefined>;
  sorts?: Record<string, string>;
  children?: ReactNode;
}) {
  const yearOptions = (years ?? []).map((y) => (typeof y === "number" ? { year: y, count: undefined } : y));
  return (
    <AutoSubmitForm
      className="mb-3 flex flex-wrap gap-2 [&>*]:min-w-[10rem] [&>*]:flex-1 [&>input[type=search]]:min-w-[14rem] [&>input[type=search]]:flex-[2]"
      role="search"
    >
      {Object.entries(hidden).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      {list.per !== list.defaultPer && <input type="hidden" name="per" value={list.per} />}
      <Input name="q" defaultValue={list.q} placeholder={placeholder} type="search" aria-label="Search" />
      {years && (
        <Select name="year" defaultValue={list.year ? String(list.year) : allYearsValue} aria-label="Expo year">
          <option value={allYearsValue}>{yearLabel}</option>
          {yearOptions.map((y) => (
            <option key={y.year} value={y.year}>
              {y.year}
              {y.count !== undefined && ` (${y.count})`}
            </option>
          ))}
        </Select>
      )}
      {children}
      {sorts && (
        <Select name="sort" defaultValue={list.sort} aria-label="Sort">
          {Object.entries(sorts).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>
      )}
    </AutoSubmitForm>
  );
}

/** "Showing 1–50 of 312", a clear link and the rows-per-page choice. */
export function ListSummary({ list, total, noun = "items" }: { list: ListState; total: number; noun?: string }) {
  return (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
      <p>
        {total === 0 ? (
          `No ${noun}`
        ) : list.skip >= total ? (
          <>
            There are only {total} {noun}.{" "}
            <Link href={list.href({ page: null })} className="font-semibold text-green-800 underline underline-offset-2">
              Back to the first page
            </Link>
          </>
        ) : (
          `Showing ${list.skip + 1}–${Math.min(list.skip + list.per, total)} of ${total}`
        )}
        {list.filtered && (
          <>
            <span className="mx-1.5" aria-hidden>
              ·
            </span>
            <Link href={list.clearHref} className="font-semibold text-green-800 underline underline-offset-2">
              Clear filters
            </Link>
          </>
        )}
      </p>
      {total > list.sizes[0] && (
        <div className="flex items-center gap-1">
          <span>Rows</span>
          {list.sizes.map((n) => (
            <Link
              key={n}
              href={list.href({ per: n === list.defaultPer ? null : n })}
              aria-current={n === list.per ? "true" : undefined}
              className={cn(
                "rounded-[var(--radius-control)] px-2 py-0.5 font-semibold tabular-nums",
                n === list.per ? "bg-green-900 text-white" : "text-green-800 hover:bg-cream-dark",
              )}
            >
              {n}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/** Page numbers: first, last and two either side of the current page. */
export function Pager({ list, total }: { list: ListState; total: number }) {
  const pages = Math.max(1, Math.ceil(total / list.per));
  if (pages <= 1) return null;
  const page = Math.min(list.page, pages);
  const shown = [...new Set([1, pages, page - 2, page - 1, page, page + 1, page + 2])].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
  const link = (p: number) => list.href({ page: p === 1 ? null : p });
  const cls = "grid h-9 min-w-9 place-items-center rounded-[var(--radius-control)] px-2 text-sm font-semibold tabular-nums";
  return (
    <nav className="mt-4 flex flex-wrap items-center justify-center gap-1" aria-label="Pages">
      {page > 1 && (
        <Link href={link(page - 1)} className={cn(cls, "text-green-800 hover:bg-cream-dark")} aria-label="Previous page">
          <ChevronLeft className="size-4" />
        </Link>
      )}
      {shown.map((p, i) => (
        <span key={p} className="flex items-center gap-1">
          {i > 0 && p - shown[i - 1] > 1 && <span className="px-1 text-muted">…</span>}
          <Link
            href={link(p)}
            aria-current={p === page ? "page" : undefined}
            className={cn(cls, p === page ? "bg-green-900 text-white" : "text-green-800 hover:bg-cream-dark")}
          >
            {p}
          </Link>
        </span>
      ))}
      {page < pages && (
        <Link href={link(page + 1)} className={cn(cls, "text-green-800 hover:bg-cream-dark")} aria-label="Next page">
          <ChevronRight className="size-4" />
        </Link>
      )}
    </nav>
  );
}

/** A filter dropdown: "any" plus the given options. */
export function FilterSelect({ name, value, any, options }: { name: string; value?: string; any: string; options: Record<string, string> }) {
  return (
    <Select name={name} defaultValue={value ?? ""} aria-label={any}>
      <option value="">{any}</option>
      {Object.entries(options).map(([k, label]) => (
        <option key={k} value={k}>
          {label}
        </option>
      ))}
    </Select>
  );
}

export const PUBLISH_OPTIONS = { PUBLISHED: "Published", DRAFT: "Draft", PRIVATE: "Private", ARCHIVED: "Archived" };
