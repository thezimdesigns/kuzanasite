import "server-only";
import { GetAccountCommand, GetEmailIdentityCommand, ListConfigurationSetsCommand, ListEmailIdentitiesCommand, ListSuppressedDestinationsCommand } from "@aws-sdk/client-sesv2";
import { db } from "@/lib/db";
import { sesClient, sesConfigured } from "@/lib/email/send";

/**
 * KUZANA's part of Amazon SES, for admin → Email → AWS.
 *
 * The AWS account is shared with other sites, so everything here is limited to
 * KUZANA: identities on its own domains (SES_DOMAINS, default kuzana.org.zw),
 * configuration sets named kuzana…, and suppressed addresses KUZANA itself has
 * dealt with. Send figures come from KUZANA's own email log, because SES only
 * reports them for the whole account. Never returns the secret key.
 */

export const kuzanaDomains = () =>
  (process.env.SES_DOMAINS || "kuzana.org.zw")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);

/** A domain or address that belongs to KUZANA (kuzana.org.zw, a subdomain, or an address on either). */
export function isKuzanaIdentity(identity: string) {
  const host = identity.toLowerCase().split("@").pop() ?? "";
  return kuzanaDomains().some((d) => host === d || host.endsWith(`.${d}`));
}

export type Section<T> = { ok: true; data: T } | { ok: false; error: string };

async function section<T>(fn: () => Promise<T>): Promise<Section<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    const e = error as { name?: string; message?: string };
    return { ok: false, error: `${e.name ?? "Error"}: ${e.message ?? "request failed"}` };
  }
}

/** Every email address KUZANA holds or has written to, lower-cased. */
async function kuzanaAddresses(candidates: string[]) {
  if (!candidates.length) return new Set<string>();
  const insensitive = candidates.map((e) => ({ email: { equals: e, mode: "insensitive" as const } }));
  const [log, visitors, interest, exhibitors, feedback, stories, enquiries, staff] = await Promise.all([
    db.emailLog.findMany({ where: { OR: candidates.map((e) => ({ to: { equals: e, mode: "insensitive" as const } })) }, select: { to: true } }),
    db.visitor.findMany({ where: { OR: insensitive }, select: { email: true } }),
    db.interestRegistration.findMany({ where: { OR: insensitive }, select: { email: true } }),
    db.exhibitor.findMany({ where: { OR: insensitive }, select: { email: true } }),
    db.feedback.findMany({ where: { OR: insensitive }, select: { email: true } }),
    db.storySubmission.findMany({ where: { OR: insensitive }, select: { email: true } }),
    db.exhibitorEnquiry.findMany({ where: { OR: insensitive }, select: { email: true } }),
    db.user.findMany({ where: { OR: insensitive }, select: { email: true } }),
  ]);
  return new Set(
    [...log.map((r) => r.to), ...[visitors, interest, exhibitors, feedback, stories, enquiries, staff].flat().map((r) => r.email)]
      .filter((e): e is string => !!e)
      .map((e) => e.toLowerCase()),
  );
}

/** Whether a suppressed address is one KUZANA has dealt with (so staff may lift it). */
export async function isKuzanaRecipient(email: string) {
  return (await kuzanaAddresses([email])).has(email.toLowerCase());
}

export type DailyStats = { day: string; sent: number; failed: number };

export async function getSesOverview() {
  if (!sesConfigured()) return null;
  const c = sesClient();
  const keyId = process.env.AWS_ACCESS_KEY_ID ?? "";
  const since = new Date(Date.now() - 14 * 864e5);
  const dayStart = new Date(Date.now() - 864e5);

  const [account, identities, sends, configSets, suppressed] = await Promise.all([
    section(async () => {
      const [a, last24h] = await Promise.all([
        c.send(new GetAccountCommand({})),
        db.emailLog.count({ where: { provider: "ses", status: "SENT", createdAt: { gte: dayStart } } }),
      ]);
      // Account-wide limits and health only: nothing about other sites on the account.
      return {
        productionAccess: !!a.ProductionAccessEnabled,
        sendingEnabled: !!a.SendingEnabled,
        enforcementStatus: a.EnforcementStatus ?? null,
        max24h: a.SendQuota?.Max24HourSend ?? null,
        maxPerSecond: a.SendQuota?.MaxSendRate ?? null,
        kuzanaLast24h: last24h,
        suppressionReasons: a.SuppressionAttributes?.SuppressedReasons ?? [],
      };
    }),
    section(async () => {
      const list = await c.send(new ListEmailIdentitiesCommand({ PageSize: 100 }));
      const mine = (list.EmailIdentities ?? []).filter((i) => i.IdentityName && isKuzanaIdentity(i.IdentityName));
      return Promise.all(
        mine.map(async (i) => {
          const d = await c.send(new GetEmailIdentityCommand({ EmailIdentity: i.IdentityName! })).catch(() => null);
          return {
            name: i.IdentityName ?? "",
            type: i.IdentityType ?? "",
            canSend: !!i.SendingEnabled,
            status: d?.VerificationStatus ?? i.VerificationStatus ?? null,
            dkimStatus: d?.DkimAttributes?.Status ?? null,
            dkimTokens: d?.DkimAttributes?.Tokens ?? [],
            mailFrom: d?.MailFromAttributes?.MailFromDomain ?? null,
            mailFromStatus: d?.MailFromAttributes?.MailFromDomainStatus ?? null,
            configurationSet: d?.ConfigurationSetName ?? null,
          };
        }),
      );
    }),
    section(async () => {
      const rows = await db.emailLog.findMany({
        where: { provider: "ses", createdAt: { gte: since }, status: { in: ["SENT", "FAILED"] } },
        select: { createdAt: true, status: true },
      });
      const days = new Map<string, DailyStats>();
      for (const r of rows) {
        const day = r.createdAt.toISOString().slice(0, 10);
        const d = days.get(day) ?? { day, sent: 0, failed: 0 };
        if (r.status === "SENT") d.sent++;
        else d.failed++;
        days.set(day, d);
      }
      return [...days.values()].sort((a, b) => b.day.localeCompare(a.day));
    }),
    section(async () =>
      ((await c.send(new ListConfigurationSetsCommand({ PageSize: 100 }))).ConfigurationSets ?? []).filter((n) => n.toLowerCase().startsWith("kuzana")),
    ),
    section(async () => {
      const all: { email: string; reason: string; since: Date | null }[] = [];
      let token: string | undefined;
      do {
        const r = await c.send(new ListSuppressedDestinationsCommand({ PageSize: 1000, NextToken: token }));
        for (const s of r.SuppressedDestinationSummaries ?? []) all.push({ email: s.EmailAddress ?? "", reason: s.Reason ?? "", since: s.LastUpdateTime ?? null });
        token = r.NextToken;
      } while (token && all.length < 5000);
      const known = await kuzanaAddresses(all.map((s) => s.email).filter(Boolean));
      return all.filter((s) => known.has(s.email.toLowerCase()));
    }),
  ]);

  return {
    region: process.env.AWS_REGION ?? "",
    keyHint: keyId ? `${keyId.slice(0, 4)}…${keyId.slice(-4)}` : "",
    domains: kuzanaDomains(),
    account,
    identities,
    sends,
    configSets,
    suppressed,
  };
}

export type SesOverview = NonNullable<Awaited<ReturnType<typeof getSesOverview>>>;
