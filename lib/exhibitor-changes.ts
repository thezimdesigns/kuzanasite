import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { clientIp } from "@/lib/request";

/** Profile fields worth recording, with the label staff see in the change log. */
export const TRACKED_FIELDS = {
  name: "Organisation name",
  contactName: "Contact person",
  phone: "Phone",
  email: "Email",
  categoryId: "Sector",
  hall: "Hall",
  stand: "Stand",
  description: "About",
  showcasing: "Showcasing",
  products: "Products",
  website: "Website",
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  whatsapp: "WhatsApp",
  address: "Address",
  seeking: "Looking for",
  offering: "Offering",
  opportunities: "Opportunities",
  showContact: "Show contact details",
  consent: "Consent to publish",
  status: "Status",
  logoKey: "Logo",
} as const;

export type FieldChange = { field: string; label: string; from: string; to: string };

const show = (v: unknown): string => {
  if (v === null || v === undefined) return "";
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v).trim();
};

/** Field-by-field differences between the stored record and what is being saved. */
export function diffExhibitor(before: Record<string, unknown>, after: Record<string, unknown>): FieldChange[] {
  const out: FieldChange[] = [];
  for (const [field, label] of Object.entries(TRACKED_FIELDS)) {
    if (!(field in after) || after[field] === undefined) continue;
    const from = show(before[field]);
    const to = show(after[field]);
    if (from !== to) out.push({ field, label, from, to });
  }
  return out;
}

/** Records a change set. Does nothing when nothing changed. */
export async function logExhibitorChange(opts: {
  exhibitorId: string;
  by: "EXHIBITOR" | "STAFF";
  actorId?: string | null;
  actorLabel?: string | null;
  changes: FieldChange[];
  tx?: Prisma.TransactionClient;
}) {
  if (!opts.changes.length) return;
  await (opts.tx ?? db).exhibitorChange.create({
    data: {
      exhibitorId: opts.exhibitorId,
      by: opts.by,
      actorId: opts.actorId ?? null,
      actorLabel: opts.actorLabel ?? null,
      ip: opts.by === "EXHIBITOR" ? await clientIp() : null,
      changes: opts.changes,
    },
  });
}
