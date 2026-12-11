import { readList, yearRange } from "@/lib/admin-list";
import { FilterSelect, ListFilters, ListSummary, Pager } from "@/components/admin/list-tools";
import { db } from "@/lib/db";
import { getSesOverview, type Section, type SesOverview } from "@/lib/aws-ses";
import { EMAIL_BY_KIND, EMAILS, type EmailKind } from "@/lib/email/catalog";
import { activeProvider, resendConfigured, sesConfigured } from "@/lib/email/send";
import { getAllEmailOverrides, getEmailFooterSettings, getSendingSettings, isEnabled, sentCounts } from "@/lib/email/settings";
import { EmailFooterEditor } from "@/components/admin/email-footer-editor";
import { requireAreaPage } from "@/lib/permissions";
import { formatDate, formatTime } from "@/lib/time";
import { AddIdentityForm, EmailSettingsForm, SendingForm, TestEmailForm, UnsuppressButton } from "@/components/admin/email-forms";
import { AdminPage, Panel, Table, Tabs } from "@/components/admin/ui";
import { Alert, Badge } from "@/components/ui";

export const metadata = { title: "Email" };

const TABS = ["sending", "emails", "log", "aws"] as const;
type Tab = (typeof TABS)[number];

const AUDIENCE: Record<string, string> = {
  team: "To the team",
  sender: "To the person who filled in the form",
  exhibitor: "To exhibitors",
  subscribers: "To visitors who signed up",
  staff: "To staff",
};

export default async function AdminEmail({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string }> }) {
  const me = await requireAreaPage("site");
  const sp = await searchParams;
  const tab: Tab = TABS.find((t) => t === sp.tab) ?? "sending";
  const settings = await getSendingSettings();
  const provider = activeProvider(settings);

  return (
    <AdminPage
      title="Email"
      description="Who the website emails, what it says, and how it is sent."
      actions={
        <Badge tone={provider ? "green" : "red"}>
          {provider === "ses" ? "Sending through Amazon SES" : provider === "resend" ? "Sending through Resend" : "Email not set up"}
        </Badge>
      }
    >
      <Tabs
        current={tab}
        tabs={[
          { value: "sending", label: "Sending", href: "/admin/email" },
          { value: "emails", label: "Emails", href: "/admin/email?tab=emails" },
          { value: "log", label: "Log", href: "/admin/email?tab=log" },
          { value: "aws", label: "AWS", href: "/admin/email?tab=aws" },
        ]}
      />
      {tab === "sending" && (
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Panel title="Sending">
            <SendingForm values={settings} sesReady={sesConfigured()} resendReady={resendConfigured()} />
          </Panel>
          <div className="space-y-6">
            <Panel title="Test">
              <TestEmailForm defaultTo={me.email} />
            </Panel>
            <Panel title="Keys on the server">
              <ul className="space-y-2 text-sm">
                <li className="flex items-center justify-between gap-2">
                  Amazon SES <Badge tone={sesConfigured() ? "green" : "neutral"}>{sesConfigured() ? `set (${process.env.AWS_REGION})` : "not set"}</Badge>
                </li>
                <li className="flex items-center justify-between gap-2">
                  Resend <Badge tone={resendConfigured() ? "green" : "neutral"}>{resendConfigured() ? "set" : "not set"}</Badge>
                </li>
              </ul>
              <p className="mt-3 text-xs text-muted">
                Keys are kept in the server settings (Coolify), never on this page. SES needs AWS_REGION, AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY.
              </p>
            </Panel>
          </div>
        </div>
      )}
      {tab === "sending" && <FooterPanel />}
      {tab === "emails" && <EmailsTab teamInbox={settings.teamInbox} />}
      {tab === "log" && <LogTab sp={sp} />}
      {tab === "aws" && <AwsTab fromAddress={settings.fromAddress} />}
    </AdminPage>
  );
}

