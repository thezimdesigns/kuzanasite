import { isFullWidthFooter } from "@/lib/email/brand-footer";

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Footer staff design under admin → Email: html is sanitised when saved. */
export type EmailFooter = { html: string; text: string };

/**
 * Plain branded layout shared by every KUZANA email.
 * footer: the footer staff set under admin → Email, shown on emails to the public.
 */
export function layout(opts: { title: string; body: string; ctaUrl?: string | null; ctaLabel?: string; unsubscribeUrl?: string; footer?: EmailFooter }) {
  const paragraphs = opts.body
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px;line-height:1.55">${escape(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
  const cta = opts.ctaUrl
    ? `<p style="margin:22px 0"><a href="${escape(opts.ctaUrl)}" style="background:#f36c21;color:#fff;padding:12px 22px;border-radius:30px;text-decoration:none;font-weight:700">${escape(opts.ctaLabel ?? "Open")}</a></p>`
    : "";
  // A full-width footer (the KUZANA logo footer) gets its own white band below the message;
  // a simple one sits under the text inside the column.
  const wide = !!opts.footer?.html && isFullWidthFooter(opts.footer.html);
  const footerBlock =
    opts.footer?.html && !wide
      ? `<div style="border-top:1px solid #e6e2d6;margin-top:28px;padding-top:16px;font-size:12px;line-height:1.6;color:#666">${opts.footer.html}</div>`
      : "";
  const wideFooter = wide ? `<div style="background:#ffffff;padding:0 0 24px">${opts.footer!.html}</div>` : "";
  const unsubscribe = opts.unsubscribeUrl
    ? `<p style="font-size:12px;color:#777;margin-top:${footerBlock ? "4px" : "28px"}">You are receiving this because you registered with KUZANA SCEEZ. <a href="${escape(opts.unsubscribeUrl)}" style="color:#777">Unsubscribe</a></p>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#fbfaf6;font-family:Arial,sans-serif;color:#111">
<div style="max-width:560px;margin:0 auto;padding:28px 20px">
<div style="font-weight:800;color:#00512D;font-size:20px;margin-bottom:18px">KUZANA SCEEZ</div>
<h1 style="font-size:22px;margin:0 0 16px;color:#00512D">${escape(opts.title)}</h1>
${paragraphs}${cta}${footerBlock}${unsubscribe}
</div>${wideFooter}</body></html>`;
  const text = [
    `${opts.title}\n\n${opts.body}`,
    opts.ctaUrl ?? "",
    opts.footer?.text ? `--\n${opts.footer.text}` : "",
    opts.unsubscribeUrl ? `Unsubscribe: ${opts.unsubscribeUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  return { html, text };
}
