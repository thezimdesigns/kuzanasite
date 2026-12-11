import Link from "next/link";
import { ExternalLink, Mail, Phone, Star } from "lucide-react";
import type { Prisma } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { readList, yearRange } from "@/lib/admin-list";
import { CONTACT_STATUS_LABELS, defaultDepartment } from "@/lib/contact";
import { teamInbox } from "@/lib/email/send";
import { can, requireAreaPage } from "@/lib/permissions";
import { formatDay, formatTime } from "@/lib/time";
import {
  deleteContactMessage,
  deleteDepartment,
  deleteReason,
  makeDefaultDepartment,
  resendContactMessage,
  setContactStatus,
} from "@/app/admin/actions/contact";
import { ActionButton } from "@/components/admin/admin-form";
import { DepartmentForm, ReasonForm } from "@/components/admin/contact-setup-forms";
import { FilterSelect, ListFilters, ListSummary, Pager } from "@/components/admin/list-tools";
import { AdminPage, Panel, ReadOnlyNotice, Tabs } from "@/components/admin/ui";
import { Badge } from "@/components/ui";

export const metadata = { title: "Contact" };

const TONE = { NEW: "orange", ANSWERED: "green", CLOSED: "neutral", SPAM: "red" } as const;

export default async function AdminContact({ searchParams }: PageProps<"/admin/contact">) {
  const user = await requireAreaPage("feedback");
  const sp = await searchParams;
  const tab = sp.tab === "setup" ? "setup" : "inbox";
  const [departments, reasons, fallback, newCount] = await Promise.all([
    db.contactDepartment.findMany({
      orderBy: [{ isDefault: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { reasons: true, messages: true } } },
    }),
    db.contactReason.findMany({ orderBy: [{ sortOrder: "asc" }, { label: "asc" }], include: { department: { select: { name: true, active: true } } } }),
    defaultDepartment(),
    db.contactMessage.count({ where: { status: "NEW" } }),
  ]);

  return (
    <AdminPage
      title="Contact"
      description="Messages from the Contact page. Each reason visitors can pick goes to a department; anything without one goes to the default department."
      actions={
        <Link href="/contact" target="_blank" className="inline-flex items-center gap-1 text-sm font-semibold text-green-800 underline">
          Open the contact page <ExternalLink className="size-3.5" />
        </Link>
      }
    >
      <Tabs
        current={tab}
        tabs={[
          { value: "inbox", label: "Messages", href: "/admin/contact", count: newCount },
          { value: "setup", label: "Departments & reasons", href: "/admin/contact?tab=setup" },
        ]}
      />
      {tab === "inbox" ? (
        <Inbox sp={sp} departments={departments} reasons={reasons} canAct={can(user, "feedback")} />
      ) : (
        <Setup departments={departments} reasons={reasons} fallbackName={fallback?.name ?? "none set"} canEdit={can(user, "site")} inbox={await teamInbox()} />
      )}
    </AdminPage>
  );
}

type Departments = Awaited<ReturnType<typeof db.contactDepartment.findMany<{ include: { _count: { select: { reasons: true; messages: true } } } }>>>;
type Reasons = Awaited<ReturnType<typeof db.contactReason.findMany<{ include: { department: { select: { name: true; active: true } } } }>>>;