async function FooterPanel() {
  const f = await getEmailFooterSettings();
  return (
    <Panel title="Footer on emails to the public" className="mt-6">
      <p className="mb-4 text-sm text-muted">
        Shown under confirmations, messages to visitors and enquiry emails to exhibitors. Team alerts don&apos;t get it. Visitor messages always end with an
        unsubscribe line.
      </p>
      <EmailFooterEditor html={f.html} enabled={f.enabled} isDefault={f.isDefault} />
    </Panel>
  );
}

async function EmailsTab({ teamInbox }: { teamInbox: string }) {
  const overrides = await getAllEmailOverrides();
  const sent = await sentCounts(30);
  return (
    <div className="space-y-3">
      {EMAILS.filter((e) => e.kind !== "test").map((def) => {
        const o = overrides[def.kind] ?? {};
        const on = def.toggle ? isEnabled(o) : true;
        return (
          <details key={def.kind} className="group rounded-[var(--radius-card)] border border-line bg-white">
            <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
              <span className="font-semibold text-green-900">{def.label}</span>
              <Badge tone={on ? "green" : "neutral"}>{on ? "on" : "off"}</Badge>
              <span className="text-xs text-muted">{AUDIENCE[def.audience]}</span>
              <span className="ml-auto text-xs text-muted">{sent[def.kind] ?? 0} sent in 30 days</span>
            </summary>
            <div className="border-t border-line px-4 py-4">
              <p className="mb-3 text-sm text-muted">{def.description}</p>
              <EmailSettingsForm
                def={def}
                teamInbox={teamInbox}
                values={{
                  enabled: on,
                  to: o.to ?? "",
                  subject: o.subject ?? "",
                  title: o.title ?? "",
                  body: o.body ?? "",
                  ctaLabel: o.ctaLabel ?? "",
                }}
              />
            </div>
          </details>
        );
      })}
    </div>
  );
}

async function LogTab({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const list = readList("/admin/email", sp, {
    keep: ["tab", "status"],
    filters: { tab: ["log"], status: ["SENT", "FAILED", "SKIPPED"], kind: EMAILS.map((e) => e.kind) },
  });
  const filter = list.filter.status as "SENT" | "FAILED" | "SKIPPED" | undefined;
  const where = {
    ...(filter && { status: filter }),
    ...(list.filter.kind && { kind: list.filter.kind }),
    ...(list.year && { createdAt: yearRange(list.year) }),
    ...(list.q && { OR: [{ to: { contains: list.q, mode: "insensitive" as const } }, { subject: { contains: list.q, mode: "insensitive" as const } }] }),
  };
  const [total, rows] = await Promise.all([
    db.emailLog.count({ where }),
    db.emailLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: list.skip, take: list.per }),
  ]);
  const thisYear = new Date().getUTCFullYear();
  const years = Array.from({ length: Math.max(1, thisYear - 2026 + 1) }, (_, i) => thisYear - i);
  const tone = { SENT: "green", FAILED: "red", SKIPPED: "neutral" } as const;
  return (
    <div className="space-y-3">
      <Tabs
        current={filter ?? "all"}
        tabs={[
          { value: "all", label: "All", href: list.href({ status: null }) },
          { value: "SENT", label: "Sent", href: list.href({ status: "SENT" }) },
          { value: "FAILED", label: "Failed", href: list.href({ status: "FAILED" }) },
          { value: "SKIPPED", label: "Switched off", href: list.href({ status: "SKIPPED" }) },
        ]}
      />
      <ListFilters list={list} placeholder="Search address or subject" years={years} hidden={{ tab: "log", status: filter }}>
        <FilterSelect name="kind" value={list.filter.kind} any="Every email" options={Object.fromEntries(EMAILS.map((e) => [e.kind, e.label]))} />
      </ListFilters>
      <ListSummary list={list} total={total} noun="emails" />
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{list.filtered ? "No emails match these filters." : "No emails logged yet. The log starts with this update."}</p>
      ) : (
        <Table>
          <thead>
            <tr>
              <th>When</th>
              <th>Email</th>
              <th>To</th>
              <th>Subject</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap">
                  {formatDate(r.createdAt)} {formatTime(r.createdAt)}
                </td>
                <td>{EMAIL_BY_KIND[r.kind as EmailKind]?.label ?? r.kind}</td>
                <td className="break-all">{r.to}</td>
                <td>{r.subject}</td>
                <td>
                  <Badge tone={tone[r.status]}>{r.status === "SKIPPED" ? "off" : r.status.toLowerCase()}</Badge>
                  {r.provider && <span className="ml-1 text-xs text-muted">{r.provider === "ses" ? "SES" : "Resend"}</span>}
                  {r.error && <p className="mt-1 text-xs text-danger">{r.error}</p>}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Pager list={list} total={total} />
    </div>
  );
}

