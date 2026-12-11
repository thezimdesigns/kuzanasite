"use client";

import { saveDepartment, saveReason } from "@/app/admin/actions/contact";
import { AdminForm } from "@/components/admin/admin-form";
import { Button, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";

export type DepartmentValues = {
  id?: string;
  name: string;
  key: string;
  description: string;
  emails: string;
  active: boolean;
  sortOrder: number;
  isDefault?: boolean;
};

export function DepartmentForm({ values }: { values: DepartmentValues }) {
  return (
    <AdminForm action={saveDepartment} resetOnSuccess={!values.id} className="grid gap-3 sm:grid-cols-2">
      {(state, pending) => (
        <>
          {values.id && <input type="hidden" name="id" value={values.id} />}
          <Field label="Name" required error={state.errors?.name}>
            <Input name="name" defaultValue={values.name} placeholder="e.g. Media and communications" />
          </Field>
          <Field label="Short name for links" hint="Letters and dashes. Made from the name if empty." error={state.errors?.key}>
            <Input name="key" defaultValue={values.key} placeholder="media" />
          </Field>
          <Field
            label="Send messages to"
            className="sm:col-span-2"
            hint="One or more email addresses, separated by commas. Empty: the team inbox set under Email."
            error={state.errors?.emails}
          >
            <Textarea name="emails" rows={2} defaultValue={values.emails} />
          </Field>
          <Field label="Note for staff" className="sm:col-span-2">
            <Input name="description" defaultValue={values.description} />
          </Field>
          <Field label="Order" hint="Lower comes first.">
            <Input name="sortOrder" type="number" min={0} max={999} defaultValue={values.sortOrder} />
          </Field>
          <div className="flex items-end pb-2">
            <Checkbox
              name="active"
              defaultChecked={values.active}
              disabled={values.isDefault}
              label={values.isDefault ? "Switched on (the default always is)" : "Switched on: receives messages"}
            />
            {values.isDefault && <input type="hidden" name="active" value="on" />}
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Saving…" : values.id ? "Save department" : "Add department"}
            </Button>
          </div>
        </>
      )}
    </AdminForm>
  );
}

export type ReasonValues = {
  id?: string;
  label: string;
  key: string;
  hint: string;
  departmentId: string;
  active: boolean;
  sortOrder: number;
};

export function ReasonForm({
  values,
  departments,
  defaultName,
}: {
  values: ReasonValues;
  departments: { id: string; name: string; active: boolean }[];
  defaultName: string;
}) {
  return (
    <AdminForm action={saveReason} resetOnSuccess={!values.id} className="grid gap-3 sm:grid-cols-2">
      {(state, pending) => (
        <>
          {values.id && <input type="hidden" name="id" value={values.id} />}
          <Field label="Reason, as visitors see it" required error={state.errors?.label}>
            <Input name="label" defaultValue={values.label} placeholder="e.g. Volunteering" />
          </Field>
          <Field label="Goes to" hint="Switched-off departments fall back to the default.">
            <Select name="departmentId" defaultValue={values.departmentId}>
              <option value="">Default department ({defaultName})</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {d.active ? "" : " (switched off)"}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="One line under it" className="sm:col-span-2">
            <Input name="hint" defaultValue={values.hint} maxLength={120} />
          </Field>
          <Field label="Short name for links" hint="Used in /contact?reason=…" error={state.errors?.key}>
            <Input name="key" defaultValue={values.key} />
          </Field>
          <Field label="Order" hint="Lower comes first.">
            <Input name="sortOrder" type="number" min={0} max={999} defaultValue={values.sortOrder} />
          </Field>
          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
            <Checkbox name="active" defaultChecked={values.active} label="Shown on the contact form" />
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Saving…" : values.id ? "Save reason" : "Add reason"}
            </Button>
          </div>
        </>
      )}
    </AdminForm>
  );
}
