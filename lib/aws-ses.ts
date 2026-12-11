import "server-only";
import { GetSendStatisticsCommand, SESClient } from "@aws-sdk/client-ses";
import {
  GetAccountCommand,
  GetEmailIdentityCommand,
  ListConfigurationSetsCommand,
  ListContactListsCommand,
  ListDedicatedIpPoolsCommand,
  ListEmailIdentitiesCommand,
  ListEmailTemplatesCommand,
  ListSuppressedDestinationsCommand,
} from "@aws-sdk/client-sesv2";
import { sesClient, sesConfigured } from "@/lib/email/send";

/**
 * What the SES key can see, for admin → Email → AWS. Each section loads on
 * its own, so one denied permission or AWS error only blanks that section.
 * Never returns the secret key.
 */

export type Section<T> = { ok: true; data: T } | { ok: false; error: string };

async function section<T>(fn: () => Promise<T>): Promise<Section<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    const e = error as { name?: string; message?: string };
    return { ok: false, error: `${e.name ?? "Error"}: ${e.message ?? "request failed"}` };
  }
}

let v1: SESClient | null = null;
const sesV1 = () => (v1 ??= new SESClient({ region: process.env.AWS_REGION }));

export type DailyStats = { day: string; attempts: number; bounces: number; complaints: number; rejects: number };

export async function getSesOverview() {
  if (!sesConfigured()) return null;
  const c = sesClient();
  const keyId = process.env.AWS_ACCESS_KEY_ID ?? "";

  const [account, identities, stats, configSets, suppressed, templates, contactLists, ipPools] = await Promise.all([
    section(async () => {
      const a = await c.send(new GetAccountCommand({}));
      return {
        productionAccess: !!a.ProductionAccessEnabled,
        sendingEnabled: !!a.SendingEnabled,
        enforcementStatus: a.EnforcementStatus ?? null,
        max24h: a.SendQuota?.Max24HourSend ?? null,
        maxPerSecond: a.SendQuota?.MaxSendRate ?? null,
        sentLast24h: a.SendQuota?.SentLast24Hours ?? null,
        suppressionReasons: a.SuppressionAttributes?.SuppressedReasons ?? [],
        dedicatedIpWarmup: !!a.DedicatedIpAutoWarmupEnabled,
        details: a.Details
          ? {
              mailType: a.Details.MailType ?? null,
              website: a.Details.WebsiteURL ?? null,
              useCase: a.Details.UseCaseDescription ?? null,
              reviewStatus: a.Details.ReviewDetails?.Status ?? null,
              caseId: a.Details.ReviewDetails?.CaseId ?? null,
            }
          : null,
      };
    }),
    section(async () => {
      const list = await c.send(new ListEmailIdentitiesCommand({ PageSize: 100 }));
      return Promise.all(
        (list.EmailIdentities ?? []).map(async (i) => {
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
      const r = await sesV1().send(new GetSendStatisticsCommand({}));
      const days = new Map<string, DailyStats>();
      for (const p of r.SendDataPoints ?? []) {
        const day = (p.Timestamp ?? new Date()).toISOString().slice(0, 10);
        const d = days.get(day) ?? { day, attempts: 0, bounces: 0, complaints: 0, rejects: 0 };
        d.attempts += p.DeliveryAttempts ?? 0;
        d.bounces += p.Bounces ?? 0;
        d.complaints += p.Complaints ?? 0;
        d.rejects += p.Rejects ?? 0;
        days.set(day, d);
      }
      return [...days.values()].sort((a, b) => b.day.localeCompare(a.day));
    }),
    section(async () => (await c.send(new ListConfigurationSetsCommand({ PageSize: 100 }))).ConfigurationSets ?? []),
    section(async () =>
      ((await c.send(new ListSuppressedDestinationsCommand({ PageSize: 100 }))).SuppressedDestinationSummaries ?? []).map((s) => ({
        email: s.EmailAddress ?? "",
        reason: s.Reason ?? "",
        since: s.LastUpdateTime ?? null,
      })),
    ),
    section(async () =>
      ((await c.send(new ListEmailTemplatesCommand({ PageSize: 100 }))).TemplatesMetadata ?? []).map((t) => ({
        name: t.TemplateName ?? "",
        created: t.CreatedTimestamp ?? null,
      })),
    ),
    section(async () => ((await c.send(new ListContactListsCommand({ PageSize: 100 }))).ContactLists ?? []).map((l) => l.ContactListName ?? "")),
    section(async () => (await c.send(new ListDedicatedIpPoolsCommand({ PageSize: 100 }))).DedicatedIpPools ?? []),
  ]);

  return {
    region: process.env.AWS_REGION ?? "",
    keyHint: keyId ? `${keyId.slice(0, 4)}…${keyId.slice(-4)}` : "",
    account,
    identities,
    stats,
    configSets,
    suppressed,
    templates,
    contactLists,
    ipPools,
  };
}

export type SesOverview = NonNullable<Awaited<ReturnType<typeof getSesOverview>>>;
