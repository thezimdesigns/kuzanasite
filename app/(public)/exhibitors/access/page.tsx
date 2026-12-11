import type { Metadata } from "next";
import { Inbox, PencilLine, ShieldCheck } from "lucide-react";
import { getFooter } from "@/lib/site-settings";
import { ExhibitorAccessForm } from "@/components/public/exhibitor-access-form";
import { Card, PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = {
  title: "Edit your exhibitor profile",
  description: "Exhibitors at KUZANA SCEEZ can get a link by email to update their profile, logo and stand photos.",
  robots: { index: false, follow: true },
};

const STEPS = [
  { icon: Inbox, title: "We email you a link", text: "It goes only to the address on your exhibitor profile, and works for 14 days. No password needed." },
  { icon: PencilLine, title: "Update your profile", text: "Change your details, description and social links, and add your logo and stand photos." },
  { icon: ShieldCheck, title: "The team checks it", text: "Changes are recorded and reviewed before they show on the website." },
];

export default async function ExhibitorAccessPage() {
  const contact = (await getFooter()).settings["footer.email"];
  return (
    <>
      <PageHeader
        title="Edit your exhibitor profile"
        intro="Enter the email you registered with and we'll send you a link to update your profile."
        back={{ href: "/exhibitors", label: "Exhibitors" }}
      />
      <Section className="grid max-w-5xl gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-14">
        <Card className="self-start p-6 sm:p-8">
          <ExhibitorAccessForm />
        </Card>
        <div>
          <h2 className="font-heading text-lg font-bold text-green-900">What happens next</h2>
          <ol className="mt-4 space-y-5">
            {STEPS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="grid grid-cols-[2.5rem_1fr] gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-green-100 text-green-800">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="font-semibold text-ink">{title}</p>
                  <p className="mt-0.5 text-sm text-pretty text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-8 border-t border-line pt-5 text-sm text-pretty text-muted">
            No email on your profile, or it has changed?{" "}
            {contact ? (
              <>
                Write to{" "}
                <a href={`mailto:${contact}`} className="font-semibold text-green-800 underline underline-offset-2">
                  {contact}
                </a>{" "}
                and the team will send you a link.
              </>
            ) : (
              "Contact the KUZANA team and they will send you a link."
            )}
          </p>
        </div>
      </Section>
    </>
  );
}
