import type { Metadata } from "next";
import Image from "next/image";
import { CalendarDays, Download, FileDown, LockKeyhole, MapPin } from "lucide-react";
import { db } from "@/lib/db";
import { fileUrl, formatBytes } from "@/lib/files";
import { maskEmail } from "@/lib/access-core";
import { DOCUMENT_TYPE_LABELS } from "@/lib/options";
import { hasVisit, pruneAccessLog, recordOpen, resolveShareLink } from "@/lib/share-links";
import { formatDate } from "@/lib/time";
import { Markdown, storyImageOrder } from "@/components/markdown";
import { StoryLightbox, type LightboxItem } from "@/components/public/lightbox";
import { ReportCover } from "@/components/public/report-cover";
import { ShareCode } from "@/components/public/share-code";
import { Section } from "@/components/ui";

export const metadata: Metadata = { title: "Private link", robots: { index: false, follow: false } };

/** Statuses a private link may show. Archived items are withdrawn. */
const SHAREABLE = { publishStatus: { in: ["DRAFT", "PRIVATE", "PUBLISHED"] as ("DRAFT" | "PRIVATE" | "PUBLISHED")[] } };

/** A private link: the code step first, then the item, with a banner saying it is private. */
export default async function SharedPage({ params }: PageProps<"/s/[token]">) {
  const { token } = await params;
  const { link } = await resolveShareLink(token);
  if (!link) return <Gone />;
  if (!(await hasVisit(link.id))) {
    return (
      <div className="bg-ivory-pattern px-4 py-14 sm:py-20">
        <ShareCode token={token} masked={maskEmail(link.recipientEmail)} />
      </div>
    );
  }
  await recordOpen(link.id);
  // Old access records are also trimmed here, so a quiet site still forgets on time.
  void pruneAccessLog().catch(() => {});
  const fileHref = `/s/${token}/file`;
  const body =
    link.target === "REPORT"
      ? await ReportView({ id: link.targetId, fileHref })
      : link.target === "DOCUMENT"
        ? await DocumentView({ id: link.targetId, fileHref })
        : await NewsView({ id: link.targetId, fileHref });
  if (!body) return <Gone />;
  return (
    <>
      <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 bg-green-950 px-4 py-2.5 text-center text-sm font-semibold text-gold-light">
        <LockKeyhole className="size-4 shrink-0" aria-hidden />
        Private: shared with {link.recipientName}. Please do not forward or publish it.
      </p>
      {body}
    </>
  );
}

function Gone() {
  return (
    <div className="bg-ivory-pattern px-4 py-20">
      <div className="mx-auto max-w-md text-center">
        <h1 className="text-3xl font-extrabold tracking-[-0.02em] text-balance text-green-900">This link has expired or was withdrawn</h1>
        <p className="mt-3 text-muted">Ask the person who sent it to you for a new one.</p>
      </div>
    </div>
  );
}

function Header({ title, intro, children }: { title: string; intro?: string | null; children?: React.ReactNode }) {
  return (
    <header className="border-b border-line bg-ivory-pattern">
      <div className="mx-auto max-w-6xl px-4 pt-8 pb-8 sm:px-6 sm:pt-12 sm:pb-12">
        <h1 className="text-[2rem] leading-[1.05] font-extrabold tracking-[-0.025em] text-balance text-green-900 sm:text-5xl">{title}</h1>
        {intro && <p className="mt-3 max-w-2xl text-pretty text-muted sm:text-lg">{intro}</p>}
        {children && <div className="mt-6">{children}</div>}
      </div>
    </header>
  );
}

function DownloadButton({ href, label, size }: { href: string; label: string; size: number | null }) {
  return (
    <a
      href={href}
      className="inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-green-900 px-5 py-3 font-heading font-bold text-white transition-[background-color,transform] hover:bg-green-800 active:scale-[0.98]"
    >
      <Download className="size-5" aria-hidden /> {label}
      {size ? <span className="font-normal text-white/75">{formatBytes(size)}</span> : null}
    </a>
  );
}

