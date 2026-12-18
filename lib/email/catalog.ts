/**
 * Every email the site sends, so staff can switch each one on or off, choose
 * who gets team alerts and edit the wording of confirmations (admin → Email).
 *
 * Wording uses {placeholders}; each email lists the ones it understands.
 * Safe to import from client components (no server code here).
 */

export type EmailKind =
  | "team.interest"
  | "team.feedback"
  | "team.exhibitor"
  | "team.story"
  | "confirm.interest"
  | "confirm.story"
  | "confirm.enquiry"
  | "exhibitor.enquiries"
  | "exhibitor.access"
  | "team.contact"
  | "confirm.contact"
  | "broadcast"
  | "share.link"
  | "share.code"
  | "test";

export type EmailDef = {
  kind: EmailKind;
  label: string;
  /** Who receives it. */
  audience: "team" | "sender" | "exhibitor" | "subscribers" | "staff";
  description: string;
  /** Staff can edit subject, heading, message and button label. */
  editable?: boolean;
  /** Staff can choose the recipients (team alerts). */
  recipients?: boolean;
  /** Staff can switch it off. */
  toggle?: boolean;
  placeholders?: Record<string, string>;
  defaults?: { subject: string; title: string; body: string; ctaLabel?: string };
};

export const EMAILS: EmailDef[] = [
  {
    kind: "team.interest",
    label: "New interest registration",
    audience: "team",
    description: "Sent to the team when someone registers interest on Take part. Replies go to the person.",
    recipients: true,
    toggle: true,
  },
  {
    kind: "team.feedback",
    label: "New feedback",
    audience: "team",
    description: "Sent to the team when someone sends feedback.",
    recipients: true,
    toggle: true,
  },
  {
    kind: "team.exhibitor",
    label: "New exhibitor to review",
    audience: "team",
    description: "Sent to the team when an exhibitor registers a stand.",
    recipients: true,
    toggle: true,
  },
  {
    kind: "team.story",
    label: "New story shared",
    audience: "team",
    description: "Sent to the team when someone shares their KUZANA story.",
    recipients: true,
    toggle: true,
  },
  {
    kind: "confirm.interest",
    label: "Thank you for registering interest",
    audience: "sender",
    description: "Sent to the person who registered interest, when they gave an email.",
    editable: true,
    toggle: true,
    placeholders: {
      name: "Their name",
      edition: "Edition name, e.g. KUZANA SCEEZ 2027",
      interest: "What they want to take part as, with a or an (e.g. an exhibitor)",
    },
    defaults: {
      subject: "Thanks for your interest in {edition}",
      title: "We've got your details",
      body: "Hello {name},\n\nThank you for registering your interest in taking part in {edition} as {interest}. We'll be in touch as plans take shape and when applications open.\n\nThe KUZANA team",
      ctaLabel: "See ways to take part",
    },
  },
  {
    kind: "confirm.story",
    label: "Thank you for your story",
    audience: "sender",
    description: "Sent to the person who shared a story, when they gave an email.",
    editable: true,
    toggle: true,
    placeholders: { name: "Their name" },
    defaults: {
      subject: "Thank you for sharing your KUZANA story",
      title: "Thank you for your story",
      body: "Hello {name},\n\nThank you for telling us what came out of KUZANA. The team reads every story, and we'll be in touch before featuring yours.\n\nThe KUZANA team",
      ctaLabel: "Read the stories",
    },
  },
  {
    kind: "confirm.enquiry",
    label: "Your enquiry to an exhibitor",
    audience: "sender",
    description: "Sent to a visitor who sends an enquiry to an exhibitor.",
    editable: true,
    toggle: true,
    placeholders: { name: "Their name", exhibitor: "Exhibitor's name", topic: "Enquiry topic", message: "Their message" },
    defaults: {
      subject: "Your enquiry to {exhibitor}",
      title: "Your enquiry is saved",
      body: "Hello {name},\n\nThank you for your enquiry to {exhibitor} ({topic}). KUZANA passes enquiries on to exhibitors, together with your contact details, so they can reply to you directly.\n\nYour message:\n{message}\n\nThe KUZANA team",
    },
  },
  {
    kind: "exhibitor.enquiries",
    label: "Enquiries passed on to exhibitors",
    audience: "exhibitor",
    description: "The digest staff send from Enquiries. Switching it off stops the Send button from emailing.",
    toggle: true,
  },
  {
    kind: "exhibitor.access",
    label: "Exhibitor profile link",
    audience: "exhibitor",
    description:
      "Sent when an exhibitor asks for a link to edit their profile, by entering the email they registered with. It can't be switched off, because exhibitors rely on it to sign in.",
    editable: true,
    placeholders: { name: "Contact person", exhibitor: "Organisation name", link: "The profile link", days: "Days the link lasts" },
    defaults: {
      subject: "Your link to edit {exhibitor} on KUZANA SCEEZ",
      title: "Edit your exhibitor profile",
      body: "Hello {name},\n\nHere is your link to update the profile of {exhibitor}: your details, logo and stand photos. It works for {days} days and needs no password.\n\n{link}\n\nIf you didn't ask for this, you can ignore this email. Nothing changes until someone uses the link.\n\nThe KUZANA team",
      ctaLabel: "Edit my profile",
    },
  },
  {
    kind: "team.contact",
    label: "Contact form message",
    audience: "team",
    description:
      "Sent when someone writes in on the Contact page. It goes to the department chosen for their reason in Admin → Contact (the technical partner by default), and replies go to the person. It can't be switched off; every message is also kept under Contact.",
  },
  {
    kind: "confirm.contact",
    label: "Thank you for your message",
    audience: "sender",
    description: "Sent to the person who used the Contact page, so they know their message arrived.",
    editable: true,
    toggle: true,
    placeholders: { name: "Their name", reason: "What it is about", department: "The team handling it", message: "Their message" },
    defaults: {
      subject: "We've received your message",
      title: "Thank you for getting in touch",
      body: "Hello {name},\n\nThank you for contacting KUZANA SCEEZ about: {reason}. Your message has gone to {department}, who will reply to this email address.\n\nYour message:\n{message}\n\nThe KUZANA team",
    },
  },
  {
    kind: "broadcast",
    label: "Messages to visitors",
    audience: "subscribers",
    description: "Email messages staff compose under Messages. Switching it off stops the email channel; web push still works.",
    toggle: true,
  },
  {
    kind: "share.link",
    label: "Private link",
    audience: "sender",
    description:
      "Sent when staff share a draft or private news story, report or document with a named person. It can't be switched off, because the link only works through it.",
  },
  {
    kind: "share.code",
    label: "Private link code",
    audience: "sender",
    description:
      "The one-time code someone asks for each time they open a private link. The code itself is never stored or shown in the email log. It can't be switched off.",
  },
  {
    kind: "test",
    label: "Test email",
    audience: "staff",
    description: "The test sent from this page.",
  },
];

export const EMAIL_BY_KIND = Object.fromEntries(EMAILS.map((e) => [e.kind, e])) as Record<EmailKind, EmailDef>;

/** Replaces {key} with the value; unknown placeholders are left as they are. */
export function fillTemplate(template: string, vars: Record<string, string | null | undefined>) {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] != null ? String(vars[k]) : m));
}
