"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClaimToken, findValidClaim } from "@/lib/claim";
import { diffExhibitor, logExhibitorChange } from "@/lib/exhibitor-changes";
import { db } from "@/lib/db";
import { preserveHistory } from "@/lib/edition-records";
import { getSiteState, requireCurrentEdition } from "@/lib/edition";
import { exhibitorCodeValid } from "@/lib/exhibitor-access";
import { checkbox, formToObject, invalid, optionalEmail, optionalText, optionalUrl, phone, requiredText, stringValues, type FormState } from "@/lib/forms";
import { ExhibitorMediaKind } from "@/lib/generated/prisma/enums";
import {
  RETURNING_INTEREST,
  RETURNING_OPTIONS,
  STORY_ROLES,
  ENQUIRY_TOPICS,
  FEEDBACK_CATEGORIES,
  INTEREST_TYPES,
  OPPORTUNITIES,
  VISITOR_INTERESTS,
  VISITOR_TYPES,
} from "@/lib/options";
import { qaAutoApprove, voterId } from "@/lib/qa";
import { rateLimit } from "@/lib/rate-limit";
import { verifyRecaptcha } from "@/lib/recaptcha";
import { siteUrl } from "@/lib/site";
import { uniqueSlug } from "@/lib/slug";
import { confirmToSender, notifyTeam } from "@/lib/email/notify";

const TOO_MANY: FormState = {
  ok: false,
  message: "Too many submissions. Please wait a few minutes and try again.",
};
const CAPTCHA: FormState = {
  ok: false,
  message: "We couldn't verify your submission. Please refresh the page and try again.",
};

/** Honeypot: real people never fill the hidden "website_url" field. */
const isBot = (fd: FormData) => !!fd.get("website_url");

async function guard(fd: FormData, name: string, limit: number, windowSec: number): Promise<FormState | null> {
  if (isBot(fd)) return { ok: true, message: "Thank you." };
  if (!(await rateLimit(name, limit, windowSec))) return TOO_MANY;
  if (!(await verifyRecaptcha(fd.get("recaptchaToken") as string | null, name))) return CAPTCHA;
  return null;
}

// ---------------------------------------------------------------------------
// Register interest (future editions)
// ---------------------------------------------------------------------------

const interestSchema = z
  .object({
    name: requiredText("Full name"),
    organisation: optionalText(200),
    email: optionalEmail,
    phone: optionalText(30),
    country: optionalText(100),
    interest: z.enum(INTEREST_TYPES, {
      error: "Choose what you're interested in.",
    }),
    message: optionalText(2000),
    consent: checkbox.refine((v) => v, "Please agree so we can contact you."),
  })
  .refine((v) => v.email || v.phone, {
    message: "Give an email or phone number.",
    path: ["email"],
  });

export async function submitInterest(_: FormState, fd: FormData): Promise<FormState> {
  const blocked = await guard(fd, "interest", 8, 600);
  if (blocked) return blocked;
  const parsed = interestSchema.safeParse(formToObject(fd));
  if (!parsed.success) return invalid(parsed.error, fd);
  const { current } = await getSiteState();
  const d = parsed.data;
  await db.interestRegistration.create({ data: { ...d, editionId: current?.id ?? null } });
  notifyTeam({
    kind: "team.interest",
    subject: `New interest: ${d.interest}${current ? ` for ${current.year}` : ""}`,
    intro: `${d.name}${d.organisation ? ` (${d.organisation})` : ""} registered interest on the website.`,
    rows: [
      ["Interested as", d.interest],
      ["Organisation", d.organisation],
      ["Email", d.email],
      ["Phone", d.phone],
      ["Country", d.country],
      ["Message", d.message],
    ],
    adminPath: "/admin/visitors?tab=interest",
    replyTo: d.email,
  });
  confirmToSender({
    kind: "confirm.interest",
    to: d.email,
    vars: {
      name: d.name,
      edition: current?.name ?? "KUZANA SCEEZ",
      interest: `${/^[AEIOU]/i.test(d.interest) ? "an" : "a"} ${d.interest.toLowerCase()}`,
    },
    ctaPath: "/take-part",
  });
  return {
    ok: true,
    message: "Thank you. Your interest has been captured and we will be in touch.",
  };
}

