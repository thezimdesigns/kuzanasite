import "server-only";
import { randomUUID } from "node:crypto";
import zlib from "node:zlib";

type Rule = {
  ext: string;
  maxBytes: number;
  image: boolean;
  magic: (b: Buffer) => boolean;
};

const MB = 1024 * 1024;
const startsWith = (b: Buffer, bytes: number[]) => bytes.every((v, i) => b[i] === v);
const zip = (b: Buffer) => startsWith(b, [0x50, 0x4b, 0x03, 0x04]);
const ole = (b: Buffer) => startsWith(b, [0xd0, 0xcf, 0x11, 0xe0]);

export const UPLOAD_RULES: Record<string, Rule> = {
  "image/jpeg": {
    ext: "jpg",
    maxBytes: 20 * MB,
    image: true,
    magic: (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  },
  "image/png": {
    ext: "png",
    maxBytes: 20 * MB,
    image: true,
    magic: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47]),
  },
  "image/webp": {
    ext: "webp",
    maxBytes: 20 * MB,
    image: true,
    magic: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
  },
  "application/pdf": {
    ext: "pdf",
    maxBytes: 30 * MB,
    image: false,
    magic: (b) => b.subarray(0, 4).toString("latin1") === "%PDF",
  },
  "application/msword": {
    ext: "doc",
    maxBytes: 30 * MB,
    image: false,
    magic: ole,
  },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
    ext: "docx",
    maxBytes: 30 * MB,
    image: false,
    magic: zip,
  },
  "application/vnd.ms-powerpoint": {
    ext: "ppt",
    maxBytes: 60 * MB,
    image: false,
    magic: ole,
  },
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": {
    ext: "pptx",
    maxBytes: 60 * MB,
    image: false,
    magic: zip,
  },
};

export type ValidatedUpload = {
  buffer: Buffer;
  mimeType: string;
  ext: string;
  size: number;
};

/** Images are decoded and drawn again from their pixels, so a file this size or larger is refused. */
const MAX_PIXELS = 40_000_000;

/** The type the bytes really are; the browser's label and the file name are only hints. */
function sniff(b: Buffer, claimed: string): string | null {
  for (const [type, rule] of Object.entries(UPLOAD_RULES)) {
    if (rule.image && rule.magic(b)) return type;
  }
  if (UPLOAD_RULES["application/pdf"].magic(b)) return "application/pdf";
  // Word and PowerPoint share a container, so tell them apart by what is inside.
  if (zip(b)) {
    const names = b.toString("latin1");
    if (names.includes("word/document")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    if (names.includes("ppt/presentation")) return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    return null;
  }
  if (ole(b)) return claimed === "application/vnd.ms-powerpoint" ? claimed : "application/msword";
  return null;
}

/**
 * Draws the picture again from its pixels. Anything hidden in the file (a script
 * appended after the image data, a second file glued on, comments, EXIF and GPS
 * data) does not survive, because only the pixels are copied across.
 */
async function redrawImage(buffer: Buffer, type: string): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  let image;
  try {
    image = sharp(buffer, { limitInputPixels: MAX_PIXELS, failOn: "error" }).rotate();
    const meta = await image.metadata();
    if (!meta.width || !meta.height) throw new Error();
  } catch {
    throw new Error("This image could not be read. Please save it again as JPG or PNG and retry.");
  }
  if (type === "image/png") return image.png({ compressionLevel: 9 }).toBuffer();
  if (type === "image/webp") return image.webp({ quality: 90 }).toBuffer();
  if (type === "image/gif") return image.gif().toBuffer();
  return image.jpeg({ quality: 90 }).toBuffer();
}

/** PDF features that run code or open other things. Ordinary documents never need them. */
const PDF_ACTIVE = /\/(JavaScript|JS|Launch|EmbeddedFiles?|RichMedia|XFA|AA|SubmitForm|ImportData|GoToE)\b/;

function pdfIsActive(buffer: Buffer): boolean {
  // Names can be spelt with hex escapes (/J#61vaScript), so read them the way a PDF reader would.
  const plain = (text: string) => text.replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  const raw = buffer.toString("latin1");
  // Actions live in the document's dictionaries: the text between streams, and inside
  // compressed object streams. Pictures, fonts and page drawings can't hold any, and
  // reading their bytes as text would only raise false alarms.
  if (PDF_ACTIVE.test(plain(raw.replace(/(?<!end)stream\r?\n[\s\S]*?endstream/g, "")))) return true;
  const streams = /(?<!end)stream\r?\n/g;
  let match: RegExpExecArray | null;
  let opened = 0;
  while ((match = streams.exec(raw)) && opened < 500) {
    const begin = match.index + match[0].length;
    const finish = raw.indexOf("endstream", begin);
    if (finish < 0) break;
    const header = raw.slice(raw.lastIndexOf("obj", match.index), match.index);
    if (header.includes("/ObjStm")) {
      opened++;
      try {
        const text = zlib.inflateSync(buffer.subarray(begin, finish), { maxOutputLength: 20 * MB }).toString("latin1");
        if (PDF_ACTIVE.test(plain(text))) return true;
      } catch {
        // An object stream we can't open can't be checked, so it isn't accepted.
        return true;
      }
    }
    streams.lastIndex = finish;
  }
  return false;
}