async function ReportView({ id, fileHref }: { id: string; fileHref: string }) {
  const r = await db.report.findFirst({ where: { id, ...SHAREABLE }, include: { category: true } });
  if (!r) return null;
  return (
    <>
      <Header title={r.title} intro={r.intro}>
        <div className="flex flex-col gap-5">
          <p className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {r.heldOn && (
              <span className="flex items-center gap-1.5 font-semibold text-green-900">
                <CalendarDays className="size-4 text-orange-dark" aria-hidden /> Held {formatDate(r.heldOn)}
              </span>
            )}
            {r.location && (
              <span className="flex items-center gap-1.5 font-semibold text-green-900">
                <MapPin className="size-4 text-orange-dark" aria-hidden /> {r.location}
              </span>
            )}
            {r.category && <span className="text-muted">{r.category.name}</span>}
          </p>
          {r.key ? (
            <div>
              <DownloadButton href={fileHref} label="Download PDF" size={r.size} />
            </div>
          ) : (
            <p className="text-sm text-muted">The PDF has not been added yet.</p>
          )}
        </div>
      </Header>
      <Section>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-14">
          <article className="max-w-[70ch] min-w-0">
            <h2 className="mb-3 font-heading text-2xl font-extrabold text-green-900">Summary</h2>
            {r.summary.trim() ? <Markdown>{r.summary}</Markdown> : <p className="text-muted">{r.intro}</p>}
          </article>
          <aside>
            <ReportCover report={r} sizes="272px" className="mx-auto max-w-[13rem] text-base shadow-[var(--shadow-lift)] lg:max-w-none" />
          </aside>
        </div>
      </Section>
    </>
  );
}

async function DocumentView({ id, fileHref }: { id: string; fileHref: string }) {
  const d = await db.document.findFirst({ where: { id, ...SHAREABLE } });
  if (!d) return null;
  const meta = [DOCUMENT_TYPE_LABELS[d.type], d.date && formatDate(d.date), d.author].filter(Boolean).join(", ");
  return (
    <>
      <Header title={d.title} intro={d.description}>
        <div className="flex flex-col gap-4">
          {meta && <p className="text-sm text-muted">{meta}</p>}
          {d.key && (
            <div>
              <DownloadButton href={fileHref} label="Download the document" size={d.size} />
            </div>
          )}
        </div>
      </Header>
      {d.body && (
        <Section>
          <div className="max-w-[70ch]">
            <Markdown>{d.body}</Markdown>
          </div>
        </Section>
      )}
    </>
  );
}

async function NewsView({ id, fileHref }: { id: string; fileHref: string }) {
  const p = await db.newsPost.findFirst({ where: { id, ...SHAREABLE }, include: { images: { orderBy: { number: "asc" } } } });
  if (!p) return null;
  const cover = fileUrl(p.coverKey);
  const lightbox: LightboxItem[] = [
    ...(cover ? [{ src: cover, alt: p.coverAlt ?? "", caption: p.coverCaption, credit: p.coverCredit, creditUrl: p.coverCreditUrl }] : []),
    ...storyImageOrder(p.body, p.images).map((i) => ({
      src: fileUrl(i.key)!,
      alt: i.alt ?? i.caption ?? "",
      caption: i.caption,
      credit: i.credit,
      creditUrl: i.creditUrl,
    })),
  ];
  return (
    <article>
      <Header title={p.title} intro={p.excerpt}>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          <span className="font-semibold text-green-900">{formatDate(p.publishedAt)}</span>
          {p.author && <span>{p.author}</span>}
        </p>
      </Header>
      <StoryLightbox items={lightbox}>
        {cover && (
          <div className="mx-auto mt-8 max-w-6xl px-4 sm:px-6">
            <figure>
              <div className="relative aspect-[16/9] overflow-hidden rounded-[var(--radius-card)] bg-cream-dark">
                <button type="button" data-lightbox={0} className="absolute inset-0 cursor-zoom-in" aria-label="View the cover photo full size">
                  <Image src={cover} alt={p.coverAlt ?? ""} fill priority sizes="(min-width: 1024px) 1024px, 100vw" className="object-cover" />
                </button>
              </div>
              {p.coverCaption && <figcaption className="mt-2 text-sm leading-snug text-muted">{p.coverCaption}</figcaption>}
            </figure>
          </div>
        )}
        <Section>
          <div className="max-w-[72ch] text-[1.0625rem] leading-relaxed">
            <Markdown images={p.images} lightboxStart={cover ? 1 : 0}>
              {p.body}
            </Markdown>
          </div>
          {p.pdfKey && (
            <a
              href={fileHref}
              className="mt-10 flex max-w-xl items-center gap-4 rounded-[var(--radius-card)] bg-green-900 p-5 text-white transition-colors hover:bg-green-800"
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-[var(--radius-control)] bg-white/10">
                <FileDown className="size-6 text-orange-bright" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block font-heading text-lg font-bold">Download the PDF</span>
                {p.pdfSize ? <span className="block text-sm text-white/75">{formatBytes(p.pdfSize)}</span> : null}
              </span>
            </a>
          )}
        </Section>
      </StoryLightbox>
    </article>
  );
}
