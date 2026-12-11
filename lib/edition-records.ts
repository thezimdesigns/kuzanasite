import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";

export type RecordKind = "exhibitor" | "partner" | "person" | "venue";

export const RECORD_KIND_LABELS: Record<RecordKind, string> = {
  exhibitor: "Exhibitors",
  partner: "Partners",
  person: "Speakers",
  venue: "Venues",
};

/** What is kept for each kind: the fields the archive shows. */
export type ExhibitorRecord = {
  name: string;
  slug: string;
  category: string | null;
  hall: string | null;
  stand: string | null;
  description: string | null;
  showcasing: string | null;
  logoKey: string | null;
  website: string | null;
  contactName: string;
};
export type PartnerRecord = {
  name: string;
  tier: string;
  reach: string;
  country: string | null;
  caption: string | null;
  description: string | null;
  url: string | null;
  logoKey: string | null;
  logoUrl: string | null;
};
export type PersonRecord = {
  name: string;
  slug: string;
  jobTitle: string | null;
  organisation: string | null;
  country: string | null;
  bio: string | null;
  photoKey: string | null;
};
export type VenueRecord = { name: string; slug: string; description: string | null; address: string | null; imageKey: string | null };

/** Readable label for each stored field, for the admin "Past records" panel. */
export const RECORD_FIELD_LABELS: Record<string, string> = {
  category: "Sector",
  hall: "Hall",
  stand: "Stand",
  description: "About",
  showcasing: "Showcasing",
  website: "Website",
  contactName: "Contact person",
  tier: "Type",
  reach: "From",
  country: "Country",
  caption: "Caption",
  url: "Website",
  jobTitle: "Title",
  organisation: "Organisation",
  bio: "Bio",
  address: "Address",
};

async function current(kind: RecordKind, id: string): Promise<{ name: string; data: object } | null> {
  if (kind === "exhibitor") {
    const x = await db.exhibitor.findUnique({ where: { id }, include: { category: { select: { name: true } } } });
    if (!x) return null;
    const data: ExhibitorRecord = {
      name: x.name,
      slug: x.slug,
      category: x.category?.name ?? null,
      hall: x.hall,
      stand: x.stand,
      description: x.description,
      showcasing: x.showcasing,
      logoKey: x.logoKey,
      website: x.website,
      contactName: x.contactName,
    };
    return { name: x.name, data };
  }
  if (kind === "partner") {
    const p = await db.partner.findUnique({ where: { id } });
    if (!p) return null;
    const data: PartnerRecord = {
      name: p.name,
      tier: p.tier,
      reach: p.reach,
      country: p.country,
      caption: p.caption,
      description: p.description,
      url: p.url,
      logoKey: p.logoKey,
      logoUrl: p.logoUrl,
    };
    return { name: p.name, data };
  }
  if (kind === "person") {
    const p = await db.person.findUnique({ where: { id } });
    if (!p) return null;
    const data: PersonRecord = {
      name: p.name,
      slug: p.slug,
      jobTitle: p.jobTitle,
      organisation: p.organisation,
      country: p.country,
      bio: p.bio,
      photoKey: p.photoKey,
    };
    return { name: p.name, data };
  }
  const v = await db.venue.findUnique({ where: { id } });
  if (!v) return null;
  const data: VenueRecord = { name: v.name, slug: v.slug, description: v.description, address: v.address, imageKey: v.imageKey };
  return { name: v.name, data };
}

/** Editions a record belongs to. Partners with no years ticked belong to every edition. */
async function editionIdsOf(kind: RecordKind, id: string): Promise<string[]> {
  if (kind === "exhibitor") {
    const x = await db.exhibitor.findUnique({ where: { id }, select: { editionId: true, years: { select: { id: true } } } });
    return x ? [...new Set([x.editionId, ...x.years.map((y) => y.id)])] : [];
  }
  if (kind === "partner") {
    const p = await db.partner.findUnique({ where: { id }, select: { editions: { select: { id: true } } } });
    if (!p) return [];
    return p.editions.length ? p.editions.map((e) => e.id) : (await db.edition.findMany({ select: { id: true } })).map((e) => e.id);
  }
  const events = await db.event.findMany({
    where:
      kind === "venue"
        ? { venueId: id }
        : { OR: [{ participants: { some: { personId: id } } }, { sessions: { some: { participants: { some: { personId: id } } } } }] },
    select: { editionId: true },
    distinct: ["editionId"],
  });
  return events.map((e) => e.editionId);
}