function SectionError({ s }: { s: Section<unknown> }) {
  return !s.ok ? <p className="text-sm text-danger">{s.error}</p> : null;
}

const n = (v: number | null | undefined) => (v == null ? "–" : v.toLocaleString("en-GB"));

async function AwsTab({ fromAddress }: { fromAddress: string }) {
  const o = await getSesOverview();
  if (!o)
    return (
      <Alert tone="orange">
        The Amazon SES keys are not on the server yet. Add AWS_REGION, AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY in Coolify, redeploy, and this tab fills in.
      </Alert>
    );
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">
        Region <strong>{o.region}</strong> · key {o.keyHint}. Read live from AWS each time this tab opens. Only KUZANA is shown ({o.domains.join(", ")}): other
        sites on the same AWS account are left out.
      </p>
      <AccountPanel o={o} />
      <IdentitiesPanel o={o} fromAddress={fromAddress} />
      <StatsPanel o={o} />
      <SuppressionPanel o={o} />
      <Panel title="Configuration sets">
        {o.configSets.ok ? <p className="text-sm text-muted">{o.configSets.data.join(", ") || "None for KUZANA."}</p> : <SectionError s={o.configSets} />}
      </Panel>
    </div>
  );
}

function AccountPanel({ o }: { o: SesOverview }) {
  const a = o.account;
  return (
    <Panel title="Account">
      {!a.ok ? (
        <SectionError s={a} />
      ) : (
        <div className="space-y-4">
          {!a.data.productionAccess && (
            <Alert tone="orange">
              This account is in the SES sandbox: it can only email verified addresses, at most 200 a day. Request production access in the AWS console (SES →
              Account dashboard) before relying on it for visitors.
            </Alert>
          )}
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <Stat label="Production access" value={a.data.productionAccess ? "Yes" : "No (sandbox)"} />
            <Stat label="Sending" value={a.data.sendingEnabled ? "Enabled" : "Paused"} />
            <Stat label="Account status" value={a.data.enforcementStatus ?? "–"} />
            <Stat label="KUZANA sent in last 24 h" value={n(a.data.kuzanaLast24h)} />
            <Stat label="Daily limit (whole account)" value={n(a.data.max24h)} />
            <Stat label="Max per second (whole account)" value={n(a.data.maxPerSecond)} />
            <Stat label="Auto-suppress on" value={a.data.suppressionReasons.join(", ").toLowerCase() || "–"} />
          </dl>
        </div>
      )}
    </Panel>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-semibold break-words text-ink">{value}</dd>
    </div>
  );
}

