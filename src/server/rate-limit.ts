import "server-only";
import { db } from "@/db/client";
import { AppError } from "@/lib/result";

/**
 * Counts a hit against a fixed window and throws once the limit is passed.
 * One atomic statement, so concurrent requests on different instances cannot slip through.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<void> {
  const rows = await db.$queryRaw<{ count: number; expiresAt: Date }[]>`
    INSERT INTO "RateLimit" ("key", "count", "expiresAt")
    VALUES (${key}, 1, (now() AT TIME ZONE 'utc') + make_interval(secs => ${windowSeconds}))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."expiresAt" < (now() AT TIME ZONE 'utc') THEN 1 ELSE "RateLimit"."count" + 1 END,
      "expiresAt" = CASE WHEN "RateLimit"."expiresAt" < (now() AT TIME ZONE 'utc') THEN EXCLUDED."expiresAt" ELSE "RateLimit"."expiresAt" END
    RETURNING "count", "expiresAt"`;
  const { count } = rows[0]!;
  // Occasional cleanup keeps the table small without a scheduled job.
  if (Math.random() < 0.005) await db.rateLimit.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  if (count > limit) throw new AppError("RATE_LIMITED", "Too many attempts. Wait a moment and try again.");
}

export async function clearRateLimit(key: string): Promise<void> {
  await db.rateLimit.deleteMany({ where: { key } });
}
