import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Link2, Mail, Printer } from "lucide-react";
import { LEGAL_PAGES, parseLegal, type LegalSlug } from "@/lib/legal";
import { navIcon } from "@/lib/nav-icons";
import { formatDate } from "@/lib/time";
import { Markdown } from "@/components/markdown";
import { LegalContents } from "@/components/public/legal-contents";
import { PrintButton } from "@/components/public/print-button";
import { getPage } from "@/components/public/cms-page";
import { Section, cn } from "@/components/ui";

/** Privacy, terms and cookies: one reading layout with contents, anchors and links between the three. */
export async function LegalPage({ slug }: { slug: LegalSlug }) {
  const page = await getPage(slug);
  if (!page) notFound();
  const { summary, version, effective, sections } = parseLegal(page.body);

  return (
    <>
      <header className="border-b border-line bg-ivory-pattern">
        <div className="mx-auto max-w-6xl px-4 pt-8 pb-6 sm:px-6 sm:pt-12">
          <nav aria-label="Legal pages" className="mb-6 flex flex-wrap gap-1.5 print:hidden">
            {LEGAL_PAGES.map((p) => {
              const Icon = navIcon(p.href);
              const on = p.slug === slug;
              return (
                <Link
                  key={p.slug}
                  href={p.href}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-1.5 text-sm font-semibold transition-colors",
                    on ? "border-green-900 bg-green-900 text-white" : "border-line bg-white text-green-900 hover:border-green-800",
                  )}
                >
                  {Icon && <Icon className="size-4" strokeWidth={1.75} aria-hidden />}
                  {p.label}
                </Link>
              );
            })}
          </nav>
          <h1 className="font-heading text-3xl font-extrabold tracking-tight text-green-900 sm:text-4xl">{page.title}</h1>
          {page.summary && <p className="mt-2 max-w-[62ch] text-lg text-ink/80">{page.summary}</p>}
          <p className="mt-4 text-sm text-muted">
            {version && <>Version {version}. </>}
            {effective && <>In effect from {effective}. </>}
            Last updated {formatDate(page.updatedAt)}.
          </p>
        </div>
      </header>

      <Section className="max-w-6xl">
        <div className="grid gap-8 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-12">
          {sections.length > 0 && (
            <aside className="print:hidden">
              <details className="rounded-[var(--radius-card)] border border-line bg-white p-3 lg:hidden">
                <summary className="cursor-pointer font-heading font-semibold text-green-900">Contents</summary>
                <ol className="mt-2 space-y-1 text-sm">
                  {sections.map((s, i) => (
                    <li key={s.id}>
                      <a href={`#${s.id}`} className="text-green-800 underline-offset-2 hover:underline">
                        {i + 1}. {s.title}
                      </a>
                    </li>
                  ))}
                </ol>
              </details>
              <div className="sticky top-24 hidden max-h-[calc(100dvh-8rem)] overflow-y-auto lg:block">
                <p className="mb-2 px-2 font-heading font-bold text-green-900">Contents</p>
                <LegalContents sections={sections.map(({ id, title }) => ({ id, title }))} />
                <PrintButton className="mt-4 ml-2 inline-flex items-center gap-1.5 text-sm font-semibold text-green-800 hover:underline">
                  <Printer className="size-4" aria-hidden /> Print or save as PDF
                </PrintButton>
              </div>
            </aside>
          )}

          <article className="min-w-0 max-w-[72ch]">
            {summary && (
              <div className="mb-10 rounded-[var(--radius-card)] border border-green-800/25 bg-green-100/60 p-5">
                <h2 className="mb-2 font-heading text-lg font-bold text-green-900">The short version</h2>
                <Markdown>{summary}</Markdown>
              </div>
            )}
            {sections.map((s, i) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-28 border-t border-line pt-6 pb-2 first:border-t-0 first:pt-0">
                <h2 id={`${s.id}-h`} className="group flex items-baseline gap-2 font-heading text-xl font-extrabold text-green-900">
                  <span className="tabular-nums text-orange-dark">{i + 1}.</span>
                  <span>{s.title}</span>
                  <a
                    href={`#${s.id}`}
                    className="self-center text-muted opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 print:hidden"
                    aria-label={`Link to ${s.title}`}
                  >
                    <Link2 className="size-4" aria-hidden />
                  </a>
                </h2>
                <div className="legal-body mt-2">
                  <Markdown>{s.body}</Markdown>
                </div>
              </section>
            ))}

            <div className="mt-10 grid gap-4 rounded-[var(--radius-card)] border border-line bg-white p-5 sm:grid-cols-[1fr_auto] sm:items-center print:hidden">
              <div>
                <h2 className="font-heading text-lg font-bold text-green-900">Questions about this page?</h2>
                <p className="text-sm text-muted">Write to us and choose &ldquo;Privacy and your data&rdquo;. We reply by email.</p>
              </div>
              <Link
                href="/contact?reason=privacy"
                className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] bg-green-900 px-4 py-2.5 font-semibold whitespace-nowrap text-white transition-colors hover:bg-green-800"
              >
                <Mail className="size-4" aria-hidden /> Contact us <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </article>
        </div>
      </Section>
    </>
  );
}
