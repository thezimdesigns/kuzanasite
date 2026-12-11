import { db } from "@/lib/db";
import { fileUrl } from "@/lib/files";
import { RECORD_FIELD_LABELS, type RecordKind } from "@/lib/edition-records";
import { formatDay } from "@/lib/time";
import { Panel } from "@/components/admin/ui";

/** How this record looked at each past edition, as kept for the archive. */
export async function PastRecords({ kind, id }: { kind: RecordKind; id: string }) {
  const records = await db.editionRecord.findMany({
    where: { kind, entityId: id },
    include: { edition: { select: { year: true } } },
    orderBy: { edition: { year: "desc" } },
  });
  return (
    <Panel title="Past records" className="mt-6">
      {records.length === 0 ? (
        <p className="text-sm text-muted">
          No year has been recorded yet. After an expo ends, a copy of this profile is kept for that year before it is next changed, so the archive keeps
          showing it as it was.
        </p>
      ) : (
        <div className="space-y-2">
          {records.map((r) => {
            const data = r.data as Record<string, string | null>;
            const image = fileUrl(data.logoKey ?? data.photoKey ?? data.imageKey ?? null) ?? data.logoUrl;
            return (
              <details key={r.id} className="rounded-[var(--radius-control)] border border-line p-3">
                <summary className="cursor-pointer text-sm">
                  <span className="font-semibold">{r.edition.year}</span>
                  <span className="text-muted">
                    : {r.name}, kept {formatDay(r.takenAt)}
                    {r.takenBy === "auto" ? " before the next edit" : r.takenBy ? ` by ${r.takenBy}` : ""}
                  </span>
                </summary>
                <div className="mt-3 flex gap-4">
                  {image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={image} alt="" className="size-16 shrink-0 rounded object-contain" loading="lazy" />
                  )}
                  <dl className="grid flex-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-[8rem_1fr]">
                    {Object.entries(data)
                      .filter(([k, v]) => v && RECORD_FIELD_LABELS[k])
                      .map(([k, v]) => (
                        <div key={k} className="contents">
                          <dt className="font-semibold text-muted">{RECORD_FIELD_LABELS[k]}</dt>
                          <dd className="min-w-0 break-words whitespace-pre-line">{v}</dd>
                        </div>
                      ))}
                  </dl>
                </div>
              </details>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
