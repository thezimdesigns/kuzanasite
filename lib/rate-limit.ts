import "server-only";
import { db } from "@/lib/db";
import { clientIp } from "@/lib/request";

/** Fixed-window counter in Postgres. Returns false when the limit is exceeded. */
export async function rateLimit(name: string, limit: number, windowSeconds: number) {
  return rateLimitKey(`${name}:${await clientIp()}`, limit, windowSeconds);
}

/** The same counter for any key (e.g. one private link), not tied to the visitor's address. */
export async function rateLimitKey(key: string, limit: number, windowSeconds: number) {
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "windowStart")
    VALUES (${key}, 1, now())
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."windowStart" < now() - make_interval(secs => ${windowSeconds})
                     THEN 1 ELSE "RateLimit"."count" + 1 END,
      "windowStart" = CASE WHEN "RateLimit"."windowStart" < now() - make_interval(secs => ${windowSeconds})
                     THEN now() ELSE "RateLimit"."windowStart" END
    RETURNING "count"`;
  return (rows[0]?.count ?? 0) <= limit;
}
