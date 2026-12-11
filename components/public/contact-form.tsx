"use client";

import { useState } from "react";
import Link from "next/link";
import { Bug, Handshake, HelpCircle, Mic2, MessageSquareMore, Newspaper, ShieldCheck, Store, type LucideIcon } from "lucide-react";
import { submitContact } from "@/app/actions/public";
import { ActionForm } from "@/components/action-form";
import { Button, Checkbox, Field, Input, Textarea, cn } from "@/components/ui";

/** Icons for the reasons the site starts with; reasons staff add later get a speech bubble. */
const REASON_ICONS: Record<string, LucideIcon> = {
  general: HelpCircle,
  exhibiting: Store,
  partnership: Handshake,
  programme: Mic2,
  media: Newspaper,
  website: Bug,
  privacy: ShieldCheck,
};

export type ContactReasonOption = { id: string; key: string; label: string; hint: string | null };

export function ContactForm({ reasons, initialReason }: { reasons: ContactReasonOption[]; initialReason?: string }) {
  const start = reasons.find((r) => r.key === initialReason)?.id ?? "";
  const [chosen, setChosen] = useState(start);

  return (
    <ActionForm action={submitContact} recaptchaAction="contact" className="grid gap-5">
      {(state, pending) => (
        <>
          {reasons.length > 0 && (
            <fieldset>
              <legend className="mb-2 font-heading text-sm font-semibold text-ink">What is it about?</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {reasons.map((r) => {
                  const Icon = REASON_ICONS[r.key] ?? MessageSquareMore;
                  const on = chosen === r.id;
                  return (
                    <label
                      key={r.id}
                      className={cn(
                        "group flex cursor-pointer items-start gap-3 rounded-[var(--radius-control)] border p-3 transition-[border-color,background-color] duration-200",
                        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-green-800",
                        on ? "border-green-800 bg-green-100" : "border-line bg-white hover:border-green-800/50 hover:bg-cream",
                      )}
                    >
                      <input type="radio" name="reasonId" value={r.id} checked={on} onChange={() => setChosen(r.id)} className="sr-only" />
                      <span
                        className={cn(
                          "grid size-9 shrink-0 place-items-center rounded-[var(--radius-control)] transition-colors duration-200",
                          on ? "bg-green-900 text-white" : "bg-green-100 text-green-900 group-hover:bg-white",
                        )}
                        aria-hidden
                      >
                        <Icon className="size-[1.15rem]" strokeWidth={1.75} />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-heading text-[0.95rem] leading-snug font-semibold text-ink">{r.label}</span>
                        {r.hint && <span className="mt-0.5 block text-xs leading-snug text-muted">{r.hint}</span>}
                      </span>
                    </label>
                  );
                })}
              </div>
              {!chosen && <p className="mt-2 text-xs text-muted">Not sure? Leave it, and we&apos;ll pass your message to the right people.</p>}
            </fieldset>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Your name" required error={state.errors?.name}>
              <Input name="name" autoComplete="name" />
            </Field>
            <Field label="Email" required error={state.errors?.email} hint="We reply to this address.">
              <Input name="email" type="email" autoComplete="email" />
            </Field>
            <Field label="Phone / WhatsApp" error={state.errors?.phone}>
              <Input name="phone" type="tel" autoComplete="tel" />
            </Field>
            <Field label="Organisation" error={state.errors?.organisation}>
              <Input name="organisation" autoComplete="organization" />
            </Field>
            <Field label="Subject" className="sm:col-span-2" error={state.errors?.subject}>
              <Input name="subject" maxLength={200} />
            </Field>
            <Field label="Message" required className="sm:col-span-2" error={state.errors?.message}>
              <Textarea name="message" rows={6} maxLength={5000} />
            </Field>
          </div>

          <div>
            <Checkbox
              name="consent"
              label={
                <>
                  KUZANA SCEEZ may use these details to reply to me, as described in the{" "}
                  <Link href="/legal/privacy" className="font-semibold text-green-800 underline underline-offset-2" target="_blank">
                    privacy policy
                  </Link>
                  .
                </>
              }
            />
            {state.errors?.consent && <p className="mt-1 text-xs font-semibold text-danger">{state.errors.consent}</p>}
          </div>

          <div>
            <Button type="submit" disabled={pending} size="lg">
              {pending ? "Sending…" : "Send message"}
            </Button>
          </div>
        </>
      )}
    </ActionForm>
  );
}
