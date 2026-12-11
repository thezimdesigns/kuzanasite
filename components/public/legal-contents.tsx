"use client";

import { useEffect, useState } from "react";
import { cn } from "@/components/ui";

/** Contents list that marks the section being read. */
export function LegalContents({ sections }: { sections: { id: string; title: string }[] }) {
  const [active, setActive] = useState(sections[0]?.id);
  useEffect(() => {
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        const first = sections.find((s) => seen.get(s.id));
        if (first) setActive(first.id);
      },
      // A section counts as "being read" while its top part sits in the upper half of the screen.
      { rootMargin: "-96px 0px -55% 0px" },
    );
    for (const s of sections) {
      const el = document.getElementById(s.id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [sections]);

  return (
    <ol className="space-y-0.5 text-sm">
      {sections.map((s, i) => (
        <li key={s.id}>
          <a
            href={`#${s.id}`}
            aria-current={active === s.id ? "location" : undefined}
            className={cn(
              "grid grid-cols-[1.6rem_1fr] rounded-[var(--radius-control)] px-2 py-1.5 leading-snug transition-colors",
              active === s.id ? "bg-green-100 font-semibold text-green-900" : "text-muted hover:bg-cream-dark hover:text-ink",
            )}
          >
            <span className="tabular-nums">{i + 1}.</span>
            <span>{s.title}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}
