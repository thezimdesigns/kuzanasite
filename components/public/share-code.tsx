"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, LockKeyhole, Mail } from "lucide-react";
import { checkShareCode, sendShareCode, type CodeState } from "@/app/actions/share";
import { Alert, Button } from "@/components/ui";

/**
 * The door of a private link: ask for a code (emailed to the address the link was sent to), then enter it.
 * Nothing is sent until the button is pressed, so link scanners that pre-open emails never trigger a code.
 */
export function ShareCode({ token, masked }: { token: string; masked: string }) {
  const router = useRouter();
  const [sending, startSend] = useTransition();
  const [sent, setSent] = useState<CodeState>({ step: "start" });
  const [checked, check, checking] = useActionState<CodeState, FormData>(checkShareCode.bind(null, token), { step: "start" });
  const step =
    checked.step === "open" ? "open" : checked.error && checked.step === "start" ? "start" : sent.step === "sent" || checked.step === "sent" ? "sent" : "start";
  const error = checked.error ?? sent.error;

  useEffect(() => {
    if (checked.step === "open") router.refresh();
  }, [checked.step, router]);

  const send = () =>
    startSend(async () => {
      setSent(await sendShareCode(token));
    });

  return (
    <div className="mx-auto w-full max-w-md">
      <div className="rounded-[var(--radius-card)] border border-line bg-white p-6 shadow-[var(--shadow-lift)] sm:p-8">
        <span className="grid size-12 place-items-center rounded-[var(--radius-control)] bg-green-900 text-gold-light">
          <LockKeyhole className="size-6" aria-hidden />
        </span>
        <h1 className="mt-5 text-3xl leading-tight font-extrabold tracking-[-0.02em] text-balance text-green-900">This link is private</h1>
        <p className="mt-3 text-pretty text-muted">
          It was sent to <strong className="font-semibold text-ink">{masked}</strong>. Each time it is opened, we email a one-time code to that address to
          confirm it is you.
        </p>

        <div className="mt-5 space-y-3 empty:hidden" aria-live="polite">
          {error && (
            <div role="alert">
              <Alert tone="red">{error}</Alert>
            </div>
          )}
          {step === "sent" && sent.message && !error && <Alert>{sent.message}</Alert>}
        </div>

        {step === "open" ? (
          <p role="status" className="mt-6 font-semibold text-green-800">
            Code accepted. Opening…
          </p>
        ) : step === "sent" ? (
          <form action={check} className="mt-6 grid gap-3">
            <label htmlFor="share-code" className="text-sm font-semibold text-ink">
              Six-digit code
            </label>
            <input
              id="share-code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]{6,7}"
              maxLength={7}
              required
              autoFocus
              className="h-14 w-full rounded-[var(--radius-control)] border border-line bg-cream px-4 text-center font-heading text-2xl font-bold tracking-[0.4em] text-ink tabular-nums focus:border-green-800 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-green-800/30"
            />
            <Button type="submit" size="lg" disabled={checking}>
              <KeyRound className="size-4" aria-hidden />
              {checking ? "Checking…" : "Open"}
            </Button>
            <button
              type="button"
              onClick={send}
              disabled={sending}
              className="justify-self-center text-sm font-semibold text-green-800 underline underline-offset-4 hover:text-orange-dark disabled:opacity-60"
            >
              {sending ? "Sending…" : "Send a new code"}
            </button>
          </form>
        ) : (
          <Button type="button" size="lg" onClick={send} disabled={sending} className="mt-6 w-full">
            <Mail className="size-4" aria-hidden />
            {sending ? "Sending…" : "Email me a code"}
          </Button>
        )}
      </div>
      <p className="mt-5 px-1 text-xs leading-relaxed text-muted">
        For security we record when this link is used: the country, the type of device and a fingerprint of the network, never your IP address or browser
        details. These records are deleted after 90 days.
      </p>
    </div>
  );
}