// ---------------------------------------------------------------------------
// Feedback
// ---------------------------------------------------------------------------

const feedbackSchema = z.object({
  category: z.enum(FEEDBACK_CATEGORIES, { error: "Choose a category." }),
  message: requiredText("Message", 4000),
  rating: z.coerce.number().int().min(1).max(5).optional().catch(undefined),
  eventId: optionalText(40),
  venueId: optionalText(40),
  anonymous: checkbox,
  name: optionalText(200),
  email: optionalEmail,
  phone: optionalText(30),
  contactPermission: checkbox,
  publishConsent: checkbox,
});

export async function submitFeedback(_: FormState, fd: FormData): Promise<FormState> {
  const blocked = await guard(fd, "feedback", 10, 600);
  if (blocked) return blocked;
  const parsed = feedbackSchema.safeParse(formToObject(fd));
  if (!parsed.success) return invalid(parsed.error, fd);
  const d = parsed.data;
  await db.feedback.create({
    data: {
      ...d,
      name: d.anonymous ? null : d.name,
      email: d.anonymous ? null : d.email,
      phone: d.anonymous ? null : d.phone,
      contactPermission: d.anonymous ? false : d.contactPermission,
      eventId: (await db.event.findUnique({ where: { id: d.eventId ?? "" } })) ? d.eventId : null,
      venueId: (await db.venue.findUnique({ where: { id: d.venueId ?? "" } })) ? d.venueId : null,
    },
  });
  notifyTeam({
    kind: "team.feedback",
    subject: `New feedback: ${d.category}`,
    intro: d.anonymous ? "Anonymous feedback from the website." : `Feedback from ${d.name || "a visitor"}.`,
    rows: [
      ["Category", d.category],
      ["Rating", d.rating ? `${d.rating} / 5` : null],
      ["Message", d.message],
      ...(d.anonymous
        ? []
        : ([
            ["Email", d.email],
            ["Phone", d.phone],
            ["May contact", d.contactPermission ? "Yes" : "No"],
          ] as [string, string | null | undefined][])),
    ],
    adminPath: "/admin/feedback",
    replyTo: d.anonymous || !d.contactPermission ? null : d.email,
  });
  return {
    ok: true,
    message: "Thank you for your feedback. The KUZANA team reviews every message.",
  };
}

// ---------------------------------------------------------------------------
// Visitor registration
// ---------------------------------------------------------------------------

const visitorSchema = z
  .object({
    name: requiredText("Full name"),
    phone: optionalText(30),
    email: optionalEmail,
    organisation: optionalText(200),
    city: optionalText(100),
    country: optionalText(100),
    ageRange: optionalText(20),
    visitorType: z.enum(VISITOR_TYPES).optional().catch(undefined),
    interests: z.array(z.enum(VISITOR_INTERESTS)).default([]),
    emailConsent: checkbox,
    consent: checkbox.refine((v) => v, "Please accept the privacy notice to register."),
  })
  .refine((v) => v.email || v.phone, {
    message: "Give a mobile number or an email address.",
    path: ["phone"],
  });

export async function registerVisitor(_: FormState, fd: FormData): Promise<FormState> {
  const blocked = await guard(fd, "visitor", 10, 600);
  if (blocked) return blocked;
  const parsed = visitorSchema.safeParse(formToObject(fd, ["interests"]));
  if (!parsed.success) return invalid(parsed.error, fd);
  const { consent: _consent, ...data } = parsed.data;
  void _consent;
  const visitor = await db.visitor.create({
    data: { ...data, emailConsent: data.emailConsent && !!data.email },
  });
  return {
    ok: true,
    id: visitor.id,
    message: "You're registered. Welcome to KUZANA SCEEZ!",
  };
}

// ---------------------------------------------------------------------------
// Exhibitor registration (unlisted, QR-code access)
// ---------------------------------------------------------------------------

const mediaItem = z.object({
  key: z.string().startsWith("public/exhibitors/").max(300),
  kind: z.enum(ExhibitorMediaKind),
  mimeType: z.string().max(120),
  size: z.number().int().nonnegative(),
  fileName: z.string().max(200).optional(),
  width: z.number().int().optional(),
  height: z.number().int().optional(),
});

