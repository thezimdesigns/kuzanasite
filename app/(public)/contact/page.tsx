import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CircleHelp, Mail, MapPin, MessageSquare, Newspaper, Phone, Store } from "lucide-react";
import { contactReasons } from "@/lib/contact";
import { getFooter } from "@/lib/site-settings";
import { ContactForm } from "@/components/public/contact-form";
import { PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = {
  title: "Contact us",
  description: "Write to the KUZANA SCEEZ team about exhibiting, partnerships, the programme, media, the website or your personal data.",
};

/** Places that answer common questions faster than a message. */
const SHORTCUTS = [
  { href: "/exhibitors/access", label: "Edit your exhibitor profile", hint: "Get a sign-in link by email", icon: Store },
  { href: "/feedback", label: "Feedback, lost and found", hint: "About your visit to the expo", icon: MessageSquare },
  { href: "/media", label: "Media centre", hint: "Speeches, press releases and kits", icon: Newspaper },
  { href: "/plan-your-visit", label: "Plan your visit", hint: "Tickets, parking, getting there", icon: CircleHelp },
];

export default async function ContactPage({ searchParams }: PageProps<"/contact">) {
  const sp = await searchParams;
  const [reasons, { settings: s }] = await Promise.all([contactReasons(), getFooter()]);
  const direct = [
    s["footer.email"] && { icon: Mail, label: s["footer.email"], href: `mailto:${s["footer.email"]}` },
    s["footer.phone"] && { icon: Phone, label: s["footer.phone"], href: `tel:${s["footer.phone"].replace(/\s/g, "")}` },
    s["footer.location"] && { icon: MapPin, label: s["footer.location"], href: null },
  ].filter(Boolean) as { icon: typeof Mail; label: string; href: string | null }[];

  return (
    <>
      <PageHeader title="Contact us" intro="Choose what your message is about and it goes straight to the team that handles it. We reply by email." />
      <Section>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-14">
          <ContactForm reasons={reasons} initialReason={typeof sp.reason === "string" ? sp.reason : undefined} />

          <aside className="space-y-8 lg:pt-1">
            {direct.length > 0 && (
              <div>
                <h2 className="font-heading text-lg font-bold text-green-900">Other ways to reach us</h2>
                <ul className="mt-3 space-y-2.5 text-sm">
                  {direct.map((d) => (
                    <li key={d.label} className="flex items-start gap-2.5">
                      <d.icon className="mt-0.5 size-4 shrink-0 text-orange-dark" aria-hidden />
                      {d.href ? (
                        <a href={d.href} className="break-all text-ink underline decoration-line underline-offset-2 hover:decoration-green-800">
                          {d.label}
                        </a>
                      ) : (
                        <span>{d.label}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              <h2 className="font-heading text-lg font-bold text-green-900">You may find it faster here</h2>
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {SHORTCUTS.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="group flex items-center gap-3 py-3">
                      <l.icon className="size-[1.15rem] shrink-0 text-green-800" strokeWidth={1.75} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block font-heading text-sm font-semibold text-ink group-hover:text-green-900">{l.label}</span>
                        <span className="block text-xs text-muted">{l.hint}</span>
                      </span>
                      <ArrowRight
                        className="size-4 shrink-0 text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-green-900"
                        aria-hidden
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <p className="text-xs leading-relaxed text-muted">
              Messages are kept so the team can follow them up. Read how we handle your details in the{" "}
              <Link href="/legal/privacy" className="font-semibold text-green-800 underline underline-offset-2">
                privacy policy
              </Link>
              .
            </p>
          </aside>
        </div>
      </Section>
    </>
  );
}
