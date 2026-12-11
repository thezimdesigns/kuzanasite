import type { Metadata } from "next";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { db } from "@/lib/db";
import { getSiteState } from "@/lib/edition";
import { fileUrl } from "@/lib/files";
import { PartnerTier } from "@/lib/generated/prisma/enums";
import { PARTNER_TIER_LABELS } from "@/lib/options";
import { CONTACT_EMAIL } from "@/lib/site";
import { SocialLinks } from "@/components/public/social-links";
import { cn, EmptyState, PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = {
  title: "Partners & sponsors",
  description: "The convenor, host, technical partner, partners and sponsors behind KUZANA SCEEZ.",
};

const LEAD: PartnerTier[] = ["CONVENOR", "HOST", "TECHNICAL_PARTNER"];
const REST: { tier: PartnerTier; title: string }[] = [
  { tier: "PARTNER", title: "Partners" },
  { tier: "SPONSOR", title: "Sponsors" },
  { tier: "MEDIA", title: "Media partners" },
  { tier: "SUPPORTER", title: "Supporters" },
];

type Partner = Awaited<ReturnType<typeof load>>[number];
const load = () =>
  db.partner.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { editions: { select: { id: true, year: true }, orderBy: { year: "asc" } } },
  });

export default async function PartnersPage({ searchParams }: PageProps<"/partners">) {
  const [all, { next }] = await Promise.all([load(), getSiteState()]);
  // Years that have partners of their own, newest first.
  const years = [...new Set(all.flatMap((p) => p.editions.map((e) => e.year)))].sort((a, b) => b - a);
  const asked = Number((await searchParams).year);
  // Default: the coming edition once its partners are announced, otherwise the latest year with partners.
  const year = years.includes(asked) ? asked : next && years.includes(next.year) ? next.year : (years[0] ?? null);
  const partners = year ? all.filter((p) => p.editions.length === 0 || p.editions.some((e) => e.year === year)) : all;
  // Regional and international partners get their own section, unless they convene, host or deliver the expo.
  const isLead = (p: Partner) => LEAD.includes(p.tier);
  const lead = LEAD.flatMap((t) => partners.filter((p) => p.tier === t));
  const local = partners.filter((p) => !isLead(p) && p.reach === "LOCAL");
  const abroad = (["REGIONAL", "INTERNATIONAL"] as const)
    .map((reach) => ({ reach, list: partners.filter((p) => !isLead(p) && p.reach === reach) }))
    .filter((g) => g.list.length);

  return (
    <>
      <PageHeader
        title="Partners & sponsors"
        intro={
          year
            ? `The organisations that convened, hosted and supported KUZANA SCEEZ ${year}.`
            : "KUZANA SCEEZ is convened, hosted and delivered with these organisations."
        }
      >
        {years.length > 1 && (
          <nav aria-label="Choose an edition" className="flex flex-wrap gap-2">
            {years.map((y) => (
              <Link
                key={y}
                href={`/partners?year=${y}`}
                aria-current={y === year ? "page" : undefined}
                className={cn(
                  "rounded-[var(--radius-control)] border px-4 py-2 font-heading font-bold transition-colors",
                  y === year ? "border-green-900 bg-green-900 text-white" : "border-line bg-white text-green-900 hover:border-green-800",
                )}
              >
                {y}
              </Link>
            ))}
          </nav>
        )}
      </PageHeader>
      <Section>
        {partners.length === 0 && <EmptyState>Partners will be announced soon.</EmptyState>}

        {lead.length > 0 && (
          <div className="grid gap-4 md:grid-cols-3">
            {lead.map((p) => (
              <PartnerCard key={p.id} partner={p} lead />
            ))}
          </div>
        )}

        {REST.map(({ tier, title }) => {
          const group = local.filter((p) => p.tier === tier);
          if (!group.length) return null;
          return (
            <section key={tier} className="mt-12">
              <h2 className="mb-4 text-xl font-extrabold text-green-900 sm:text-2xl">{title}</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.map((p) => (
                  <PartnerCard key={p.id} partner={p} />
                ))}
              </div>
            </section>
          );
        })}

        {abroad.length > 0 && (
          <section className="mt-14 rounded-[var(--radius-card)] border border-line bg-cream p-5 sm:p-8" aria-labelledby="partners-abroad">
            <h2 id="partners-abroad" className="text-xl font-extrabold text-green-900 sm:text-2xl">
              Regional &amp; international partners
            </h2>
            <p className="mt-1.5 max-w-2xl text-pretty text-muted">Organisations from across Africa and beyond that work with KUZANA SCEEZ.</p>
            <div className={cn("mt-7 grid gap-8", abroad.length > 1 && "lg:grid-cols-2 lg:gap-12")}>
              {abroad.map(({ reach, list }) => (
                <div key={reach}>
                  <h3 className="border-b border-line pb-2 font-heading text-base font-bold text-green-900">
                    {reach === "REGIONAL" ? "Regional" : "International"}
                    <span className="ml-2 text-sm font-semibold text-muted tabular-nums">{list.length}</span>
                  </h3>
                  <ul className={cn("mt-2", abroad.length === 1 && "sm:grid sm:grid-cols-2 sm:gap-x-8")}>
                    {list.map((p) => (
                      <AbroadRow key={p.id} partner={p} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}

        <p className="mt-14 border-t border-line pt-6 text-sm text-muted">
          Interested in partnering with a future KUZANA edition? Email{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-green-800 underline">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </Section>
    </>
  );
}

function PartnerCard({ partner: p, lead = false }: { partner: Partner; lead?: boolean }) {
  const logo = p.logoUrl ?? fileUrl(p.logoKey);
  const host = p.url ? new URL(p.url).hostname.replace(/^www\./, "") : null;
  return (
    <article className={cn("flex flex-col rounded-[var(--radius-card)] border border-line bg-white", lead ? "p-6" : "p-5")}>
      <div className={cn("relative mb-5", lead ? (p.prominent ? "h-32" : "h-24") : "h-28")}>
        {logo ? (
          <Image src={logo} alt={`${p.name} logo`} fill sizes="320px" className="object-contain object-left" />
        ) : (
          <span className="font-heading text-xl font-bold">{p.name}</span>
        )}
      </div>
      <p className="text-sm font-semibold text-orange-dark">{p.caption ?? PARTNER_TIER_LABELS[p.tier]}</p>
      <h3 className="mt-0.5 font-heading text-lg leading-snug font-bold">{p.name}</h3>
      {p.editions.length > 1 && <p className="mt-1 text-xs font-semibold text-muted tabular-nums">Partner in {p.editions.map((e) => e.year).join(", ")}</p>}
      {p.description && <p className="mt-2 text-sm leading-relaxed text-muted">{p.description}</p>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
        {p.url && host ? (
          <a href={p.url} target="_blank" rel="noopener" className="group inline-flex items-center gap-1 text-sm font-semibold text-green-800">
            {host}
            <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
          </a>
        ) : (
          <span />
        )}
        <SocialLinks
          name={p.name}
          tone="dark"
          size="sm"
          urls={{
            facebook: p.facebook,
            instagram: p.instagram,
            youtube: p.youtube,
            linkedin: p.linkedin,
          }}
        />
      </div>
    </article>
  );
}

/** A compact row: logo, name, country and what they do, linking out when there's a website. */
function AbroadRow({ partner: p }: { partner: Partner }) {
  const logo = p.logoUrl ?? fileUrl(p.logoKey);
  const body = (
    <>
      <span className="relative grid size-16 shrink-0 place-items-center rounded-[var(--radius-control)] border border-line bg-white p-1.5">
        {logo ? (
          <Image src={logo} alt="" fill sizes="64px" className="object-contain p-1.5" />
        ) : (
          <span className="font-heading text-lg font-bold text-green-900" aria-hidden>
            {p.name.slice(0, 1)}
          </span>
        )}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1 font-heading font-bold text-ink">
          <span className="truncate">{p.name}</span>
          {p.url && <ArrowUpRight className="size-4 shrink-0 text-green-800 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />}
        </span>
        <span className="block text-sm text-muted">{[p.country, p.caption ?? PARTNER_TIER_LABELS[p.tier]].filter(Boolean).join(", ")}</span>
      </span>
    </>
  );
  return (
    <li className="border-b border-line/70 last:border-0">
      {p.url ? (
        <a href={p.url} target="_blank" rel="noopener" className="group -mx-2 flex items-center gap-4 rounded-[var(--radius-control)] px-2 py-3 transition-colors hover:bg-white/70">
          {body}
        </a>
      ) : (
        <div className="flex items-center gap-4 py-3">{body}</div>
      )}
    </li>
  );
}