const exhibitorSchema = z.object({
  name: requiredText("Organisation name"),
  contactName: requiredText("Contact person"),
  phone,
  categoryId: requiredText("Sector", 40),
  email: optionalEmail,
  hall: optionalText(60),
  stand: optionalText(60),
  description: optionalText(1500),
  showcasing: optionalText(1500),
  website: optionalUrl,
  facebook: optionalUrl,
  instagram: optionalUrl,
  linkedin: optionalUrl,
  tiktok: optionalUrl,
  whatsapp: optionalText(30),
  address: optionalText(300),
  opportunities: z.array(z.enum(OPPORTUNITIES)).default([]),
  seeking: optionalText(1500),
  offering: optionalText(1500),
  consent: checkbox.refine((v) => v, "Please confirm you are authorised and give permission to publish."),
  media: z
    .string()
    .default("[]")
    .transform((s, ctx) => {
      try {
        return z.array(mediaItem).max(12).parse(JSON.parse(s));
      } catch {
        ctx.addIssue({
          code: "custom",
          message: "Some uploads were invalid. Please re-add them.",
        });
        return z.NEVER;
      }
    }),
});

export async function submitExhibitorRegistration(_: FormState, fd: FormData): Promise<FormState> {
  if (!exhibitorCodeValid(fd.get("code") as string | null)) {
    return {
      ok: false,
      message: "This registration link is not valid. Please scan the QR code at the exhibitor desk.",
    };
  }
  const blocked = await guard(fd, "exhibitor", 12, 3600);
  if (blocked) return blocked;
  const parsed = exhibitorSchema.safeParse(formToObject(fd, ["opportunities"]));
  if (!parsed.success) return invalid(parsed.error, fd);
  const { media, consent, ...data } = parsed.data;
  if (!media.some((m) => m.kind === "BOOTH")) {
    return {
      ok: false,
      message: "Please add at least one photo of your stand.",
      errors: { media: "Add at least one stand photo." },
      values: stringValues(fd),
    };
  }
  if (!(await db.exhibitorCategory.findUnique({ where: { id: data.categoryId } }))) {
    return {
      ok: false,
      errors: { categoryId: "Choose a sector." },
      values: stringValues(fd),
    };
  }

  const edition = await requireCurrentEdition();
  const slug = await uniqueSlug(data.name, async (s) => !!(await db.exhibitor.findUnique({ where: { slug: s } })));
  const logo = media.find((m) => m.kind === "LOGO");
  await db.exhibitor.create({
    data: {
      ...data,
      slug,
      editionId: edition.id,
      years: { connect: { id: edition.id } },
      consent,
      consentAt: new Date(),
      status: "PENDING",
      source: "PUBLIC",
      logoKey: logo?.key,
      media: { create: media.map((m, i) => ({ ...m, sortOrder: i })) },
    },
  });
  notifyTeam({
    kind: "team.exhibitor",
    subject: `New exhibitor to review: ${data.name}`,
    intro: `${data.contactName} submitted a stand for ${data.name}. It is waiting for review.`,
    rows: [
      ["Contact", data.contactName],
      ["Phone", data.phone],
      ["Email", data.email],
      ["Hall / stand", [data.hall, data.stand].filter(Boolean).join(" / ")],
    ],
    adminPath: "/admin/exhibitors?status=PENDING",
    replyTo: data.email,
  });
  return {
    ok: true,
    message: "Thank you! Your stand has been submitted. The KUZANA team will review it and publish it in the exhibitor directory.",
  };
}

// ---------------------------------------------------------------------------
// Complete an exhibitor profile through a claim link
// ---------------------------------------------------------------------------

const claimSchema = exhibitorSchema.omit({ categoryId: true }).extend({
  categoryId: optionalText(40),
  media: exhibitorSchema.shape.media,
});

