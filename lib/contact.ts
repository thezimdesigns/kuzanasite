import "server-only";
import { after } from "next/server";
import { db } from "@/lib/db";
import { emailConfigured, sendEmail, teamInbox } from "@/lib/email/send";
import { emailFooter, splitAddresses } from "@/lib/email/settings";
import { layout } from "@/lib/email/templates";
import { siteUrl } from "@/lib/site";

/** The department a message goes to when its reason has none of its own. */
export const DEFAULT_DEPARTMENT_KEY = "technical-partner";

export const CONTACT_STATUS_LABELS: Record<string, string> = {
  NEW: "New",
  ANSWERED: "Answered",
  CLOSED: "Closed",
  SPAM: "Spam",
};

/** Reasons shown on the public form, in order. */
export function contactReasons() {
  return db.contactReason.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    select: { id: true, key: true, label: true, hint: true },
  });
}

/** The default department: the one marked default, else technical-partner, else the first active one. */
export async function defaultDepartment() {
  return (
    (await db.contactDepartment.findFirst({ where: { isDefault: true, active: true } })) ??
    (await db.contactDepartment.findFirst({ where: { key: DEFAULT_DEPARTMENT_KEY, active: true } })) ??
    (await db.contactDepartment.findFirst({ where: { active: true }, orderBy: { sortOrder: "asc" } }))
  );
}

/** Where a message with this reason goes: the reason's department if it is switched on, else the default. */
export async function routeReason(reasonId: string | null) {
  const reason = reasonId ? await db.contactReason.findFirst({ where: { id: reasonId, active: true }, include: { department: true } }) : null;
  const department = reason?.department?.active ? reason.department : await defaultDepartment();
  return { reason, department };
}

/** The addresses a department's messages are sent to; the team inbox when it has none. */
export async function departmentAddresses(emails: string | null | undefined) {
  const list = splitAddresses(emails ?? "");
  return list.length ? list : [await teamInbox()].filter(Boolean);
}

type Forward = {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  organisation?: string | null;
  reasonLabel: string;
  departmentName: string;
  subject?: string | null;
  message: string;
};

/**
 * Emails a contact message to its department after the response is sent, so
 * the visitor never waits. Replies go straight to the person.
 */
export function forwardContactMessage(m: Forward, to: string[]) {
  if (!emailConfigured() || !to.length) return;
  after(async () => {
    const rows: [string, string | null | undefined][] = [
      ["From", m.name],
      ["Email", m.email],
      ["Phone", m.phone],
      ["Organisation", m.organisation],
      ["About", m.reasonLabel],
      ["Subject", m.subject],
    ];
    const details = rows
      .filter(([, v]) => v && v.trim())
      .map(([k, v]) => `${k}: ${v!.trim()}`)
      .join("\n");
    const subject = `[KUZANA contact] ${m.reasonLabel}${m.subject ? `: ${m.subject}` : ""}`;
    const { html, text } = layout({
      title: `${m.reasonLabel}, from ${m.name}`,
      body: `Sent to ${m.departmentName} from the KUZANA website. Reply to this email to answer ${m.name} directly.\n\n${details}\n\n${m.message}`,
      ctaUrl: siteUrl(`/admin/contact?open=${m.id}`),
      ctaLabel: "Open in admin",
      footer: await emailFooter(),
    });
    for (const address of to) await sendEmail({ kind: "team.contact", to: address, subject: subject.slice(0, 180), html, text, replyTo: m.email });
  });
}
