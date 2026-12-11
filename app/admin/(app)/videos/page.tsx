import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { editionYears, readList } from "@/lib/admin-list";
import { FilterSelect, ListFilters, ListSummary, Pager, PUBLISH_OPTIONS } from "@/components/admin/list-tools";
import { VIDEO_CATEGORY_LABELS } from "@/lib/options";
import { can, requireStaff } from "@/lib/permissions";
import { formatDate, toDateInput } from "@/lib/time";
import { youtubeThumb } from "@/lib/youtube";
import { deleteVideo } from "@/app/admin/actions/media";
import { ActionButton } from "@/components/admin/admin-form";
import { AdminPage, Panel, PublishBadge, ReadOnlyNotice } from "@/components/admin/ui";
import { VideoForm } from "@/components/admin/video-form";
import { Badge } from "@/components/ui";

export const metadata = { title: "Videos" };

export default async function AdminVideos({ searchParams }: PageProps<"/admin/videos">) {
  const user = await requireStaff();
  const editable = can(user, "media");
  const list = readList("/admin/videos", await searchParams, {
    filters: { status: Object.keys(PUBLISH_OPTIONS), category: Object.keys(VIDEO_CATEGORY_LABELS), featured: ["yes"] },
  });
  const { status, category, featured } = list.filter;
  const where: Prisma.VideoWhereInput = {
    ...(list.year && { edition: { year: list.year } }),
    ...(list.q && { title: { contains: list.q, mode: "insensitive" } }),
    ...(status && { publishStatus: status as "PUBLISHED" }),
    ...(category && { category: category as keyof typeof VIDEO_CATEGORY_LABELS }),
    ...(featured && { featured: true }),
  };
  const [total, videos, events, sessions, years] = await Promise.all([
    db.video.count({ where }),
    db.video.findMany({ where, orderBy: [{ date: "desc" }, { createdAt: "desc" }], skip: list.skip, take: list.per }),
    db.event.findMany({
      orderBy: { startsAt: "asc" },
      select: { id: true, title: true },
    }),
    db.session.findMany({
      orderBy: { startsAt: "asc" },
      select: { id: true, title: true, event: { select: { title: true } } },
    }),
    editionYears(),
  ]);
  const sessionOptions = sessions.map((s) => ({
    id: s.id,
    title: s.title,
    event: s.event.title,
  }));
  return (
    <AdminPage title="Videos" description="Videos are hosted on YouTube; paste the link to publish.">
      {!editable && <ReadOnlyNotice />}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        {editable && (
          <Panel title="Add video">
            <VideoForm
              events={events}
              sessions={sessionOptions}
              values={{
                title: "",
                url: "",
                description: "",
                date: "",
                eventId: "",
                sessionId: "",
                category: "HIGHLIGHTS",
                featured: false,
                publishStatus: "PUBLISHED",
              }}
            />
          </Panel>
        )}
        <div>
          <ListFilters list={list} placeholder="Search videos" years={years}>
            <FilterSelect name="category" value={category} any="Any category" options={VIDEO_CATEGORY_LABELS} />
            <FilterSelect name="status" value={status} any="Any status" options={PUBLISH_OPTIONS} />
            <FilterSelect name="featured" value={featured} any="Featured or not" options={{ yes: "Featured only" }} />
          </ListFilters>
          <ListSummary list={list} total={total} noun="videos" />
          <ul className="space-y-3">
            {videos.map((v) => (
              <li key={v.id}>
                <Panel>
                  <div className="flex gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={youtubeThumb(v.youtubeId)} alt="" className="h-16 w-28 shrink-0 rounded object-cover" loading="lazy" />
                    <div className="min-w-0">
                      <p className="font-semibold">{v.title}</p>
                      <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                        <Badge>{VIDEO_CATEGORY_LABELS[v.category]}</Badge>
                        <PublishBadge status={v.publishStatus} />
                        {v.featured && <Badge tone="orange">featured</Badge>}
                        {v.date && <span className="text-muted">{formatDate(v.date)}</span>}
                      </div>
                    </div>
                  </div>
                  {editable && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-sm font-semibold text-green-800">Edit</summary>
                      <div className="mt-3">
                        <VideoForm
                          events={events}
                          sessions={sessionOptions}
                          values={{
                            id: v.id,
                            title: v.title,
                            url: `https://youtu.be/${v.youtubeId}`,
                            description: v.description ?? "",
                            date: toDateInput(v.date),
                            eventId: v.eventId ?? "",
                            sessionId: v.sessionId ?? "",
                            category: v.category,
                            featured: v.featured,
                            publishStatus: v.publishStatus,
                          }}
                        />
                        <div className="mt-3">
                          <ActionButton action={deleteVideo.bind(null, v.id)} variant="ghost" confirm="Delete this video?">
                            Delete
                          </ActionButton>
                        </div>
                      </div>
                    </details>
                  )}
                </Panel>
              </li>
            ))}
            {videos.length === 0 && <p className="text-muted">{list.filtered ? "No videos match these filters." : "No videos yet."}</p>}
          </ul>
          <Pager list={list} total={total} />
        </div>
      </div>
    </AdminPage>
  );
}
