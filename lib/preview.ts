import "server-only";
import { getStaff } from "@/lib/permissions";

type SP = Record<string, string | string[] | undefined>;

/**
 * Staff preview: signed-in staff can open a draft or private item at its normal address with ?preview=1,
 * to check it before sharing. Everyone else gets the public rules.
 */
export async function isStaffPreview(sp: SP) {
  if (sp.preview !== "1") return false;
  const user = await getStaff();
  return !!user && user.role !== "QA_MODERATOR";
}

/** The status filter for a public detail page: public statuses, or anything for a staff preview. */
export const visibleStatuses = (preview: boolean) => (preview ? {} : { publishStatus: { in: ["PUBLISHED", "ARCHIVED"] as ("PUBLISHED" | "ARCHIVED")[] } });
