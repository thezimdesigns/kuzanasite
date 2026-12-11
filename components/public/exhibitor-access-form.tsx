"use client";

import { useState } from "react";
import { MailCheck } from "lucide-react";
import { requestExhibitorAccess } from "@/app/actions/public";
import { ActionForm } from "@/components/action-form";
import { Button, Field, Input } from "@/components/ui";

/** Email in, profile link out. The reply never says whether the address is registered. */
export function ExhibitorAccessForm() {
  // Bumping the key resets ActionForm back to an empty form.
  const [round, setRound] = useState(0);
  return (
    <ActionForm
      key={round}
      action={requestExhibitorAccess}
      recaptchaAction="exhibitor-access"
      success={(s) => (
        <div role="status" aria-live="polite">
          <MailCheck className="mb-3 size-9 text-green-800" aria-hidden />
          <h2 className="font-heading text-xl font-bold text-green-900">Check your inbox</h2>
          <p className="mt-2 text-pretty text-ink">
            If <strong className="break-all">{s.message}</strong> is the email on an exhibitor profile, we have sent a link to it. The link works for 14 days.
          </p>
          <p className="mt-3 text-sm text-muted">It can take a few minutes to arrive. Look in your spam or junk folder too.</p>
          <Button type="button" variant="ghost" size="sm" className="mt-4 -ml-3" onClick={() => setRound((n) => n + 1)}>
            Try a different email
          </Button>
        </div>
      )}
    >
      {(state, pending) => (
        <div className="space-y-4">
          <Field label="Email you registered with" required error={state.errors?.email} hint="The address KUZANA has on your exhibitor profile.">
            <Input name="email" type="email" autoComplete="email" inputMode="email" spellCheck={false} placeholder="you@organisation.co.zw" required />
          </Field>
          <Button type="submit" disabled={pending} className="w-full sm:w-auto">
            {pending ? "Sending…" : "Email me a link"}
          </Button>
        </div>
      )}
    </ActionForm>
  );
}
