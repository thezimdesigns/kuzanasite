"use client";

import type { ReactNode } from "react";

/** A plain button that opens the browser's print dialog (also "Save as PDF"). */
export function PrintButton({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={className}>
      {children}
    </button>
  );
}