async function Inbox({
  sp,
  departments,
  reasons,
  canAct,
}: {
  sp: Record<string, string | string[] | undefined>;
  departments: Departments;
  reasons: Reasons;
  canAct: boolean;
}) {
  const list = readList("/admin/contact", sp, {
    keep: ["status"],
    filters: { status: Object.keys(CONTACT_STATUS_LABELS), department: departments.map((d) => d.id), reason: reasons.map((r) => r.id) },
  });
  const { status, department, reason } = list.filter;
  const filters: Prisma.ContactMessageWhereInput = {
    ...(list.year && { createdAt: yearRange(list.year) }),
    ...(department && { departmentId: department }),
    ...(reason && { reasonId: reason }),
    ...(list.q && {
      OR: ["name", "email", "organisation", "subject", "message"].map((f) => ({ [f]: { contains: list.q, mode: "insensitive" as const } })),
    }),
  };
  // Spam stays out of "All" unless asked for.
  const where: Prisma.ContactMessageWhereInput = { ...filters, status: status ?? { not: "SPAM" } };
  const thisYear = new Date().getUTCFullYear();
  const years = Array.from({ length: Math.max(1, thisYear - 2026 + 1) }, (_, i) => thisYear - i);
  const open = typeof sp.open === "string" ? sp.open : null;
  const [total, rows, grouped] = await Promise.all([
    db.contactMessage.count({ where }),
    db.contactMessage.findMany({ where, orderBy: { createdAt: "desc" }, skip: list.skip, take: list.per }),
    db.contactMessage.groupBy({ by: ["status"], where: filters, _count: true }),
  ]);
  const count = (s?: string) =>
    s ? (grouped.find((g) => g.status === s)?._count ?? 0) : grouped.filter((g) => g.status !== "SPAM").reduce((n, g) => n + g._count, 0);

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1.5 text-sm">
        {[undefined, ...Object.keys(CONTACT_STATUS_LABELS)].map((s) => {
          const on = status === s;
          return (
            <Link
              key={s ?? "all"}
              href={list.href({ status: s ?? null })}
              aria-current={on ? "true" : undefined}
              className={
                on
                  ? "rounded-[var(--radius-control)] bg-green-900 px-3 py-1 font-semibold text-white"
                  : "rounded-[var(--radius-control)] px-3 py-1 font-semibold text-green-800 hover:bg-cream-dark"
              }
            >
              {s ? CONTACT_STATUS_LABELS[s] : "All"} <span className="tabular-nums opacity-70">{count(s)}</span>
            </Link>
          );
        })}
      </div>
      <ListFilters list={list} placeholder="Search name, email or message" years={years} hidden={{ status }}>
        <FilterSelect name="department" value={department} any="Every department" options={Object.fromEntries(departments.map((d) => [d.id, d.name]))} />
        <FilterSelect name="reason" value={reason} any="Every reason" options={Object.fromEntries(reasons.map((r) => [r.id, r.label]))} />
      </ListFilters>
      <ListSummary list={list} total={total} noun="messages" />
      <ul className="space-y-2">
        {rows.map((m) => (
          <li key={m.id}>
            <details open={open === m.id || undefined} className="group rounded-[var(--radius-card)] border border-line bg-white open:border-green-800/40">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <Badge tone={TONE[m.status as keyof typeof TONE] ?? "neutral"}>{CONTACT_STATUS_LABELS[m.status] ?? m.status}</Badge>
                <span className="font-heading font-semibold text-ink">{m.name}</span>
                {m.organisation && <span className="text-sm text-muted">{m.organisation}</span>}
                <span className="min-w-0 flex-1 truncate text-sm text-muted">{m.subject || m.message}</span>
                <span className="text-xs whitespace-nowrap text-muted">
                  {formatDay(m.createdAt)} {formatTime(m.createdAt)}
                </span>
              </summary>
              <div className="border-t border-line px-4 py-4">
                <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[8rem_1fr]">
                  <dt className="text-muted">About</dt>
                  <dd>{m.reasonLabel}</dd>
                  <dt className="text-muted">Sent to</dt>
                  <dd>
                    {m.departmentName}
                    {m.sentTo && <span className="text-muted"> ({m.sentTo})</span>}
                  </dd>
                  {m.subject && (
                    <>
                      <dt className="text-muted">Subject</dt>
                      <dd>{m.subject}</dd>
                    </>
                  )}
                  {m.handledBy && (
                    <>
                      <dt className="text-muted">Marked by</dt>
                      <dd>{m.handledBy}</dd>
                    </>
                  )}
                </dl>
                <p className="mt-3 max-w-[70ch] text-[0.95rem] leading-relaxed whitespace-pre-line text-ink">{m.message}</p>
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                  <a
                    href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject || m.reasonLabel}`)}`}
                    className="inline-flex items-center gap-1.5 font-semibold text-green-800 underline underline-offset-2"
                  >
                    <Mail className="size-4" aria-hidden /> Reply to {m.email}
                  </a>
                  {m.phone && (
                    <a
                      href={`tel:${m.phone.replace(/\s/g, "")}`}
                      className="inline-flex items-center gap-1.5 font-semibold text-green-800 underline underline-offset-2"
                    >
                      <Phone className="size-4" aria-hidden /> {m.phone}
                    </a>
                  )}
                </div>
                {canAct && (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
                    {m.status !== "ANSWERED" && <ActionButton action={setContactStatus.bind(null, m.id, "ANSWERED")}>Mark answered</ActionButton>}
                    {m.status !== "CLOSED" && <ActionButton action={setContactStatus.bind(null, m.id, "CLOSED")}>Close</ActionButton>}
                    {m.status !== "NEW" && <ActionButton action={setContactStatus.bind(null, m.id, "NEW")}>Back to new</ActionButton>}
                    {m.status !== "SPAM" && (
                      <ActionButton action={setContactStatus.bind(null, m.id, "SPAM")} variant="ghost">
                        Spam
                      </ActionButton>
                    )}
                    <ActionButton action={resendContactMessage.bind(null, m.id)} variant="ghost" confirm="Email this message to its department again?">
                      Send again
                    </ActionButton>
                    <ActionButton action={deleteContactMessage.bind(null, m.id)} variant="ghost" confirm="Delete this message for good?">
                      Delete
                    </ActionButton>
                  </div>
                )}
              </div>
            </details>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="rounded-[var(--radius-card)] border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
            {list.filtered || status ? "No messages match these filters." : "No messages yet. They arrive here from the Contact page."}
          </li>
        )}
      </ul>
      <Pager list={list} total={total} />
    </div>
  );
}

