"use client";

import type { ComponentProps } from "react";

/** A GET filter form that applies itself as soon as a select changes. Typing in a search box applies on Enter. */
export function AutoSubmitForm(props: ComponentProps<"form">) {
  return (
    <form
      {...props}
      onChange={(e) => {
        const t = e.target as HTMLElement;
        if (t.tagName === "SELECT") e.currentTarget.requestSubmit();
      }}
    />
  );
}
