"use client";

import { useState, useTransition } from "react";
import { addSesIdentity, removeSuppression, resetEmailSettings, saveEmailSettings, saveSendingSettings, sendTestEmail } from "@/app/admin/actions/email";
import { AdminForm } from "@/components/admin/admin-form";
import { Alert, Button, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import type { EmailDef } from "@/lib/email/catalog";

export type SendingValues = { provider: string; fromName: string; fromAddress: string; replyTo: string; teamInbox: string };

export function SendingForm({ values, sesReady, resendReady }: { values: SendingValues; sesReady: boolean; resendReady: boolean }) {
  return (
    <AdminForm action={saveSendingSettings}>
      {(state, pending) => (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Send email through" className="sm:col-span-2" hint="Automatic uses Amazon SES when its keys are on the server, otherwise Resend.">
            <Select name="provider" defaultValue={values.provider}>
              <option value="auto">Automatic</option>
              <option value="ses">Amazon SES{sesReady ? "" : " (keys not set on the server)"}</option>
              <option value="resend">Resend{resendReady ? "" : " (key not set on the server)"}</option>
            </Select>
          </Field>
          <Field label="Sender name" error={state.errors?.fromName}>
            <Input name="fromName" defaultValue={values.fromName} />
          </Field>
          <Field label="Sender address" hint="Its domain must be verified with the provider." error={state.errors?.fromAddress}>
            <Input name="fromAddress" type="email" defaultValue={values.fromAddress} />
          </Field>
          <Field label="Reply-to address" hint="Optional. Form alerts always reply to the person who wrote in." error={state.errors?.replyTo}>
            <Input name="replyTo" type="email" defaultValue={values.replyTo} />
          </Field>
          <Field label="Team inbox" hint="Gets team alerts that have no recipients of their own." error={state.errors?.teamInbox}>
            <Input name="teamInbox" type="email" defaultValue={values.teamInbox} />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save sending settings"}
            </Button>
          </div>
        </div>
      )}
    </AdminForm>
  );
}

export function TestEmailForm({ defaultTo }: { defaultTo: string }) {
  const [to, setTo] = useState(defaultTo);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Send a test to" className="min-w-56 flex-1">
          <Input type="email" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Button type="button" variant="outline" disabled={pending} onClick={() => start(async () => setResult(await sendTestEmail(to)))}>
          {pending ? "Sending…" : "Send test"}
        </Button>
      </div>
      {result && <Alert tone={result.ok ? "green" : "red"}>{result.message}</Alert>}
    </div>
  );
}

export function EmailSettingsForm({
  def,
  values,
  teamInbox,
}: {
  def: EmailDef;
  values: { enabled: boolean; to: string; subject: string; title: string; body: string; ctaLabel: string };
  teamInbox: string;
}) {
  const [pending, start] = useTransition();
  const d = def.defaults;
  return (
    <AdminForm action={saveEmailSettings}>
      {(state, saving) => (
        <div className="space-y-3">
          <input type="hidden" name="kind" value={def.kind} />
          {def.toggle ? (
            <Checkbox name="enabled" defaultChecked={values.enabled} label="Send this email" />
          ) : (
            <input type="hidden" name="enabled" value="on" />
          )}
          {def.recipients && (
            <Field label="Send to" hint={`Separate addresses with commas. Leave empty to use the team inbox (${teamInbox}).`} error={state.errors?.to}>
              <Input name="to" defaultValue={values.to} placeholder={teamInbox} />
            </Field>
          )}
          {def.editable && d && (
            <>
              <Field label="Subject" hint="Leave empty for the default.">
                <Input name="subject" defaultValue={values.subject} placeholder={d.subject} />
              </Field>
              <Field label="Heading">
                <Input name="title" defaultValue={values.title} placeholder={d.title} />
              </Field>
              <Field label="Message" hint="Leave a blank line between paragraphs.">
                <Textarea name="body" rows={8} defaultValue={values.body || d.body} />
              </Field>
              {d.ctaLabel !== undefined && (
                <Field label="Button label">
                  <Input name="ctaLabel" defaultValue={values.ctaLabel} placeholder={d.ctaLabel} />
                </Field>
              )}
              {def.placeholders && (
                <p className="text-xs text-muted">
                  You can use:{" "}
                  {Object.entries(def.placeholders).map(([k, v], i) => (
                    <span key={k}>
                      {i > 0 && " · "}
                      <code className="rounded bg-cream-dark px-1">{`{${k}}`}</code> {v.toLowerCase()}
                    </span>
                  ))}
                </p>
              )}
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
            {(def.editable || def.recipients) && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  if (confirm("Go back to the default wording and recipients for this email?")) start(async () => void (await resetEmailSettings(def.kind)));
                }}
              >
                Reset to default
              </Button>
            )}
          </div>
        </div>
      )}
    </AdminForm>
  );
}

export function UnsuppressButton({ email }: { email: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  if (msg) return <span className="text-xs text-muted">{msg}</span>;
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      disabled={pending}
      onClick={() => {
        if (confirm(`Allow SES to email ${email} again? Only do this if the address is fixed.`)) start(async () => setMsg((await removeSuppression(email)).message));
      }}
    >
      Remove
    </Button>
  );
}

export function AddIdentityForm() {
  return (
    <AdminForm action={addSesIdentity} resetOnSuccess>
      {(state, pending) => (
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Verify a domain or address" className="min-w-56 flex-1" error={state.errors?.identity}>
            <Input name="identity" placeholder="kuzana.org.zw" />
          </Field>
          <Button type="submit" size="sm" variant="outline" disabled={pending}>
            Add
          </Button>
        </div>
      )}
    </AdminForm>
  );
}
