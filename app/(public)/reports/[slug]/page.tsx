import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Download, ExternalLink, MapPin } from "lucide-react";
import { db } from "@/lib/db";
import { fileUrl, formatBytes } from "@/lib/files";
import { PUBLIC_REPORT, reportQr } from "@/lib/reports";
import { siteUrl } from "@/lib/site";
import { formatDate } from "@/lib/time";
import { Markdown } from "@/components/markdown";
import { ReportCover } from "@/components/public/report-cover";
import { ShareButtons } from "@/components/public/share-buttons";
import { PreviewBar } from "@/components/public/preview-bar";
import { isStaffPreview } from "@/lib/preview";
import { ButtonLink, PageHeader, Section, buttonClass, cn } from "@/components/ui";

async function getReport(slug: string, preview = false) {
  return db.report.findFirst({ where: { slug, ...(preview ? {} : PUBLIC_REPORT) }, include: { category: true } });
}

export async function generateMetadata({ params }: PageProps<"/reports/[slug]">): Promise<Metadata> {
  const r = await getReport((await params).slug);
  if (!r) return {};
  const cover = fileUrl(r.coverKey);
  return {
    title: r.title,
    description: r.intro,
    alternates: { canonical: `/reports/${r.slug}` },
    openGraph: {
      type: "article",
      title: r.title,
      description: r.intro,
      publishedTime: r.publishedAt.toISOString(),
      ...(cover && { images: [{ url: cover }] }),
    },
  };
}

export default async function ReportPage({ params, searchParams }: PageProps<"/reports/[slug]">) {
  const r = await getReport((await params).slug, await isStaffPreview(await searchParams));
  if (!r) notFound();
  const [related, qr] = await Promise.all([
    r.categoryId
      ? db.report.findMany({
          where: { publishStatus: "PUBLISHED", categoryId: r.categoryId, id: { not: r.id } },
          orderBy: { publishedAt: "desc" },
          take: 3,
          include: { category: { select: { name: true } } },
        })
      : [],
    r.key ? reportQr(r.code) : null,
  ]);
  const view = fileUrl(r.key);
  const path = `/reports/${r.slug}`;
  // Structured data so search engines know this is a report with a PDF.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Report",
    name: r.title,
    description: r.intro,
    datePublished: r.publishedAt.toISOString(),
    url: siteUrl(path),
    inLanguage: "en-GB",
    publisher: { "@type": "Organization", name: "KUZANA SCEEZ", url: siteUrl("/") },
    ...(r.category && { genre: r.category.name }),
    ...(r.key && { encoding: { "@type": "MediaObject", encodingFormat: "application/pdf", contentUrl: siteUrl(`/r/${r.code}`) } }),
  };

  return (
    <>
      <PreviewBar status={r.publishStatus} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <PageHeader
        back={r.category ? { href: `/reports?category=${r.category.slug}`, label: r.category.name } : { href: "/reports", label: "Reports" }}
        title={r.title}
        intro={r.intro}
      >
        <div className="flex flex-col gap-5">
          <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {r.heldOn && (
              <div className="flex items-center gap-1.5">
                <dt className="sr-only">Held on</dt>
                <CalendarDays className="size-4 text-orange-dark" aria-hidden />
                <dd className="font-semibold text-green-900">Held {formatDate(r.heldOn)}</dd>
              </div>
            )}
            {r.location && (
              <div className="flex items-center gap-1.5">
                <dt className="sr-only">Where</dt>
                <MapPin className="size-4 text-orange-dark" aria-hidden />
                <dd className="font-semibold text-green-900">{r.location}</dd>
              </div>
            )}
            <div>
              <dt className="sr-only">Published</dt>
              <dd className="text-muted">Published {formatDate(r.publishedAt)}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap items-center gap-3">
            {r.key && (
              <ButtonLink href={`/r/${r.code}`} size="lg" prefetch={false}>
                <Download className="size-5" aria-hidden /> Download PDF
                {r.size ? <span className="font-normal opacity-80">{formatBytes(r.size)}</span> : null}
              </ButtonLink>
            )}
            {view && (
              <a href={view} target="_blank" rel="noopener" className={cn(buttonClass("outline", "lg"))}>
                <ExternalLink className="size-5" aria-hidden /> Read in your browser
              </a>
            )}
          </div>
          <ShareButtons title={r.title} path={path} />
        </div>
      </PageHeader>

      <Section>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-14">
          <article className="min-w-0 max-w-[70ch]">
            <h2 className="mb-3 font-heading text-2xl font-extrabold text-green-900">Summary</h2>
            {r.summary.trim() ? <Markdown>{r.summary}</Markdown> : <p className="text-muted">{r.intro}</p>}
          </article>

          <aside className="space-y-6">
            <ReportCover report={r} sizes="272px" className="mx-auto max-w-[13rem] text-base shadow-[var(--shadow-lift)] lg:max-w-none" priority />
            {qr && (
              <div className="flex items-center gap-4 rounded-[var(--radius-card)] border border-line bg-white p-4">
                <div className="w-24 shrink-0" dangerouslySetInnerHTML={{ __html: qr.svg }} />
                <p className="text-sm text-muted">
                  <span className="block font-heading font-bold text-green-900">Get it on your phone</span>
                  Scan to download the PDF.
                </p>
              </div>
            )}
          </aside>
        </div>
      </Section>

      {related.length > 0 && r.category && (
        <section className="border-t border-line bg-white">
          <Section>
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-heading text-2xl font-extrabold text-green-900">More {r.category.name.toLowerCase()}</h2>
              <Link href={`/reports?category=${r.category.slug}`} className="text-sm font-semibold text-green-800 underline underline-offset-2">
                See all
              </Link>
            </div>
            <ul className="grid gap-5 sm:grid-cols-3">
              {related.map((x) => (
                <li key={x.id} className="group relative">
                  <ReportCover
                    report={x}
                    sizes="(min-width: 640px) 30vw, 90vw"
                    className="text-sm transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover:-translate-y-1"
                  />
                  <h3 className="mt-3 font-heading leading-snug font-bold text-balance text-ink">
                    <Link href={`/reports/${x.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none group-hover:text-green-800">
                      {x.title}
                    </Link>
                  </h3>
                  <p className="mt-0.5 text-xs text-muted">{formatDate(x.heldOn ?? x.publishedAt)}</p>
                </li>
              ))}
            </ul>
          </Section>
        </section>
      )}
    </>
  );
}
