import Image from "next/image";
import { fileUrl } from "@/lib/files";
import { TIME_ZONE } from "@/lib/time";
import { cn } from "@/components/ui";

const monthYear = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, month: "long", year: "numeric" }).format(d);

/**
 * A report's cover at 4:5. Without an uploaded cover it draws the branded
 * tile used for event posters: category above, the month it covers below.
 */
export function ReportCover({
  report,
  sizes,
  className,
  priority = false,
}: {
  report: { title: string; coverKey: string | null; heldOn: Date | null; publishedAt: Date; category: { name: string } | null };
  sizes: string;
  className?: string;
  priority?: boolean;
}) {
  const cover = fileUrl(report.coverKey);
  return (
    <div className={cn("relative aspect-[4/5] overflow-hidden rounded-[var(--radius-card)] bg-green-900", className)}>
      {cover ? (
        <Image src={cover} alt={`Cover of ${report.title}`} fill sizes={sizes} priority={priority} className="object-cover" />
      ) : (
        <div className="absolute inset-0 flex flex-col justify-between p-[9%] text-white">
          <span className="pointer-events-none absolute inset-0 bg-[url(/brand/soft-ivory-pattern.png)] bg-[length:220px] opacity-[0.08]" aria-hidden />
          <span className="relative font-heading text-[0.8em] leading-tight font-semibold text-gold-light">{report.category?.name ?? "Report"}</span>
          <span className="relative font-heading text-[0.95em] leading-tight font-bold text-white/90">{monthYear(report.heldOn ?? report.publishedAt)}</span>
        </div>
      )}
    </div>
  );
}