/** Macros and ActiveX controls in Word and PowerPoint files. */
function officeHasMacros(buffer: Buffer): boolean {
  const latin = buffer.toString("latin1");
  if (zip(buffer)) return /vbaProject\.bin|activeX\/|vbaData\.xml|macroEnabled/i.test(latin);
  // Old .doc/.ppt: the macro storage is named in the file's directory (stored as UTF-16).
  return buffer.includes(Buffer.from("_VBA_PROJECT", "utf16le")) || latin.includes("_VBA_PROJECT");
}

/**
 * Checks a file's real content and rebuilds it where possible. Used for every
 * upload and for pictures pasted into the email footer.
 */
export async function checkFile(input: Buffer, claimed: string, opts: { imagesOnly?: boolean; extraImageTypes?: string[] } = {}): Promise<ValidatedUpload> {
  const gif = opts.extraImageTypes?.includes("image/gif") && input.subarray(0, 4).toString("latin1") === "GIF8";
  const type = gif ? "image/gif" : sniff(input, claimed);
  if (!type) throw new Error("This file is not a real JPG, PNG, WebP, PDF, Word or PowerPoint file.");
  const rule = UPLOAD_RULES[type];
  const image = gif || rule.image;
  if (opts.imagesOnly && !image) throw new Error("Please choose an image (JPG, PNG or WebP).");
  if (rule && input.length > rule.maxBytes) throw new Error(`File is too large (max ${rule.maxBytes / MB} MB).`);

  let buffer = input;
  if (image) buffer = await redrawImage(input, type);
  else if (type === "application/pdf" && pdfIsActive(input)) {
    throw new Error(
      "This PDF contains scripts, attachments or automatic actions, which are not accepted. Print it to a new PDF (File > Print > Save as PDF) and upload that.",
    );
  } else if (type !== "application/pdf" && officeHasMacros(input)) {
    throw new Error("This document contains macros, which are not accepted. Save it as a plain .docx or .pptx (or as PDF) and upload that.");
  }
  return { buffer, mimeType: type, ext: gif ? "gif" : rule.ext, size: buffer.length };
}

export async function validateUpload(file: File, opts: { imagesOnly?: boolean } = {}): Promise<ValidatedUpload> {
  // The largest allowance of any type, before reading; the real type's limit is checked after.
  if (file.size > 60 * MB) throw new Error("File is too large (max 60 MB).");
  return checkFile(Buffer.from(await file.arrayBuffer()), file.type, opts);
}

export function objectKey(prefix: string, ext: string) {
  const now = new Date();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${prefix}/${now.getUTCFullYear()}/${month}/${randomUUID()}.${ext}`;
}

/**
 * Logos often arrive on a large canvas with lots of empty space around the
 * mark, which makes them look tiny on the site. Crops that space away and
 * leaves a small even margin. Returns the original if the image can't be read.
 */
export async function trimLogo(upload: ValidatedUpload): Promise<ValidatedUpload> {
  if (!["image/png", "image/webp", "image/jpeg"].includes(upload.mimeType)) return upload;
  try {
    const sharp = (await import("sharp")).default;
    const { data, info } = await sharp(upload.buffer).trim({ threshold: 18 }).toBuffer({ resolveWithObject: true });
    const pad = Math.round(Math.max(info.width, info.height) * 0.04);
    const transparent = upload.mimeType !== "image/jpeg";
    let image = sharp(data).extend({
      top: pad,
      bottom: pad,
      left: pad,
      right: pad,
      background: transparent ? { r: 255, g: 255, b: 255, alpha: 0 } : "#ffffff",
    });
    image =
      upload.mimeType === "image/png"
        ? image.png({ compressionLevel: 9 })
        : upload.mimeType === "image/webp"
          ? image.webp({ quality: 90 })
          : image.jpeg({ quality: 90 });
    const buffer = await image.toBuffer();
    return { ...upload, buffer, size: buffer.length };
  } catch {
    return upload;
  }
}