function IdentitiesPanel({ o, fromAddress }: { o: SesOverview; fromAddress: string }) {
  const s = o.identities;
  const fromDomain = fromAddress.split("@")[1]?.toLowerCase();
  const covered =
    s.ok && s.data.some((i) => i.status === "SUCCESS" && (i.name.toLowerCase() === fromAddress.toLowerCase() || i.name.toLowerCase() === fromDomain));
  return (
    <Panel title="Verified domains and addresses">
      {!s.ok ? (
        <SectionError s={s} />
      ) : (
        <div className="space-y-4">
          {!covered && (
            <Alert tone="orange">
              The sender address {fromAddress} is not verified in this SES account, so SES will refuse to send. Verify {fromDomain} below, or change the sender
              on the Sending tab.
            </Alert>
          )}
          {s.data.length === 0 && <p className="text-sm text-muted">No domains or addresses yet.</p>}
          {s.data.map((i) => (
            <div key={i.name} className="rounded-lg border border-line p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{i.name}</span>
                <Badge tone={i.status === "SUCCESS" ? "green" : i.status === "FAILED" ? "red" : "gold"}>{(i.status ?? "unknown").toLowerCase()}</Badge>
                {i.dkimStatus && <Badge tone={i.dkimStatus === "SUCCESS" ? "green" : "gold"}>DKIM {i.dkimStatus.toLowerCase()}</Badge>}
                {!i.canSend && <Badge tone="neutral">cannot send yet</Badge>}
              </div>
              {i.type === "DOMAIN" && i.dkimTokens.length > 0 && i.dkimStatus !== "SUCCESS" && (
                <div className="mt-3 overflow-x-auto">
                  <p className="mb-1 text-xs text-muted">Add these CNAME records to the domain&apos;s DNS:</p>
                  <table className="text-xs">
                    <tbody>
                      {i.dkimTokens.map((t) => (
                        <tr key={t}>
                          <td className="pr-3 font-mono">
                            {t}._domainkey.{i.name}
                          </td>
                          <td className="pr-3 text-muted">CNAME</td>
                          <td className="font-mono">{t}.dkim.amazonses.com</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {i.mailFrom && (
                <p className="mt-2 text-xs text-muted">
                  Custom MAIL FROM: {i.mailFrom} ({(i.mailFromStatus ?? "").toLowerCase()})
                </p>
              )}
            </div>
          ))}
          <AddIdentityForm />
        </div>
      )}
    </Panel>
  );
}

function StatsPanel({ o }: { o: SesOverview }) {
  const s = o.sends;
  return (
    <Panel title="KUZANA emails through SES, last 14 days">
      {!s.ok ? (
        <SectionError s={s} />
      ) : s.data.length === 0 ? (
        <p className="text-sm text-muted">KUZANA has not sent anything through SES in the last two weeks.</p>
      ) : (
        <Table>
          <thead>
            <tr>
              <th>Day</th>
              <th>Sent</th>
              <th>Failed</th>
            </tr>
          </thead>
          <tbody>
            {s.data.map((d) => (
              <tr key={d.day}>
                <td>{formatDate(new Date(`${d.day}T12:00:00Z`))}</td>
                <td>{n(d.sent)}</td>
                <td className={d.failed ? "text-danger" : undefined}>{n(d.failed)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <p className="mt-2 text-xs text-muted">From the website&apos;s own email log. The Log tab has each email and why any failed.</p>
    </Panel>
  );
}

function SuppressionPanel({ o }: { o: SesOverview }) {
  const s = o.suppressed;
  return (
    <Panel title="Suppression list">
      <p className="mb-3 text-sm text-muted">KUZANA contacts SES will not email because they bounced or marked a message as spam.</p>
      {!s.ok ? (
        <SectionError s={s} />
      ) : s.data.length === 0 ? (
        <p className="text-sm text-muted">No suppressed addresses.</p>
      ) : (
        <Table>
          <thead>
            <tr>
              <th>Address</th>
              <th>Reason</th>
              <th>Since</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {s.data.map((x) => (
              <tr key={x.email}>
                <td className="break-all">{x.email}</td>
                <td>{x.reason.toLowerCase()}</td>
                <td>{x.since ? formatDate(x.since) : "–"}</td>
                <td>
                  <UnsuppressButton email={x.email} />
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Panel>
  );
}