export async function completeExhibitorProfile(_: FormState, fd: FormData): Promise<FormState> {
  const blocked = await guard(fd, "claim", 30, 3600);
  if (blocked) return blocked;
  const claim = await findValidClaim(fd.get("claim") as string | null);
  if (!claim)
    return {
      ok: false,
      message: "This link has expired or is no longer valid. Please ask KUZANA for a new one.",
    };

  const parsed = claimSchema.safeParse(formToObject(fd, ["opportunities"]));
  if (!parsed.success) return invalid(parsed.error, fd);
  const { media, consent, categoryId, ...data } = parsed.data;
  const validCategory = categoryId && (await db.exhibitorCategory.findUnique({ where: { id: categoryId } }));
  const logo = media.find((m) => m.kind === "LOGO");
  const startOrder = claim.exhibitor.media.length;
  await preserveHistory("exhibitor", claim.exhibitorId);
  const fields = {
    ...data,
    // Clear optional fields the exhibitor emptied.
    email: data.email ?? null,
    website: data.website ?? null,
    facebook: data.facebook ?? null,
    instagram: data.instagram ?? null,
    linkedin: data.linkedin ?? null,
    tiktok: data.tiktok ?? null,
    ...(validCategory && { categoryId }),
    consent,
    ...(logo && { logoKey: logo.key }),
    ...(claim.exhibitor.status === "NEEDS_INFORMATION" && {
      status: "PENDING" as const,
    }),
  };
  const changes = diffExhibitor(claim.exhibitor, fields);
  if (media.length) {
    const added = media.filter((m) => m.kind !== "LOGO").length;
    if (added) changes.push({ field: "media", label: "Photos and files", from: "", to: `${added} added` });
  }

  await db.$transaction([
    db.exhibitor.update({
      where: { id: claim.exhibitorId },
      data: {
        ...fields,
        consentAt: new Date(),
        reviewNotes: [claim.exhibitor.reviewNotes, `Updated by exhibitor via completion link (${new Date().toISOString().slice(0, 16)})`]
          .filter(Boolean)
          .join("\n"),
        media: {
          create: media.map((m, i) => ({ ...m, sortOrder: startOrder + i })),
        },
      },
    }),
    db.exhibitorClaimToken.update({
      where: { id: claim.id },
      data: { usedAt: claim.usedAt ?? new Date() },
    }),
  ]);
  await logExhibitorChange({
    exhibitorId: claim.exhibitorId,
    by: "EXHIBITOR",
    actorId: claim.id,
    actorLabel: claim.sentTo ?? "Link from staff",
    changes,
  });
  return {
    ok: true,
    message: "Thank you. Your exhibitor profile has been updated.",
  };
}

// ---------------------------------------------------------------------------
// Exhibitors ask for their own profile link by email
// ---------------------------------------------------------------------------

const ACCESS_LINK_DAYS = 14;

/**
 * Emails a 14-day profile link to every exhibitor registered with this address.
 * The reply is the same whether or not the address is known, so the form
 * can't be used to find out who exhibits. The link only ever goes to the
 * address on the exhibitor's record, never to a typed-in one.
 */
export async function requestExhibitorAccess(_: FormState, fd: FormData): Promise<FormState> {
  const blocked = await guard(fd, "exhibitor-access", 5, 3600);
  if (blocked) return blocked;
  const parsed = z.object({ email: optionalEmail }).safeParse({ email: fd.get("email") });
  if (!parsed.success) return invalid(parsed.error, fd);
  const email = parsed.data.email;
  if (!email)
    return { ok: false, message: "Enter the email address you registered with.", errors: { email: "Enter your email address." }, values: stringValues(fd) };

  const done: FormState = {
    ok: true,
    message: email,
  };
  const exhibitors = await db.exhibitor.findMany({
    where: { email: { equals: email, mode: "insensitive" }, status: { not: "REJECTED" } },
    select: { id: true, name: true, contactName: true, email: true },
    take: 5,
  });
  for (const x of exhibitors) {
    // One emailed link per profile every 10 minutes, so the form can't flood an inbox.
    const recent = await db.exhibitorClaimToken.count({
      where: { exhibitorId: x.id, createdById: null, createdAt: { gt: new Date(Date.now() - 10 * 60_000) } },
    });
    if (recent) continue;
    const code = await createClaimToken(x.id, null, ACCESS_LINK_DAYS, x.email!);
    const path = `/exhibitors/claim/${code}`;
    confirmToSender({
      kind: "exhibitor.access",
      to: x.email,
      vars: { name: x.contactName || "there", exhibitor: x.name, link: siteUrl(path), days: String(ACCESS_LINK_DAYS) },
      ctaPath: path,
    });
  }
  return done;
}

// ---------------------------------------------------------------------------
// Web Push subscriptions and event "Notify me"
// ---------------------------------------------------------------------------

const pushSchema = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});

