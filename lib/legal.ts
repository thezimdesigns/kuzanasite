/** The three legal pages. Their text lives in Admin → Pages under these slugs. */
export const LEGAL_PAGES = [
  { slug: "privacy", href: "/legal/privacy", label: "Privacy policy" },
  { slug: "terms", href: "/legal/terms", label: "Terms of use" },
  { slug: "cookies", href: "/legal/cookies", label: "Cookie policy" },
] as const;

export type LegalSlug = (typeof LEGAL_PAGES)[number]["slug"];

export function isLegalSlug(s: string): s is LegalSlug {
  return LEGAL_PAGES.some((p) => p.slug === s);
}

/** Where a content page is shown on the site. */
export function pagePath(slug: string) {
  return isLegalSlug(slug) ? `/legal/${slug}` : `/${slug}`;
}

export type LegalSection = { id: string; title: string; body: string };

/** Heading text to a stable anchor: "3. Who we share it with" → "who-we-share-it-with". */
function anchor(title: string, taken: Set<string>) {
  const base =
    title
      .replace(/^\s*\d+[.)]\s*/, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "section";
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  taken.add(id);
  return id;
}

const VERSION_LINE = /^\s*Version\s+([\w.]+)\.?\s*Effective\s+([^.\n]+)\.?\s*$/im;

/**
 * Splits a legal page's Markdown at its "## " headings. Text before the first
 * heading is the short summary; an optional line "Version 1.0. Effective 12
 * December 2026." in it is lifted into the page header.
 */
export function parseLegal(body: string) {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const taken = new Set<string>();
  const sections: LegalSection[] = [];
  const intro: string[] = [];
  let current: LegalSection | null = null;
  let fenced = false;
  for (const line of lines) {
    if (line.trimStart().startsWith("```")) fenced = !fenced;
    const h = !fenced && /^##\s+(.+?)\s*#*\s*$/.exec(line);
    if (h) {
      current = { id: anchor(h[1], taken), title: h[1].replace(/^\s*\d+[.)]\s*/, ""), body: "" };
      sections.push(current);
    } else if (current) current.body += `${line}\n`;
    else intro.push(line);
  }
  let summary = intro.join("\n");
  const v = VERSION_LINE.exec(summary);
  if (v) summary = summary.replace(v[0], "");
  return { summary: summary.trim(), version: v?.[1] ?? null, effective: v?.[2]?.trim() ?? null, sections };
}
