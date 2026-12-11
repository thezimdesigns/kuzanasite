"use server";

import { z } from "zod";
import { adminFormAction, runAdmin } from "@/lib/admin-action";
import { departmentAddresses, forwardContactMessage } from "@/lib/contact";
import { db } from "@/lib/db";
import { splitAddresses } from "@/lib/email/settings";
import { checkbox, optionalText, requiredText } from "@/lib/forms";
import { slugify } from "@/lib/slug";

// Departments and reasons decide where messages go: site settings.
// Reading and answering messages: whoever handles feedback.

const key = z
  .string()
  .trim()
  .max(60)
  .optional()
  .transform((v) => (v ? slugify(v) : ""));

const departmentSchema = z.object({
  id: optionalText(40),
  name: requiredText("Name", 120),
  key,
  description: optionalText(300),
  emails: z
    .string()
    .trim()
    .max(1000)
    .default("")
    .refine((v) => v.split(/[,;\s]+/).filter(Boolean).length === splitAddresses(v).length, "One of these is not an email address."),
  active: checkbox,
  sortOrder: z.coerce.number().int().min(0).max(999).catch(0),
});

export const saveDepartment = adminFormAction("site", departmentSchema, async (d) => {
  const data = {
    name: d.name,
    key: d.key || slugify(d.name),
    description: d.description ?? null,
    emails: splitAddresses(d.emails).join(", "),
    sortOrder: d.sortOrder,
  };
  if (d.id) {
    const current = await db.contactDepartment.findUniqueOrThrow({ where: { id: d.id } });
    // The default department must stay switched on, or messages would have nowhere to go.
    await db.contactDepartment.update({ where: { id: d.id }, data: { ...data, active: current.isDefault ? true : d.active } });
    return { ok: true, message: current.isDefault && !d.active ? "Saved. The default department stays switched on." : "Department saved." };
  }
  const any = await db.contactDepartment.count();
  await db.contactDepartment.create({ data: { ...data, active: d.active || !any, isDefault: !any } });
  return { ok: true, message: "Department added." };
});

export async function makeDefaultDepartment(id: string) {
  return runAdmin("site", () =>
    db.$transaction([
      db.contactDepartment.updateMany({ where: { isDefault: true }, data: { isDefault: false } }),
      db.contactDepartment.update({ where: { id }, data: { isDefault: true, active: true } }),
    ]),
  );
}

export async function deleteDepartment(id: string) {
  return runAdmin("site", async () => {
    const d = await db.contactDepartment.findUniqueOrThrow({ where: { id } });
    if (d.isDefault) throw new Error("Make another department the default first.");
    // Its reasons fall back to the default department; past messages keep the name they were sent with.
    await db.contactDepartment.delete({ where: { id } });
  });
}

const reasonSchema = z.object({
  id: optionalText(40),
  label: requiredText("Reason", 80),
  key,
  hint: optionalText(120),
  departmentId: optionalText(40),
  active: checkbox,
  sortOrder: z.coerce.number().int().min(0).max(999).catch(0),
});

export const saveReason = adminFormAction("site", reasonSchema, async (d) => {
  const data = {
    label: d.label,
    key: d.key || slugify(d.label),
    hint: d.hint ?? null,
    departmentId: d.departmentId || null,
    active: d.active,
    sortOrder: d.sortOrder,
  };
  if (d.id) await db.contactReason.update({ where: { id: d.id }, data });
  else await db.contactReason.create({ data });
  return { ok: true, message: d.id ? "Reason saved." : "Reason added." };
});

export async function deleteReason(id: string) {
  return runAdmin("site", () => db.contactReason.delete({ where: { id } }));
}

const STATUSES = ["NEW", "ANSWERED", "CLOSED", "SPAM"] as const;

export async function setContactStatus(id: string, status: (typeof STATUSES)[number]) {
  if (!STATUSES.includes(status)) throw new Error("Unknown status.");
  return runAdmin("feedback", (user) =>
    db.contactMessage.update({
      where: { id },
      data: { status, handledById: status === "NEW" ? null : user.id, handledBy: status === "NEW" ? null : user.name },
    }),
  );
}

export async function deleteContactMessage(id: string) {
  return runAdmin("feedback", () => db.contactMessage.delete({ where: { id } }));
}

/** Sends a message again, to its department's current addresses (useful after fixing an address). */
export async function resendContactMessage(id: string) {
  return runAdmin("feedback", async () => {
    const m = await db.contactMessage.findUniqueOrThrow({ where: { id }, include: { department: true } });
    const to = await departmentAddresses(m.department?.emails);
    await db.contactMessage.update({ where: { id }, data: { sentTo: to.join(", ") || null } });
    forwardContactMessage(m, to);
  });
}