export async function savePushSubscription(input: unknown, eventId?: string, visitorId?: string) {
  if (!(await rateLimit("push", 20, 600))) return { ok: false };
  const parsed = pushSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { endpoint, keys } = parsed.data;
  const visitor = visitorId ? await db.visitor.findUnique({ where: { id: visitorId } }) : null;
  const sub = await db.pushSubscription.upsert({
    where: { endpoint },
    update: {
      p256dh: keys.p256dh,
      auth: keys.auth,
      active: true,
      failureCount: 0,
      ...(visitor ? { visitorId: visitor.id } : {}),
    },
    create: {
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      visitorId: visitor?.id,
    },
  });
  if (visitor)
    await db.visitor.update({
      where: { id: visitor.id },
      data: { pushConsent: true },
    });
  if (eventId && (await db.event.findUnique({ where: { id: eventId } }))) {
    await db.eventSubscription.upsert({
      where: {
        eventId_pushSubscriptionId: { eventId, pushSubscriptionId: sub.id },
      },
      update: {},
      create: { eventId, pushSubscriptionId: sub.id },
    });
  }
  return { ok: true };
}

export async function removePushSubscription(endpoint: string) {
  await db.pushSubscription.updateMany({
    where: { endpoint },
    data: { active: false },
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// "Share your KUZANA story": participant follow-up, raw material for stories
// ---------------------------------------------------------------------------

const storySchema = z
  .object({
    exhibitorId: optionalText(40),
    personId: optionalText(40),
    name: requiredText("Your name"),
    organisation: optionalText(200),
    email: optionalEmail,
    phone: optionalText(30),
    role: z.enum(STORY_ROLES, { error: "Choose how you took part." }),
    tookPart: z.string().trim().min(10, "Tell us a little about how you took part.").max(3000),
    outcomes: optionalText(4000),
    workingOn: optionalText(4000),
    returning: z.enum(RETURNING_OPTIONS).optional().catch(undefined),
    photoKey: z
      .string()
      .regex(/^public\/stories\/[\w/.-]+$/)
      .optional()
      .catch(undefined),
    consent: checkbox.refine((v) => v, "Tick this so we can feature your story and contact you."),
  })
  .refine((v) => v.email || v.phone, {
    message: "Give an email or phone number so we can follow up.",
    path: ["email"],
  });

export async function submitStory(_: FormState, fd: FormData): Promise<FormState> {
  const blocked = await guard(fd, "story", 6, 600);
  if (blocked) return blocked;
  const parsed = storySchema.safeParse(formToObject(fd));
  if (!parsed.success) return invalid(parsed.error, fd);
  const { exhibitorId, personId, ...d } = parsed.data;
  const [exhibitor, person] = await Promise.all([
    exhibitorId ? db.exhibitor.findUnique({ where: { id: exhibitorId }, select: { id: true } }) : null,
    personId ? db.person.findUnique({ where: { id: personId }, select: { id: true } }) : null,
  ]);
  await db.storySubmission.create({ data: { ...d, exhibitorId: exhibitor?.id ?? null, personId: person?.id ?? null } });

  // "Yes, I'll be back" doubles as an expression of interest in the next edition.
  const interest = d.returning ? RETURNING_INTEREST[d.returning] : undefined;
  if (interest) {
    const { current } = await getSiteState();
    await db.interestRegistration.create({
      data: {
        name: d.name,
        organisation: d.organisation,
        email: d.email,
        phone: d.phone,
        interest,
        message: 'From "Share your KUZANA story"',
        consent: true,
        source: "story",
        editionId: current?.id ?? null,
      },
    });
  }
  notifyTeam({
    kind: "team.story",
    subject: `New story: ${d.organisation ?? d.name}`,
    intro: `${d.name}${d.organisation ? ` (${d.organisation})` : ""} shared their KUZANA story.`,
    rows: [
      ["Took part as", d.role],
      ["How they took part", d.tookPart],
      ["What came out of it", d.outcomes],
      ["Working on now", d.workingOn],
      ["Will they be back?", d.returning],
      ["Email", d.email],
      ["Phone", d.phone],
    ],
    adminPath: "/admin/stories",
    replyTo: d.email,
  });
  confirmToSender({
    kind: "confirm.story",
    to: d.email,
    vars: { name: d.name },
    ctaPath: "/stories",
  });
  return { ok: true, message: "Thank you for sharing your story. The KUZANA team reads every one and may be in touch to feature it." };
}

// ---------------------------------------------------------------------------
// Enquiries to exhibitors (forwarded to the exhibitor after the expo)
// ---------------------------------------------------------------------------

const enquirySchema = z
  .object({
    exhibitorId: z.string().min(1).max(40),
    name: requiredText("Your name"),
    organisation: optionalText(200),
    email: optionalEmail,
    phone: optionalText(30),
    topic: z.enum(ENQUIRY_TOPICS, { error: "Choose what it's about." }),
    message: z.string().trim().min(5, "Write a short message.").max(2000),
    consent: checkbox.refine((v) => v, "Tick this so the exhibitor can reply to you."),
  })
  .refine((v) => v.email || v.phone, {
    message: "Give an email address or a phone number so they can reply.",
    path: ["email"],
  });

export async function submitEnquiry(_: FormState, fd: FormData): Promise<FormState> {
  const blocked = await guard(fd, "enquiry", 8, 600);
  if (blocked) return blocked;
  const parsed = enquirySchema.safeParse(formToObject(fd));
  if (!parsed.success) return invalid(parsed.error, fd);
  const { consent: _consent, exhibitorId, ...data } = parsed.data;
  void _consent;
  const exhibitor = await db.exhibitor.findFirst({ where: { id: exhibitorId, status: "APPROVED" }, select: { id: true, name: true } });
  if (!exhibitor) return { ok: false, message: "This exhibitor is no longer listed." };
  await db.exhibitorEnquiry.create({ data: { ...data, exhibitorId: exhibitor.id } });
  confirmToSender({
    kind: "confirm.enquiry",
    to: data.email,
    vars: { name: data.name, exhibitor: exhibitor.name, topic: data.topic, message: data.message },
  });
  return {
    ok: true,
    message: `Thank you. Your enquiry is saved and KUZANA will pass it to ${exhibitor.name}.`,
  };
}

// ---------------------------------------------------------------------------
// Ratings
// ---------------------------------------------------------------------------

const ratingSchema = z.object({
  eventId: optionalText(40),
  sessionId: optionalText(40),
  exhibitorId: optionalText(40),
  stars: z.coerce.number().int().min(1, "Choose a rating.").max(5),
  comment: optionalText(1000),
});

export async function submitRating(_: FormState, fd: FormData): Promise<FormState> {
  const blocked = await guard(fd, "rating", 20, 600);
  if (blocked) return blocked;
  const parsed = ratingSchema.safeParse(formToObject(fd));
  if (!parsed.success) return invalid(parsed.error, fd);
  const { eventId, sessionId, exhibitorId, ...rest } = parsed.data;
  // Exactly one target: a session, an exhibitor stand, or an event.
  const target = sessionId
    ? await db.session.findUnique({
        where: { id: sessionId },
        select: { id: true },
      })
    : exhibitorId
      ? await db.exhibitor.findFirst({
          where: { id: exhibitorId, status: "APPROVED" },
          select: { id: true },
        })
      : eventId
        ? await db.event.findUnique({
            where: { id: eventId },
            select: { id: true },
          })
        : null;
  if (!target) return { ok: false, message: "Nothing to rate." };
  await db.rating.create({
    data: sessionId ? { ...rest, sessionId } : exhibitorId ? { ...rest, exhibitorId } : { ...rest, eventId },
  });
  return { ok: true, message: "Thanks for rating!" };
}

// ---------------------------------------------------------------------------
// Conference Q&A
// ---------------------------------------------------------------------------

const questionSchema = z.object({
  eventId: z.string().min(1).max(40),
  sessionId: optionalText(40),
  kind: z.enum(["QUESTION", "CONTRIBUTION"]).catch("QUESTION"),
  body: z.string().trim().min(8, "Please write a little more.").max(600, "Keep it under 600 characters."),
  name: optionalText(80),
  organisation: optionalText(120),
});

export async function askQuestion(_: FormState, fd: FormData): Promise<FormState> {
  const blocked = await guard(fd, "qa", 6, 600);
  if (blocked) return blocked;
  const parsed = questionSchema.safeParse(formToObject(fd));
  if (!parsed.success) return invalid(parsed.error, fd);
  const d = parsed.data;
  const event = await db.event.findFirst({ where: { id: d.eventId, isConference: true }, select: { id: true } });
  if (!event) return { ok: false, message: "This conference is not taking questions." };
  if (d.sessionId && !(await db.session.findFirst({ where: { id: d.sessionId, eventId: d.eventId }, select: { id: true } }))) {
    return { ok: false, message: "Choose a session from the list." };
  }
  const auto = await qaAutoApprove();
  await db.conferenceQuestion.create({
    data: {
      eventId: d.eventId,
      sessionId: d.sessionId ?? null,
      kind: d.kind,
      body: d.body,
      name: d.name ?? null,
      organisation: d.organisation ?? null,
      status: auto ? "APPROVED" : "PENDING",
    },
  });
  revalidatePath("/events/[slug]/qa", "page");
  return {
    ok: true,
    message:
      d.kind === "CONTRIBUTION"
        ? "Thank you. Your contribution has been sent to the organisers."
        : auto
          ? "Thank you. Your question is in the list."
          : "Thank you. Your question has been sent to the moderator.",
  };
}

/** Toggles this browser's vote on a question. Returns the new count. */
export async function voteQuestion(questionId: string) {
  if (!(await rateLimit("qa-vote", 60, 600))) return { ok: false as const, message: "Too many votes. Please wait a moment." };
  const voter = await voterId(true);
  const question = await db.conferenceQuestion.findUnique({ where: { id: questionId }, select: { status: true } });
  if (!voter || !question || question.status !== "APPROVED") return { ok: false as const, message: "Voting is closed for this question." };
  const existing = await db.questionVote.findUnique({ where: { questionId_voter: { questionId, voter } } });
  const [, updated] = await db.$transaction(
    existing
      ? [
          db.questionVote.delete({ where: { questionId_voter: { questionId, voter } } }),
          db.conferenceQuestion.update({ where: { id: questionId }, data: { votes: { decrement: 1 } } }),
        ]
      : [
          db.questionVote.create({ data: { questionId, voter } }),
          db.conferenceQuestion.update({ where: { id: questionId }, data: { votes: { increment: 1 } } }),
        ],
  );
  return { ok: true as const, votes: updated.votes, voted: !existing };
}

// ---------------------------------------------------------------------------
// Contact form: routed to a department by the reason chosen
// ---------------------------------------------------------------------------

const contactSchema = z.object({
  name: requiredText("Your name", 200),
  email: z.string().trim().toLowerCase().email("Enter an email address we can reply to.").max(200),
  phone: optionalText(30),
  organisation: optionalText(200),
  reasonId: optionalText(40),
  subject: optionalText(200),
  message: requiredText("Message", 5000).refine((v) => v.length >= 10, "Please tell us a little more."),
  consent: checkbox.refine((v) => v, "Please agree so we can reply to you."),
});

export async function submitContact(_: FormState, fd: FormData): Promise<FormState> {
  const blocked = await guard(fd, "contact", 6, 600);
  if (blocked) return blocked;
  const parsed = contactSchema.safeParse(formToObject(fd));
  if (!parsed.success) return invalid(parsed.error, fd);
  const d = parsed.data;
  const { routeReason, departmentAddresses, forwardContactMessage } = await import("@/lib/contact");
  const { reason, department } = await routeReason(d.reasonId ?? null);
  const to = await departmentAddresses(department?.emails);
  const departmentName = department?.name ?? "the KUZANA team";
  const { clientIp } = await import("@/lib/request");
  const saved = await db.contactMessage.create({
    data: {
      name: d.name,
      email: d.email,
      phone: d.phone,
      organisation: d.organisation,
      reasonId: reason?.id ?? null,
      reasonLabel: reason?.label ?? "General question",
      departmentId: department?.id ?? null,
      departmentName,
      subject: d.subject,
      message: d.message,
      sentTo: to.join(", ") || null,
      ip: await clientIp(),
    },
  });
  forwardContactMessage(saved, to);
  confirmToSender({
    kind: "confirm.contact",
    to: d.email,
    vars: { name: d.name, reason: saved.reasonLabel, department: departmentName, message: d.message },
  });
  return {
    ok: true,
    message: `Thank you, ${d.name.split(" ")[0]}. Your message has gone to ${departmentName}, who will reply to ${d.email}.`,
  };
}
