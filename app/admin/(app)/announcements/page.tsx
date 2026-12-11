import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { editionYears, readList, yearRange } from "@/lib/admin-list";
import { FilterSelect, ListFilters, ListSummary, Pager, PUBLISH_OPTIONS } from "@/components/admin/list-tools";
import { PRIORITY_LABELS } from "@/lib/options";
import { can, requireStaff } from "@/lib/permissions";
import { formatDay, formatTime, toLocalInput } from "@/lib/time";
import { archiveAnnouncement, deleteAnnouncement } from "@/app/admin/actions/programme";
import { ActionButton } from "@/components/admin/admin-form";
import { AnnouncementForm } from "@/components/admin/announcement-form";
import { AdminPage, Panel, PublishBadge, ReadOnlyNotice } from "@/components/admin/ui";
import { Badge } from "@/components/ui";

export const metadata = { title: "Announcements" };

export default async function AdminAnnouncements({ searchParams }: PageProps<"/admin/announcements">) {
  const user = await requireStaff();
  const editable = can(user, "announcements");
  const list = readList("/admin/announcements", await searchParams, {
    filters: { status: Object.keys(PUBLISH_OPTIONS), priority: Object.keys(PRIORITY_LABELS) },
  });
  const { status, priority } = list.filter;
  const where: Prisma.AnnouncementWhereInput = {
    AND: [
      ...(list.year ? [{ OR: [{ edition: { year: list.year } }, { editionId: null, createdAt: yearRange(list.year) }] }] : []),
      ...(list.q
        ? [{ OR: [{ title: { contains: list.q, mode: "insensitive" as const } }, { body: { contains: list.q, mode: "insensitive" as const } }] }]
        : []),
      ...(status ? [{ publishStatus: status as "PUBLISHED" }] : []),
      ...(priority ? [{ priority: priority as keyof typeof PRIORITY_LABELS }] : []),
    ],
  };
  const [total, items, events, years] = await Promise.all([
    db.announcement.count({ where }),
    db.announcement.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: list.skip,
      take: list.per,
      include: { event: { select: { title: true } } },
    }),
    db.event.findMany({
      orderBy: { startsAt: "asc" },
      select: { id: true, title: true },
    }),
    editionYears(),
  ]);
  const now = new Date();
  return (
    <AdminPage title="Announcements" description="Programme changes, gate times, transport, safety. Shown on KUZANA Live and the homepage.">
      {!editable && <ReadOnlyNotice />}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        {editable && (
          <Panel title="New announcement">
            <AnnouncementForm
              events={events}
              values={{
                title: "",
                body: "",
                linkUrl: "",
                priority: "INFO",
                eventId: "",
                expiresAt: "",
                publishStatus: "PUBLISHED",
              }}
            />
            <p className="mt-3 text-xs text-muted">To also notify phones, send it from Messaging.</p>
          </Panel>
        )}
        <div>
          <ListFilters list={list} placeholder="Search announcements" years={years}>
            <FilterSelect name="priority" value={priority} any="Any priority" options={PRIORITY_LABELS} />
            <FilterSelect name="status" value={status} any="Any status" options={PUBLISH_OPTIONS} />
          </ListFilters>
          <ListSummary list={list} total={total} noun="announcements" />
          <div className="space-y-3">
            {items.map((a) => {
              const expired = a.expiresAt && a.expiresAt < now;
              return (
                <Panel key={a.id}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={a.priority === "URGENT" ? "red" : a.priority === "IMPORTANT" ? "gold" : "neutral"}>{PRIORITY_LABELS[a.priority]}</Badge>
                    <PublishBadge status={a.publishStatus} />
                    {expired && <Badge>expired</Badge>}
                    <span className="text-xs text-muted">
                      {formatDay(a.createdAt)} {formatTime(a.createdAt)}
                      {a.event && ` · ${a.event.title}`}
                    </span>
                  </div>
                  <p className="mt-2 font-heading font-bold">{a.title}</p>
                  {a.body && <p className="text-sm whitespace-pre-line">{a.body}</p>}
                  {editable && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-sm font-semibold text-green-800">Edit</summary>
                      <div className="mt-3">
                        <AnnouncementForm
                          events={events}
                          values={{
                            id: a.id,
                            title: a.title,
                            body: a.body ?? "",
                            linkUrl: a.linkUrl ?? "",
                            priority: a.priority,
                            eventId: a.eventId ?? "",
                            expiresAt: toLocalInput(a.expiresAt),
                            publishStatus: a.publishStatus,
                          }}
                        />
                        <div className="mt-3 flex gap-2">
                          {a.publishStatus === "PUBLISHED" && <ActionButton action={archiveAnnouncement.bind(null, a.id)}>Take down</ActionButton>}
                          <ActionButton action={deleteAnnouncement.bind(null, a.id)} variant="ghost" confirm="Delete this announcement?">
                            Delete
                          </ActionButton>
                        </div>
                      </div>
                    </details>
                  )}
                </Panel>
              );
            })}
            {items.length === 0 && <p className="text-muted">{list.filtered ? "No announcements match these filters." : "No announcements yet."}</p>}
          </div>
          <Pager list={list} total={total} />
        </div>
      </div>
    </AdminPage>
  );
}
