import { db } from "@/lib/db";
import { can, requireStaff } from "@/lib/permissions";
import { formatDate } from "@/lib/time";
import { saveEditionRecord, setCurrentEdition } from "@/app/admin/actions/site";
import { ActionButton } from "@/components/admin/admin-form";
import { EditionForm } from "@/components/admin/edition-form";
import { AdminPage, Panel, Table } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { PhasePreview, PortalForm } from "@/components/admin/site-phase";
import { cookies } from "next/headers";
import { editionDates, getPortal, getSiteState, PHASE_PREVIEW_COOKIE } from "@/lib/edition";

export const metadata = { title: "Editions" };

export default async function AdminEditions() {
  const user = await requireStaff();
  const editable = can(user, "site");
  const [site, portal, preview] = await Promise.all([getSiteState(), getPortal(), cookies().then((c) => c.get(PHASE_PREVIEW_COOKIE)?.value)]);
  const editions = await db.edition.findMany({
    orderBy: { year: "desc" },
    include: {
      _count: { select: { events: true, exhibitedBy: true, albums: true, records: true } },
    },
  });
  return (
    <AdminPage
      title="Editions"
      description="Each KUZANA year is an edition. New events, exhibitors and media go into the current edition; earlier ones stay in the archive. Exhibitors, partners, speakers and venues are reused across years: after an expo, a record of how each one looked is kept (automatically before its first later edit, or all at once with Save the record), so the archive for that year never changes."
    >
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Panel title="What the public site shows now">
          <p className="text-sm">
            {site.phase === "live" ? (
              <>
                <strong>Event week.</strong> Live programme, today and the live board lead the homepage.
              </>
            ) : (
              <>
                <strong>Between editions.</strong> Stories, series and taking part
                {site.next ? ` in ${site.next.year} (${editionDates(site.next)})` : ""} lead the homepage
                {site.past ? `, with ${site.past.year} as the record` : ""}.
              </>
            )}
          </p>
          <p className="mt-2 text-sm text-muted">
            This switches by itself on the current edition&apos;s dates. To check how the other mode looks, preview it here (only you see the preview, for 8
            hours).
          </p>
          <div className="mt-3">
            <PhasePreview preview={preview === "live" || preview === "between" ? preview : null} />
          </div>
        </Panel>
        <Panel title="Exhibitor & sponsor portal">
          <PortalForm url={portal.url} open={portal.open} readOnly={!editable} />
        </Panel>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        {editable && (
          <Panel title="New edition">
            <EditionForm />
          </Panel>
        )}
        <Table className="h-fit">
          <thead>
            <tr>
              <th>Edition</th>
              <th>Dates</th>
              <th>Content</th>
              <th>Archive record</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {editions.map((e) => (
              <tr key={e.id}>
                <td className="font-semibold">
                  {e.name} {e.isCurrent && <Badge tone="green">current</Badge>}
                </td>
                <td className="text-xs whitespace-nowrap">
                  {formatDate(e.startDate)} – {formatDate(e.endDate)}
                </td>
                <td className="text-xs">
                  {e._count.events} events · {e._count.exhibitedBy} exhibitors · {e._count.albums} albums
                </td>
                <td className="text-xs">
                  {e._count.records > 0 ? `${e._count.records} saved` : e.endDate < new Date() ? "Not saved yet" : "After the expo"}
                  {editable && e.endDate < new Date() && (
                    <div className="mt-1">
                      <ActionButton action={saveEditionRecord.bind(null, e.id)} variant="ghost">
                        {e._count.records > 0 ? "Save the rest" : "Save the record"}
                      </ActionButton>
                    </div>
                  )}
                </td>
                <td>
                  {editable && !e.isCurrent && (
                    <ActionButton action={setCurrentEdition.bind(null, e.id)} confirm={`Switch the live site to ${e.name}?`}>
                      Make current
                    </ActionButton>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
    </AdminPage>
  );
}
