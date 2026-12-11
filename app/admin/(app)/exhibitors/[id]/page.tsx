import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, FileText } from "lucide-react";
import { db } from "@/lib/db";
import { fileUrl, formatBytes } from "@/lib/files";
import { EXHIBITOR_STATUS_LABELS } from "@/lib/options";
import { can, requireStaff } from "@/lib/permissions";
import { formatDay, formatTime } from "@/lib/time";
import { deleteExhibitor, deleteExhibitorMedia, revokeCompletionLinks, setExhibitorLogo, setExhibitorStatus } from "@/app/admin/actions/exhibitors";
import { ActionButton } from "@/components/admin/admin-form";
import { CompletionLink } from "@/components/admin/completion-link";
import { ExhibitorEditForm } from "@/components/admin/exhibitor-edit-form";
import { PastRecords } from "@/components/admin/past-records";
import { AdminPage, Panel, ReadOnlyNotice } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { StoryLightbox } from "@/components/public/lightbox";

export default async function AdminExhibitor({ params }: PageProps<"/admin/exhibitors/[id]">) {
  const user = await requireStaff();
  const editable = can(user, "exhibitors");
  const { id } = await params;
  const [x, sectors, editions] = await Promise.all([
    db.exhibitor.findUnique({
      where: { id },
      include: {
        category: true,
        media: { orderBy: { sortOrder: "asc" } },
        claimTokens: { orderBy: { createdAt: "desc" }, take: 5 },
        years: { select: { id: true } },
        changes: { orderBy: { createdAt: "desc" }, take: 40 },
      },
    }),
    db.exhibitorCategory.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true },
    }),
    db.edition.findMany({ orderBy: { year: "desc" }, select: { id: true, year: true } }),
  ]);
  if (!x) notFound();
  const photos = x.media.filter((m) => m.mimeType.startsWith("image/"));
  const sectorName = (id: string) => sectors.find((s) => s.id === id)?.name ?? id;
  const activeLinks = x.claimTokens.filter((t) => !t.revokedAt && t.expiresAt > new Date());

  return (
    <AdminPage
      title={x.name}
      back={{ href: "/admin/exhibitors", label: "Exhibitors" }}
      description={
        <>
          {x.source === "STAFF" ? "Captured by staff" : "Submitted by exhibitor"} on {formatDay(x.createdAt)} {formatTime(x.createdAt)} ·{" "}
          <Badge tone={x.status === "APPROVED" ? "green" : x.status === "REJECTED" ? "red" : "gold"}>{EXHIBITOR_STATUS_LABELS[x.status]}</Badge>
        </>
      }
      actions={
        x.status === "APPROVED" ? (
          <Link href={`/exhibitors/${x.slug}`} target="_blank" className="inline-flex items-center gap-1 text-sm font-semibold text-green-800 underline">
            Public profile <ExternalLink className="size-3.5" />
          </Link>
        ) : null
      }
    >
      {!editable && <ReadOnlyNotice />}
      {editable && (
        <Panel title="Review" className="mb-6">
          <div className="flex flex-wrap gap-2">
            {x.status !== "APPROVED" && (
              <ActionButton action={setExhibitorStatus.bind(null, x.id, "APPROVED")} variant="secondary">
                Approve &amp; publish
              </ActionButton>
            )}
            {x.status !== "NEEDS_INFORMATION" && (
              <ActionButton action={setExhibitorStatus.bind(null, x.id, "NEEDS_INFORMATION")}>Needs information</ActionButton>
            )}
            {x.status !== "PENDING" && <ActionButton action={setExhibitorStatus.bind(null, x.id, "PENDING")}>Back to pending</ActionButton>}
            {x.status !== "REJECTED" && (
              <ActionButton action={setExhibitorStatus.bind(null, x.id, "REJECTED")} confirm="Reject this exhibitor? It will not be shown publicly.">
                Reject
              </ActionButton>
            )}
          </div>
          <div className="mt-5 border-t border-line pt-4">
            <h3 className="mb-2 font-semibold">Request more information</h3>
            <p className="mb-3 text-sm text-muted">
              Creates a private link (valid 14 days) the exhibitor can use to complete their profile without an account. Send it by WhatsApp, SMS or email.
              Exhibitors with an email on their profile can also get a link themselves at{" "}
              <Link href="/exhibitors/access" className="font-semibold text-green-800 underline" target="_blank">
                /exhibitors/access
              </Link>
              .
            </p>
            <CompletionLink exhibitorId={x.id} phone={x.whatsapp ?? x.phone} name={x.contactName} />
            {activeLinks.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted">
                {activeLinks.length} active link(s), last{" "}
                {activeLinks[0].createdById ? "created by staff" : `emailed to the exhibitor at ${activeLinks[0].sentTo}`} on{" "}
                {formatDay(activeLinks[0].createdAt)}
                {activeLinks[0].usedAt && ` · used ${formatDay(activeLinks[0].usedAt)}`}
                <ActionButton action={revokeCompletionLinks.bind(null, x.id)} variant="ghost" confirm="Revoke all completion links for this exhibitor?">
                  Revoke links
                </ActionButton>
              </div>
            )}
          </div>
        </Panel>
      )}

      <Panel title={`Photos & files (${x.media.length})`} className="mb-6">
        {x.media.length === 0 ? (
          <p className="text-sm text-muted">No files.</p>
        ) : (
          <StoryLightbox items={photos.map((m) => ({ src: fileUrl(m.key)!, alt: m.caption ?? "", caption: m.caption ?? m.kind.toLowerCase() }))}>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {x.media.map((m) => (
                <li key={m.id} className="overflow-hidden rounded-lg border border-line">
                  {m.mimeType.startsWith("image/") ? (
                    <button type="button" data-lightbox={photos.indexOf(m)} className="block w-full cursor-zoom-in" aria-label="View full size">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={fileUrl(m.key)!} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" />
                    </button>
                  ) : (
                    <a href={fileUrl(m.key, m.fileName)!} className="block">
                      <span className="flex aspect-[4/3] flex-col items-center justify-center gap-1 bg-cream-dark p-2 text-center text-xs">
                        <FileText className="size-6" /> {m.fileName ?? "Document"}
                      </span>
                    </a>
                  )}
                  <div className="space-y-1 p-2 text-xs">
                    <div className="flex items-center justify-between">
                      <Badge>{m.kind.toLowerCase().replace("_", " ")}</Badge>
                      <span className="text-muted">{formatBytes(m.size)}</span>
                    </div>
                    {editable && (
                      <div className="flex flex-wrap gap-1">
                        {m.mimeType.startsWith("image/") && x.logoKey !== m.key && (
                          <ActionButton action={setExhibitorLogo.bind(null, x.id, m.key)} variant="ghost">
                            Use as logo
                          </ActionButton>
                        )}
                        {x.logoKey === m.key && <Badge tone="green">Logo</Badge>}
                        <ActionButton action={deleteExhibitorMedia.bind(null, m.id)} variant="ghost" confirm="Delete this file permanently?">
                          Delete
                        </ActionButton>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </StoryLightbox>
        )}
      </Panel>

      <ExhibitorEditForm
        sectors={sectors}
        editions={editions}
        readOnly={!editable}
        x={{
          id: x.id,
          name: x.name,
          contactName: x.contactName,
          phone: x.phone,
          email: x.email ?? "",
          categoryId: x.categoryId ?? "",
          hall: x.hall ?? "",
          stand: x.stand ?? "",
          description: x.description ?? "",
          showcasing: x.showcasing ?? "",
          products: x.products ?? "",
          website: x.website ?? "",
          facebook: x.facebook ?? "",
          instagram: x.instagram ?? "",
          linkedin: x.linkedin ?? "",
          tiktok: x.tiktok ?? "",
          whatsapp: x.whatsapp ?? "",
          address: x.address ?? "",
          seeking: x.seeking ?? "",
          offering: x.offering ?? "",
          reviewNotes: x.reviewNotes ?? "",
          opportunities: x.opportunities,
          consent: x.consent,
          yearIds: x.years.map((y) => y.id),
          showContact: x.showContact,
        }}
      />

      <Panel title="Change history" className="mt-6">
        {x.changes.length === 0 ? (
          <p className="text-sm text-muted">No changes recorded yet. Edits by staff and by the exhibitor through their link are listed here.</p>
        ) : (
          <ol className="space-y-4">
            {x.changes.map((c) => (
              <li key={c.id} className="rounded-[var(--radius-control)] border border-line p-3">
                <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                  <Badge tone={c.by === "EXHIBITOR" ? "orange" : "green"}>{c.by === "EXHIBITOR" ? "Exhibitor" : "Staff"}</Badge>
                  <span className="font-semibold">{c.actorLabel ?? "Unknown"}</span>
                  <span className="text-muted">
                    {formatDay(c.createdAt)} {formatTime(c.createdAt)}
                    {c.ip && ` · IP ${c.ip}`}
                  </span>
                </div>
                <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[10rem_1fr]">
                  {(c.changes as { field: string; label: string; from: string; to: string }[]).map((f) => (
                    <div key={f.field} className="contents">
                      <dt className="font-semibold text-muted">{f.label}</dt>
                      <dd className="min-w-0 break-words">
                        {f.from && <span className="text-muted line-through decoration-1">{shown(f.field, f.from, sectorName)}</span>}
                        {f.from && f.to && <span className="mx-1.5 text-muted">→</span>}
                        <span>{f.to ? shown(f.field, f.to, sectorName) : <em className="text-muted">removed</em>}</span>
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <PastRecords kind="exhibitor" id={x.id} />

      {editable && (
        <div className="mt-8 border-t border-line pt-6">
          <ActionButton action={deleteExhibitor.bind(null, x.id)} variant="danger" confirm={`Permanently delete ${x.name} and all its files?`}>
            Delete exhibitor
          </ActionButton>
        </div>
      )}
    </AdminPage>
  );
}

/** Readable value for the change log: sector names, status labels, short text. */
function shown(field: string, value: string, sectorName: (id: string) => string) {
  if (field === "categoryId") return sectorName(value);
  if (field === "status") return EXHIBITOR_STATUS_LABELS[value as keyof typeof EXHIBITOR_STATUS_LABELS] ?? value;
  if (field === "logoKey") return "new logo";
  return value.length > 240 ? `${value.slice(0, 240)}…` : value;
}
