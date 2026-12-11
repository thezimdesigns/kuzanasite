import Link from "next/link";
import { ArrowUpRight, BadgeCheck, ChevronRight, Mail, MapPin, Phone } from "lucide-react";
import { getFooter } from "@/lib/site-settings";
import { navIcon } from "@/lib/nav-icons";
import { SocialLinks } from "@/components/public/social-links";

const LEGAL = [
  { href: "/legal/privacy", label: "Privacy" },
  { href: "/legal/terms", label: "Terms" },
  { href: "/legal/cookies", label: "Cookies" },
  { href: "/contact", label: "Contact" },
];

/** Footer content is managed in Admin → Footer. */
export async function SiteFooter() {
  const { settings: s, columns } = await getFooter();

  return (
    <footer className="bg-green-950 pb-20 text-white/85 lg:pb-0">
      <div className="mx-auto grid max-w-6xl gap-x-8 gap-y-10 px-4 py-12 sm:grid-cols-3 sm:px-6 lg:grid-cols-[1.35fr_1fr_1fr_1fr]">
        <div className="sm:col-span-3 lg:col-span-1">
          <Link href="/" aria-label="KUZANA SCEEZ home" className="inline-block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/kuzana-sceez-white.png"
              alt="KUZANA SCEEZ: Sport Creative Economy Expo of Zimbabwe"
              width={828}
              height={303}
              loading="lazy"
              className="h-16 w-auto sm:h-[4.5rem]"
            />
          </Link>
          {s["footer.tagline"] && <p className="mt-2 max-w-xs text-sm">{s["footer.tagline"]}</p>}
          {s["footer.memberName"] && (
            // A membership seal: reads as a credential, not a link.
            <a
              href={s["footer.memberUrl"] || "https://www.zncc.co.zw/"}
              target="_blank"
              rel="noopener"
              className="group mt-5 flex max-w-xs items-center gap-3 rounded-[var(--radius-card)] border border-gold-light/35 bg-white/[0.06] p-3 pr-4 transition-[background-color,border-color] duration-200 hover:border-gold-light hover:bg-white/10"
            >
              <span className="relative grid size-12 shrink-0 place-items-center rounded-full bg-gold-light text-green-950 shadow-[inset_0_0_0_3px_rgb(0_0_0/0.08)]">
                <BadgeCheck className="size-6" strokeWidth={2.25} aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-[0.7rem] font-semibold tracking-[0.06em] text-gold-light uppercase">Proud member of</span>
                <span className="mt-0.5 block font-heading text-sm leading-snug font-bold text-balance text-white">
                  {s["footer.memberName"]}
                  {s["footer.memberShort"] && <span className="font-semibold text-white/70"> ({s["footer.memberShort"]})</span>}
                </span>
                <span className="sr-only">, opens in a new tab</span>
              </span>
              <ArrowUpRight
                className="ml-auto size-4 shrink-0 self-start text-gold-light transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden
              />
            </a>
          )}
          <ul className="mt-4 space-y-2 text-sm">
            {s["footer.location"] && (
              <li className="flex items-center gap-2">
                <MapPin className="size-4 shrink-0 text-gold-light" aria-hidden /> {s["footer.location"]}
              </li>
            )}
            {s["footer.email"] && (
              <li className="flex items-center gap-2">
                <Mail className="size-4 shrink-0 text-gold-light" aria-hidden />
                <a href={`mailto:${s["footer.email"]}`} className="break-all transition-colors hover:text-white">
                  {s["footer.email"]}
                </a>
              </li>
            )}
            {s["footer.phone"] && (
              <li className="flex items-center gap-2">
                <Phone className="size-4 shrink-0 text-gold-light" aria-hidden />
                <a href={`tel:${s["footer.phone"].replace(/\s/g, "")}`} className="transition-colors hover:text-white">
                  {s["footer.phone"]}
                </a>
              </li>
            )}
          </ul>
          <SocialLinks
            name="KUZANA SCEEZ"
            className="mt-5"
            urls={{
              facebook: s["footer.facebook"],
              instagram: s["footer.instagram"],
              youtube: s["footer.youtube"],
              linkedin: s["footer.linkedin"],
              x: s["footer.x"],
            }}
          />
        </div>
        <FooterLinks title={s["footer.col1Title"]} links={columns[0]} />
        <FooterLinks title={s["footer.col2Title"]} links={columns[1]} />
        <FooterLinks title={s["footer.col3Title"]} links={columns[2]} />
      </div>
      <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-white/70">
        © {new Date().getFullYear()} KUZANA SCEEZ. All rights reserved.{" "}
        {LEGAL.map((l, i) => (
          <span key={l.href}>
            {i > 0 && (
              <span className="mx-1.5 text-white/30" aria-hidden>
                ·
              </span>
            )}
            <Link href={l.href} className="underline decoration-white/30 underline-offset-2 transition-colors hover:text-white hover:decoration-gold-light">
              {l.label}
            </Link>
          </span>
        ))}
        <span className="mx-2 text-white/30" aria-hidden>
          |
        </span>
        Website by{" "}
        <a
          href="https://www.nhimbe.org"
          target="_blank"
          rel="noopener"
          className="font-semibold text-white underline decoration-white/30 underline-offset-2 transition-colors hover:decoration-gold-light"
        >
          Nhimbe Trust
        </a>
        <span className="mx-2 text-white/30" aria-hidden>
          |
        </span>
        Technology Partner{" "}
        <a
          href="https://www.edwinhgraphics.com"
          target="_blank"
          rel="noopener"
          className="font-semibold text-white underline decoration-white/30 underline-offset-2 transition-colors hover:decoration-gold-light"
        >
          EDWIN.H
        </a>
      </div>
    </footer>
  );
}

function FooterLinks({ title, links }: { title: string; links: { id: string; label: string; href: string; newTab: boolean }[] }) {
  if (!links.length) return null;
  return (
    <div>
      <div className="font-heading font-bold text-white">{title}</div>
      <ul className="mt-3 space-y-2 text-sm">
        {links.map((l) => {
          // The page's own icon where the site has one; a chevron for outside links.
          const Icon = navIcon(l.href);
          const bullet = Icon ? (
            <Icon className="size-4 shrink-0 text-gold-light" strokeWidth={1.75} aria-hidden />
          ) : (
            <ChevronRight className="size-3.5 shrink-0 text-gold-light transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
          );
          const external = /^https?:\/\//.test(l.href) || l.href.startsWith("mailto:") || l.href.startsWith("tel:");
          const props = l.newTab ? { target: "_blank", rel: "noopener" } : {};
          return (
            <li key={l.id}>
              {external ? (
                <a href={l.href} className="group inline-flex items-center gap-1.5 transition-colors hover:text-white" {...props}>
                  {bullet}
                  {l.label}
                </a>
              ) : (
                <Link href={l.href} className="group inline-flex items-center gap-1.5 transition-colors hover:text-white" {...props}>
                  {bullet}
                  {l.label}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
