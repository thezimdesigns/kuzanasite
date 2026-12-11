import { FeedbackStatus } from "@/lib/generated/prisma/enums";
import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { editionYears, readList, yearRange } from "@/lib/admin-list";
import { FilterSelect, ListFilters, ListSummary, Pager } from "@/components/admin/list-tools";
import { FEEDBACK_CATEGORIES, FEEDBACK_STATUS_LABELS } from "@/lib/options";
import { can, requireStaff } from "@/lib/permissions";
import { isFeedbackWallOn } from "@/lib/feedback";
import { FeedbackExport, FeedbackPublicToggle, FeedbackWallSwitch } from "@/components/admin/feedback-tools";
import { formatDay, formatTime } from "@/lib/time";
import { AdminPage, RowLink, Table, Tabs } from "@/components/admin/ui";
import { Badge } from "@/components/ui";

export const metadata = { title: "Feedback" };

export default async function AdminFeedback({ searchParams }: PageProps<"/admin/feedback">) {
  const user = await requireStaff();
  const editable = can(user, "feedback");
  const sp = await searchParams;
  const status = Object.values(FeedbackStatus).find((s) => s === sp.status);
  const list = readList("/admin/feedback", sp, {
    keep: ["status"],
    filters: { status: Object.values(FeedbackStatus), category: [...FEEDBACK_CATEGORIES], shown: ["yes", "no"], from: ["named", "anonymous"] },
  });
  const { category, shown: onWall, from } = list.filter;
  // Feedback about an event belongs to that event's year; the rest to the year it arrived.
  const filters: Prisma.FeedbackWhereInput = {
    AND: [
      ...(list.year ? [{ OR: [{ event: { edition: { year: list.year } } }, { eventId: null, createdAt: yearRange(list.year) }] }] : []),
      ...(list.q
        ? [{ OR: [{ message: { contains: list.q, mode: "insensitive" as const } }, { name: { contains: list.q, mode: "insensitive" as const } }] }]
        : []),
      ...(category ? [{ category }] : []),
      ...(onWall ? [{ isPublic: onWall === "yes" }] : []),
      ...(from ? [{ anonymous: from === "anonymous" }] : []),
    ],
  };
  const where: Prisma.FeedbackWhereInput = { ...filters, ...(status && { status }) };
  const [total, rows, grouped, ratings, wallOn, shown, years] = await Promise.all([
    db.feedback.count({ where }),
    db.feedback.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: list.skip,
      take: list.per,
      include: { event: { select: { title: true } } },
    }),
    db.feedback.groupBy({ by: ["status"], where: filters, _count: true }),
    db.rating.aggregate({ _avg: { stars: true }, _count: true }),
    isFeedbackWallOn(),
    db.feedback.count({ where: { isPublic: true } }),
    editionYears(),
  ]);
  const count = (s?: FeedbackStatus) => (s ? (grouped.find((g) => g.status === s)?._count ?? 0) : grouped.reduce((n, g) => n + g._count, 0));
  return (
    <AdminPage
      title="Feedback"
      description={ratings._count ? `Event ratings: ${ratings._avg.stars?.toFixed(1)} ★ average from ${ratings._count} ratings` : undefined}
    >
      <div className="mb-5 grid gap-4 rounded-[var(--radius-card)] border border-line bg-white p-4 lg:grid-cols-[1fr_auto] lg:items-end">
        <FeedbackWallSwitch on={wallOn} shown={shown} readOnly={!editable} />
        {editable && (
          <div>
            <p className="mb-1 text-sm font-semibold text-ink">Download{status ? ` ${FEEDBACK_STATUS_LABELS[status].toLowerCase()} feedback` : ""}</p>
            <FeedbackExport status={status} />
          </div>
        )}
      </div>
      <Tabs
        current={status ?? "ALL"}
        tabs={[
          {
            value: "ALL",
            label: "All",
            href: list.href({ status: null }),
            count: count(),
          },
          ...Object.values(FeedbackStatus).map((s) => ({
            value: s,
            label: FEEDBACK_STATUS_LABELS[s],
            href: list.href({ status: s }),
            count: count(s),
          })),
        ]}
      />
      <ListFilters list={list} placeholder="Search messages or names" years={years} hidden={{ status }}>
        <FilterSelect name="category" value={category} any="Any category" options={Object.fromEntries(FEEDBACK_CATEGORIES.map((c) => [c, c]))} />
        <FilterSelect name="shown" value={onWall} any="On the website or not" options={{ yes: "Shown on the website", no: "Not shown" }} />
        <FilterSelect name="from" value={from} any="Named or anonymous" options={{ named: "With a name", anonymous: "Anonymous" }} />
      </ListFilters>
      <ListSummary list={list} total={total} noun="messages" />
      <Table>
        <thead>
          <tr>
            <th>Message</th>
            <th>Category</th>
            <th>From</th>
            <th>Status</th>
            <th>Website</th>
            <th>Received</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((f) => (
            <tr key={f.id}>
              <td className="max-w-md">
                <RowLink href={`/admin/feedback/${f.id}`} className="line-clamp-2 font-normal">
                  {f.message}
                </RowLink>
                {f.event && <div className="text-xs text-muted">{f.event.title}</div>}
              </td>
              <td>
                <Badge tone={f.category === "Safety" || f.category === "Complaint" ? "red" : "neutral"}>{f.category}</Badge>
                {f.rating && <div className="text-xs text-gold">{"★".repeat(f.rating)}</div>}
              </td>
              <td className="text-xs">{f.anonymous ? "Anonymous" : (f.name ?? "-")}</td>
              <td>
                <Badge tone={f.status === "NEW" ? "orange" : f.status === "RESOLVED" ? "green" : "neutral"}>{FEEDBACK_STATUS_LABELS[f.status]}</Badge>
              </td>
              <td>
                <FeedbackPublicToggle id={f.id} isPublic={f.isPublic} readOnly={!editable} />
              </td>
              <td className="text-xs whitespace-nowrap">
                {formatDay(f.createdAt)} {formatTime(f.createdAt)}
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={6} className="py-8 text-center text-muted">
                {list.filtered ? "Nothing matches these filters." : "Nothing here."}
              </td>
            </tr>
          )}
        </tbody>
      </Table>
      <Pager list={list} total={total} />
    </AdminPage>
  );
}
