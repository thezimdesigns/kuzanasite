"use client";

import { useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { buttonClass, cn } from "@/components/ui";

/** The report's QR code with its link, copy and download buttons (PNG for Word, SVG for design tools). */
export function ReportQr({ url, svg, png, svgDataUrl, fileBase }: { url: string; svg: string; png: string; svgDataUrl: string; fileBase: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-center">
      <div className="rounded-[var(--radius-card)] border border-line bg-white p-2" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="min-w-0 space-y-3">
        <div>
          <p className="text-sm font-semibold text-ink">The QR code opens</p>
          <div className="mt-1 flex items-center gap-2">
            <code className="min-w-0 truncate rounded-[var(--radius-control)] bg-cream px-2 py-1 text-sm">{url}</code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-green-800 hover:underline"
            >
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              {copied ? "Copied" : "Copy link"}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={png} download={`${fileBase}-qr.png`} className={cn(buttonClass("primary", "sm"))}>
            <Download className="size-4" aria-hidden /> PNG for Word or Canva
          </a>
          <a href={svgDataUrl} download={`${fileBase}-qr.svg`} className={cn(buttonClass("outline", "sm"))}>
            <Download className="size-4" aria-hidden /> SVG for design software
          </a>
        </div>
      </div>
    </div>
  );
}