/**
 * Call before saving changes to a reusable record. For every past edition it
 * took part in that has no saved record yet, keeps a copy of how it looks now,
 * before the edit, so the archive keeps showing that year as it was.
 */
export async function preserveHistory(kind: RecordKind, id: string) {
  try {
    const ids = await editionIdsOf(kind, id);
    if (!ids.length) return;
    const past = await db.edition.findMany({
      where: { id: { in: ids }, endDate: { lt: new Date() }, records: { none: { kind, entityId: id } } },
      select: { id: true },
    });
    if (!past.length) return;
    const now = await current(kind, id);
    if (!now) return;
    await db.editionRecord.createMany({
      data: past.map((e) => ({ editionId: e.id, kind, entityId: id, name: now.name, data: now.data as Prisma.InputJsonValue, takenBy: "auto" })),
      skipDuplicates: true,
    });
  } catch (error) {
    // Never block a save because the archive copy failed.
    console.error("preserveHistory failed", kind, id, error);
  }
}

/** Keeps a record of everything in an edition that doesn't have one yet. Returns how many were added. */
export async function recordEdition(editionId: string, takenBy: string) {
  const edition = await db.edition.findUniqueOrThrow({ where: { id: editionId } });
  const [exhibitors, partners, people, venues, existing] = await Promise.all([
    db.exhibitor.findMany({ where: { OR: [{ editionId }, { years: { some: { id: editionId } } }] }, select: { id: true } }),
    db.partner.findMany({ where: { OR: [{ editions: { some: { id: editionId } } }, { editions: { none: {} } }] }, select: { id: true } }),
    db.person.findMany({
      where: {
        OR: [{ eventRoles: { some: { event: { editionId } } } }, { sessionRoles: { some: { session: { event: { editionId } } } } }],
      },
      select: { id: true },
    }),
    db.venue.findMany({ where: { events: { some: { editionId } } }, select: { id: true } }),
    db.editionRecord.findMany({ where: { editionId }, select: { kind: true, entityId: true } }),
  ]);
  const have = new Set(existing.map((r) => `${r.kind}:${r.entityId}`));
  const todo: [RecordKind, string][] = [
    ...exhibitors.map((x) => ["exhibitor", x.id] as [RecordKind, string]),
    ...partners.map((x) => ["partner", x.id] as [RecordKind, string]),
    ...people.map((x) => ["person", x.id] as [RecordKind, string]),
    ...venues.map((x) => ["venue", x.id] as [RecordKind, string]),
  ].filter(([k, id]) => !have.has(`${k}:${id}`));
  let added = 0;
  for (const [kind, id] of todo) {
    const now = await current(kind, id);
    if (!now) continue;
    await db.editionRecord.create({
      data: { editionId: edition.id, kind, entityId: id, name: now.name, data: now.data as Prisma.InputJsonValue, takenBy },
    });
    added++;
  }
  return added;
}

/** Saved records of one kind for an edition, by the live record's id. */
export async function recordsOf<T>(editionId: string, kind: RecordKind) {
  const rows = await db.editionRecord.findMany({ where: { editionId, kind } });
  return new Map(rows.map((r) => [r.entityId, r.data as T]));
}

/** Which of these storage keys a saved record still shows (logos, photos), so they are not deleted. */
export async function keptKeys(keys: string[]) {
  const wanted = keys.filter(Boolean);
  if (!wanted.length) return new Set<string>();
  const rows = await db.$queryRaw<{ key: string }[]>`
    SELECT DISTINCT v AS key FROM "EditionRecord", LATERAL (VALUES (data->>'logoKey'), (data->>'photoKey'), (data->>'imageKey')) AS t(v)
    WHERE v = ANY(${wanted})`;
  return new Set(rows.map((r) => r.key));
}
