"use client";

import { shareItem } from "@/app/admin/actions/share-links";
import { AdminForm } from "@/components/admin/admin-form";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";

/** Share an item with one person: the site emails them a private link. */
export function ShareForm({ target, targetId, back }: { target: "NEWS" | "DOCUMENT" | "REPORT"; targetId: string; back: string }) {
  return (
    <AdminForm action={shareItem} resetOnSuccess className="grid gap-4">
      {(state, pending) => {
        const v = (k: string) => (state.ok ? "" : (state.values?.[k] ?? ""));
        return (
          <>
            <input type="hidden" name="target" value={target} />
            <input type="hidden" name="targetId" value={targetId} />
            <input type="hidden" name="back" value={back} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Their name" required error={state.errors?.recipientName}>
                <Input name="recipientName" defaultValue={v("recipientName")} maxLength={120} required />
              </Field>
              <Field
                label="Their email"
                required
                error={state.errors?.recipientEmail}
                hint="Only this inbox can open the link: each visit needs a code sent here."
              >
                <Input name="recipientEmail" type="email" defaultValue={v("recipientEmail")} maxLength={200} required />
              </Field>
              <Field label="Link works for">
                <Select name="days" defaultValue={v("days") || "30"}>
                  <option value="7">7 days</option>
                  <option value="14">14 days</option>
                  <option value="30">30 days</option>
                  <option value="60">60 days</option>
                  <option value="90">90 days</option>
                </Select>
              </Field>
            </div>
            <Field label="Note in the email" hint="Optional. Shown above the link.">
              <Textarea name="note" rows={2} defaultValue={v("note")} maxLength={600} />
            </Field>
            <div>
              <Button type="submit" size="sm" disabled={pending}>
                {pending ? "Sending…" : "Send private link"}
              </Button>
            </div>
          </>
        );
      }}
    </AdminForm>
  );
}
