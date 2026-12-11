import { ExternalLink } from "lucide-react";
import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { readList, yearRange } from "@/lib/admin-list";
import { FilterSelect, ListFilters, ListSummary, Pager, PUBLISH_OPTIONS } from "@/components/admin/list-tools";
import { PLATFORM_LABELS } from "@/lib/coverage";
import { can, requireStaff } from "@/lib/permissions";
import { formatDate, toDateInput } from "@/lib/time";
import { deleteMention } from "@/app/admin/actions/content";
import { ActionButton } from "@/components/admin/admin-form";
import { MentionForm } from "@/components/admin/mention-form";
import { AdminPage, Panel, PublishBadge, ReadOnlyNotice } from "@/components/admin/ui";
import { Badge } from "@/components/ui";

export const metadata = { title: "In the media" };

export default async function AdminCoverage({ searchParams }: PageProps<"/admin/coverage">) {
  const user = await requireStaff();
  const editable = can(user, "press");
  const list = readList("/admin/coverage", await searchParams, {
    filters: { status: Object.keys(PUBLISH_OPTIONS), platform: Object.keys(PLATFORM_LABELS), featured: ["yes"] },
  });
  const { status, platform, featured } = list.filter;
  const where: Prisma.MediaMentionWhereInput = {
    // Coverage isn't filed under an edition, so the year is the year it was published (or added).
    ...(list.year && { OR: [{ publishedAt: yearRange(list.year) }, { publishedAt: null, createdAt: yearRange(list.year) }] }),
    ...(list.q && {
      AND: [
        {
          OR: [
            { title: { contains: list.q, mode: "insensitive" } },
            { outlet: { contains: list.q, mode: "insensitive" } },
            { url: { contains: list.q, mode: "insensitive" } },
          ],
        },
      ],
    }),
    ...(status && { publishStatus: status as "PUBLISHED" }),
    ...(platform && { platform: platform as keyof typeof PLATFORM_LABELS }),
    ...(featured && { featured: true }),
  };
  const [total, mentions, first] = await Promise.all([
    db.mediaMention.count({ where }),
    db.mediaMention.findMany({
      where,
      orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      skip: list.skip,
      take: list.per,
    }),
    db.mediaMention.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
  ]);
  const thisYear = new Date().getUTCFullYear();
  const startYear = Math.min(thisYear, first?.createdAt.getUTCFullYear() ?? thisYear, 2025);
  const years = Array.from({ length: thisYear - startYear + 1 }, (_, i) => thisYear - i);
  return (
    <AdminPage
      title="In the media"
      description="Links to articles, posts and broadcasts about KUZANA. Shown on the homepage, the media centre and /media/coverage."
    >
      {!editable && <ReadOnlyNotice />}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        {editable && (
          <Panel title="Add a link">
            <MentionForm
              values={{
                url: "",
                title: "",
                outlet: "",
                platform: "",
                excerpt: "",
                publishedAt: "",
                featured: false,
                publishStatus: "PUBLISHED",
                imageKey: "",
              }}
            />
          </Panel>
        )}
        <div>
          <ListFilters list={list} placeholder="Search title, outlet or link" years={years}>
            <FilterSelect name="platform" value={platform} any="Any platform" options={PLATFORM_LABELS} />
            <FilterSelect name="status" value={status} any="Any status" options={PUBLISH_OPTIONS} />
            <FilterSelect name="featured" value={featured} any="First or not" options={{ yes: "Shown first only" }} />
          </ListFilters>
          <ListSummary list={list} total={total} noun="links" />
          <ul className="space-y-3">
            {mentions.map((m) => (
              <li key={m.id}>
                <Panel>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge tone="green">{PLATFORM_LABELS[m.platform]}</Badge>
                    <PublishBadge status={m.publishStatus} />
                    {m.featured && <Badge tone="orange">first</Badge>}
                    <span className="text-muted">
                      {m.outlet}
                      {m.publishedAt && `, ${formatDate(m.publishedAt)}`}
                    </span>
                  </div>
                  <a href={m.url} target="_blank" rel="noopener" className="mt-1.5 inline-flex items-start gap-1 font-semibold hover:underline">
                    {m.title} <ExternalLink className="mt-1 size-3.5 shrink-0" />
                  </a>
                  {editable && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm font-semibold text-green-800">Edit</summary>
                      <div className="mt-3">
                        <MentionForm
                          values={{
                            id: m.id,
                            url: m.url,
                            title: m.title,
                            outlet: m.outlet ?? "",
                            platform: m.platform,
                            excerpt: m.excerpt ?? "",
                            publishedAt: toDateInput(m.publishedAt),
                            featured: m.featured,
                            publishStatus: m.publishStatus,
                            imageKey: m.imageKey ?? "",
                            imageUrl: m.imageUrl,
                          }}
                        />
                        <div className="mt-2">
                          <ActionButton action={deleteMention.bind(null, m.id)} variant="ghost" confirm="Remove this link?">
                            Remove
                          </ActionButton>
                        </div>
                      </div>
                    </details>
                  )}
                </Panel>
              </li>
            ))}
            {mentions.length === 0 && <p className="text-sm text-muted">{list.filtered ? "No links match these filters." : "No coverage added yet."}</p>}
          </ul>
          <Pager list={list} total={total} />
        </div>
      </div>
    </AdminPage>
  );
}
