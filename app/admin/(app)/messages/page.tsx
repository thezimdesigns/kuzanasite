import type { Prisma } from "@/lib/generated/prisma/client";
import { MessageStatus } from "@/lib/generated/prisma/enums";
import { db } from "@/lib/db";
import { readList, yearRange } from "@/lib/admin-list";
import { FilterSelect, ListFilters, ListSummary, Pager } from "@/components/admin/list-tools";
import { audienceOptions, channelAvailability } from "@/lib/messaging";
import { can, requireStaff } from "@/lib/permissions";
import { formatDay, formatTime } from "@/lib/time";
import { MessageComposer } from "@/components/admin/message-composer";
import { AdminPage, Panel, RowLink, Table } from "@/components/admin/ui";
import { Alert, Badge } from "@/components/ui";

export const metadata = { title: "Messaging" };

const STATUS_OPTIONS = Object.fromEntries(Object.values(MessageStatus).map((s) => [s, s[0] + s.slice(1).toLowerCase().replace("_", " ")]));

export default async function AdminMessages({ searchParams }: PageProps<"/admin/messages">) {
  const user = await requireStaff();
  const list = readList("/admin/messages", await searchParams, { filters: { status: Object.values(MessageStatus), channel: ["WEB_PUSH", "EMAIL"] } });
  const { status, channel } = list.filter;
  const where: Prisma.MessageWhereInput = {
    ...(list.year && { createdAt: yearRange(list.year) }),
    ...(list.q && { title: { contains: list.q, mode: "insensitive" } }),
    ...(status && { status: status as MessageStatus }),
    ...(channel && { channels: { has: channel as "EMAIL" } }),
  };
  const thisYear = new Date().getUTCFullYear();
  const years = Array.from({ length: Math.max(1, thisYear - 2025 + 1) }, (_, i) => thisYear - i);
  const [total, messages, audiences] = await Promise.all([
    db.message.count({ where }),
    db.message.findMany({ where, orderBy: { createdAt: "desc" }, skip: list.skip, take: list.per }),
    audienceOptions(),
  ]);
  const channels = channelAvailability();
  return (
    <AdminPage title="Messaging centre" description="Send programme changes and reminders to people who opted in. Nothing is sent until you confirm.">
      {!channels.WEB_PUSH && (
        <div className="mb-3">
          <Alert tone="orange">Web Push is not configured (VAPID keys missing).</Alert>
        </div>
      )}
      {!channels.EMAIL && (
        <div className="mb-3">
          <Alert tone="orange">Email is not configured (add RESEND_KEY in Coolify). Email sends will be recorded as failed.</Alert>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        {can(user, "messages") && (
          <Panel title="New message">
            <MessageComposer audiences={audiences} />
          </Panel>
        )}
        <div>
          <ListFilters list={list} placeholder="Search messages" years={years}>
            <FilterSelect name="status" value={status} any="Any status" options={STATUS_OPTIONS} />
            <FilterSelect name="channel" value={channel} any="Any channel" options={{ WEB_PUSH: "Push", EMAIL: "Email" }} />
          </ListFilters>
          <ListSummary list={list} total={total} noun="messages" />
          <Table className="h-fit">
            <thead>
              <tr>
                <th>Message</th>
                <th>Status</th>
                <th>Delivered</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {messages.map((m) => (
                <tr key={m.id}>
                  <td>
                    <RowLink href={`/admin/messages/${m.id}`}>{m.title}</RowLink>
                    <div className="text-xs text-muted">{m.channels.map((c) => (c === "WEB_PUSH" ? "Push" : "Email")).join(" + ")}</div>
                  </td>
                  <td>
                    <Badge tone={m.status === "SENT" ? "green" : m.status === "DRAFT" ? "gold" : m.status.includes("FAIL") ? "red" : "neutral"}>
                      {m.status.toLowerCase().replace("_", " ")}
                    </Badge>
                  </td>
                  <td className="text-xs">{m.status === "DRAFT" ? "-" : `${m.sentCount}/${m.recipientCount}`}</td>
                  <td className="text-xs whitespace-nowrap">
                    {formatDay(m.createdAt)} {formatTime(m.createdAt)}
                  </td>
                </tr>
              ))}
              {messages.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-muted">
                    {list.filtered ? "No messages match these filters." : "No messages yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </Table>
          <Pager list={list} total={total} />
        </div>
      </div>
    </AdminPage>
  );
}
