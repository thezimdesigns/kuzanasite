import { Eye } from "lucide-react";

const LABELS: Record<string, string> = { DRAFT: "a draft", PRIVATE: "private (link only)", ARCHIVED: "archived", PUBLISHED: "published" };

/** Shown on a staff preview of an item that the public can't see yet. */
export function PreviewBar({ status }: { status: string }) {
  if (status === "PUBLISHED") return null;
  return (
    <p className="flex items-center justify-center gap-2 bg-gold-light px-4 py-2 text-center text-sm font-semibold text-green-950">
      <Eye className="size-4 shrink-0" aria-hidden />
      Staff preview: this is {LABELS[status] ?? status.toLowerCase()}, so visitors can&apos;t see this page.
    </p>
  );
}
