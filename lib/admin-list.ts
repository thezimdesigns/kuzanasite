import "server-only";
import { db } from "@/lib/db";

export const PAGE_SIZES = [25, 50, 100, 200] as const;
const DEFAULT_PER = 50;

type SearchParams = Record<string, string | string[] | undefined>;

export type ListState = {
  /** Search text, trimmed (empty when none). */
  q: string;
  /** Expo year chosen, or null for all years. */
  year: number | null;
  page: number;
  per: number;
  skip: number;
  sort: string;
  /** Any other filter by name, already checked against its allowed values. */
  filter: Record<string, string>;
  /** Builds a link that keeps every current choice except those changed (null removes). */
  href: (change: Record<string, string | number | null>) => string;
  /** Whether anything narrows the list (search, year or a filter). */
  filtered: boolean;
  /** Link that clears search, year and filters but keeps the tab named in keep. */
  clearHref: string;
  /** Rows-per-page choices offered, and the one used when ?per is absent. */
  sizes: readonly number[];
  defaultPer: number;
};

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");

/**
 * Reads list controls from the URL: ?q, ?year, ?page, ?per, ?sort and the
 * named filters. Unknown values are ignored, so a stale link never breaks a page.
 */
export function readList(
  base: string,
  sp: SearchParams,
  opts: {
    sorts?: readonly string[];
    defaultSort?: string;
    filters?: Record<string, readonly string[]>;
    /** Params kept by "Clear filters" (e.g. the status tab). */
    keep?: string[];
    /** Year used when none is in the URL; ?year=all then means every year. */
    defaultYear?: number | null;
    /** Rows-per-page choices (public lists use smaller pages than admin). */
    sizes?: readonly number[];
    defaultPer?: number;
  } = {},
): ListState {
  const q = str(sp.q).slice(0, 100);
  const rawYear = str(sp.year);
  const year = /^\d{4}$/.test(rawYear) ? Number(rawYear) : rawYear === "all" ? null : (opts.defaultYear ?? null);
  const sizes = opts.sizes ?? PAGE_SIZES;
  const defaultPer = opts.defaultPer ?? DEFAULT_PER;
  const per = sizes.find((n) => n === Number(sp.per)) ?? defaultPer;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const defaultSort = opts.defaultSort ?? opts.sorts?.[0] ?? "";
  const sort = opts.sorts?.find((s) => s === sp.sort) ?? defaultSort;
  const filter: Record<string, string> = {};
  for (const [name, allowed] of Object.entries(opts.filters ?? {})) {
    const v = str(sp[name]);
    if (v && allowed.includes(v)) filter[name] = v;
  }

  const current: Record<string, string> = {
    ...filter,
    ...(q && { q }),
    ...(year && year !== opts.defaultYear && { year: String(year) }),
    ...(!year && opts.defaultYear && { year: "all" }),
    ...(sort !== defaultSort && { sort }),
    ...(per !== defaultPer && { per: String(per) }),
    ...(page > 1 && { page: String(page) }),
  };
  const build = (params: Record<string, string>) => {
    const s = new URLSearchParams(params).toString();
    return s ? `${base}?${s}` : base;
  };
  const href = (change: Record<string, string | number | null>) => {
    const next = { ...current };
    // Any change other than the page itself starts again at page 1.
    if (!("page" in change)) delete next.page;
    for (const [k, v] of Object.entries(change)) {
      if (v === null || v === "") delete next[k];
      else next[k] = String(v);
    }
    return build(next);
  };
  const keep = Object.fromEntries((opts.keep ?? []).filter((k) => current[k]).map((k) => [k, current[k]]));
  const narrowing = Object.keys(filter).filter((k) => !(opts.keep ?? []).includes(k));
  return {
    q,
    year,
    page,
    per,
    skip: (page - 1) * per,
    sort,
    filter,
    href,
    sizes,
    defaultPer,
    filtered: !!(q || (year && year !== opts.defaultYear) || narrowing.length),
    clearHref: build(keep),
  };
}

/** Expo years for the year filter, newest first. */
export async function editionYears() {
  const rows = await db.edition.findMany({ orderBy: { year: "desc" }, select: { year: true } });
  return rows.map((r) => r.year);
}

/** Calendar-year range, for records tied to a date rather than an edition. */
export function yearRange(year: number) {
  return { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) };
}