function Setup({
  departments,
  reasons,
  fallbackName,
  canEdit,
  inbox,
}: {
  departments: Departments;
  reasons: Reasons;
  fallbackName: string;
  canEdit: boolean;
  inbox: string;
}) {
  const options = departments.map((d) => ({ id: d.id, name: d.name, active: d.active }));
  return (
    <div className="space-y-8">
      {!canEdit && <ReadOnlyNotice />}
      <section>
        <h2 className="font-heading text-lg font-bold text-green-900">Departments</h2>
        <p className="mb-3 max-w-[70ch] text-sm text-muted">
          Where messages are emailed. The default department gets every message whose reason has no department, or a switched-off one.
        </p>
        <div className="space-y-2">
          {departments.map((d) => (
            <details key={d.id} className="rounded-[var(--radius-card)] border border-line bg-white open:border-green-800/40">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="font-heading font-semibold text-ink">{d.name}</span>
                {d.isDefault && (
                  <Badge tone="orange">
                    <Star className="mr-1 inline size-3" aria-hidden />
                    Default
                  </Badge>
                )}
                {!d.active && <Badge>Switched off</Badge>}
                <span className="min-w-0 flex-1 truncate text-sm text-muted">{d.emails || `Team inbox (${inbox || "not set"})`}</span>
                <span className="text-xs text-muted tabular-nums">
                  {d._count.reasons} reasons, {d._count.messages} messages
                </span>
              </summary>
              {canEdit && (
                <div className="border-t border-line px-4 py-4">
                  <DepartmentForm
                    values={{
                      id: d.id,
                      name: d.name,
                      key: d.key,
                      description: d.description ?? "",
                      emails: d.emails,
                      active: d.active,
                      sortOrder: d.sortOrder,
                      isDefault: d.isDefault,
                    }}
                  />
                  {!d.isDefault && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                      <ActionButton action={makeDefaultDepartment.bind(null, d.id)}>Make default</ActionButton>
                      <ActionButton
                        action={deleteDepartment.bind(null, d.id)}
                        variant="ghost"
                        confirm={`Delete ${d.name}? Its reasons will go to the default department.`}
                      >
                        Delete
                      </ActionButton>
                    </div>
                  )}
                </div>
              )}
            </details>
          ))}
        </div>
        {canEdit && (
          <Panel title="Add a department" className="mt-3">
            <DepartmentForm values={{ name: "", key: "", description: "", emails: "", active: true, sortOrder: departments.length }} />
          </Panel>
        )}
      </section>

      <section>
        <h2 className="font-heading text-lg font-bold text-green-900">Reasons on the form</h2>
        <p className="mb-3 max-w-[70ch] text-sm text-muted">
          The choices under &ldquo;What is it about?&rdquo;. Link straight to one with <code className="text-xs">/contact?reason=short-name</code>.
        </p>
        <div className="space-y-2">
          {reasons.map((r) => (
            <details key={r.id} className="rounded-[var(--radius-card)] border border-line bg-white open:border-green-800/40">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="font-heading font-semibold text-ink">{r.label}</span>
                {!r.active && <Badge>Hidden</Badge>}
                <span className="min-w-0 flex-1 truncate text-sm text-muted">
                  Goes to {r.department?.active ? r.department.name : `${fallbackName} (default)`}
                </span>
                <span className="text-xs text-muted">/contact?reason={r.key}</span>
              </summary>
              {canEdit && (
                <div className="border-t border-line px-4 py-4">
                  <ReasonForm
                    departments={options}
                    defaultName={fallbackName}
                    values={{
                      id: r.id,
                      label: r.label,
                      key: r.key,
                      hint: r.hint ?? "",
                      departmentId: r.departmentId ?? "",
                      active: r.active,
                      sortOrder: r.sortOrder,
                    }}
                  />
                  <div className="mt-3 border-t border-line pt-3">
                    <ActionButton action={deleteReason.bind(null, r.id)} variant="ghost" confirm={`Delete the reason "${r.label}"? Past messages keep it.`}>
                      Delete
                    </ActionButton>
                  </div>
                </div>
              )}
            </details>
          ))}
        </div>
        {canEdit && (
          <Panel title="Add a reason" className="mt-3">
            <ReasonForm
              departments={options}
              defaultName={fallbackName}
              values={{ label: "", key: "", hint: "", departmentId: "", active: true, sortOrder: reasons.length }}
            />
          </Panel>
        )}
      </section>
    </div>
  );
}
