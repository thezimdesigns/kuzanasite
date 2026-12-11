import "server-only";
import { createHash } from "node:crypto";
import sanitizeHtml from "sanitize-html";
import { siteUrl } from "@/lib/site";
import { putObject } from "@/lib/storage";
import { checkFile } from "@/lib/uploads";

/**
 * Email footer HTML, as staff paste or design it in admin → Email.
 *
 * On save it is cleaned to what email clients handle (no scripts, forms or
 * event handlers; tables and inline styles stay for signature-style layouts),
 * images embedded as data: URIs are moved to our storage (Gmail and Outlook
 * block embedded images), and links to this site become absolute.
 */

const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };
const MAX_IMAGE = 3 * 1024 * 1024;

export async function prepareFooterHtml(input: string) {
  // 1. Embedded images → files on our storage.
  let html = input;
  const dataUris = [...new Set(html.match(/data:image\/[a-z+]+;base64,[A-Za-z0-9+/=\s]+/gi) ?? [])];
  for (const uri of dataUris) {
    const [, mime, b64] = /^data:(image\/[a-z+]+);base64,([\s\S]+)$/i.exec(uri) ?? [];
    const ext = IMAGE_TYPES[mime?.toLowerCase() ?? ""];
    const buffer = b64 ? Buffer.from(b64.replace(/\s/g, ""), "base64") : null;
    // Pasted pictures get the same checks as uploads: real image content only, redrawn from pixels.
    const image =
      ext && buffer && buffer.length <= MAX_IMAGE
        ? await checkFile(buffer, mime.toLowerCase(), { imagesOnly: true, extraImageTypes: ["image/gif"] }).catch(() => null)
        : null;
    if (!image) {
      html = html.split(uri).join("");
      continue;
    }
    const key = `staff/email/footer-${createHash("sha256").update(image.buffer).digest("hex").slice(0, 16)}.${image.ext}`;
    await putObject(key, image.buffer, image.mimeType);
    html = html.split(uri).join(siteUrl(`/files/${key}`));
  }

  // 2. Keep only what belongs in an email footer.
  const clean = sanitizeHtml(html, {
    allowedTags: [
      "p",
      "br",
      "div",
      "span",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "small",
      "sup",
      "sub",
      "hr",
      "a",
      "img",
      "h1",
      "h2",
      "h3",
      "h4",
      "ul",
      "ol",
      "li",
      "blockquote",
      "table",
      "thead",
      "tbody",
      "tfoot",
      "tr",
      "td",
      "th",
      "center",
      "font",
    ],
    allowedAttributes: {
      "*": ["style", "align", "valign", "width", "height", "bgcolor", "class", "dir"],
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height", "border"],
      table: ["border", "cellpadding", "cellspacing", "role"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan"],
      font: ["color", "face", "size"],
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["http", "https"] },
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, href: absolute(attribs.href), target: "_blank", rel: "noopener", style: attribs.style ?? "color:#00512D" },
      }),
      img: (tagName, attribs) => ({ tagName, attribs: { ...attribs, src: absolute(attribs.src), alt: attribs.alt ?? "" } }),
    },
    exclusiveFilter: (frame) => frame.tag === "img" && !frame.attribs.src,
  });
  return clean.trim();
}

/** Site-relative links and images ("/files/…") need the full address inside an email. */
function absolute(url: string | undefined) {
  if (!url) return url ?? "";
  return url.startsWith("/") && !url.startsWith("//") ? siteUrl(url) : url;
}

/** Plain-text version of the footer, for the text part of the email. */
export function htmlToText(html: string) {
  return sanitizeHtml(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|tr|h[1-6]|li|table)>/gi, "\n")
      .replace(/<a\s[^>]*href="(https?:[^"]+)"[^>]*>(.*?)<\/a>/gi, (_, href: string, label: string) =>
        label.includes(href.replace(/^https?:\/\//, "")) ? label : `${label} (${href})`,
      ),
    { allowedTags: [], allowedAttributes: {} },
  )
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
