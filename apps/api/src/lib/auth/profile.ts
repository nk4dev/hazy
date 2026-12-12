import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { profiles } from "@/db/schema";

export type AppProfile = typeof profiles.$inferSelect;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Returns all profiles belonging to `userId`. If the user has none yet,
 * creates a default `"private"` profile first so every user always has at least one.
 */
export async function ensureUserProfiles(userId: string): Promise<AppProfile[]> {
  const db = getDb();
  const existing = await db.query.profiles.findMany({
    where: eq(profiles.userId, userId),
    orderBy: [asc(profiles.createdAt)],
  });
  if (existing.length > 0) return existing;

  await db
    .insert(profiles)
    .values({ userId, name: "private" })
    .onConflictDoNothing({ target: [profiles.userId, profiles.name] });

  return db.query.profiles.findMany({
    where: eq(profiles.userId, userId),
    orderBy: [asc(profiles.createdAt)],
  });
}

/**
 * Resolves the active profile from `X-Hazy-Profile-Id`. Falls back to the
 * `"private"` profile (or first available profile) when the header is missing
 * or does not belong to `userId`.
 */
export async function resolveActiveProfile(
  userId: string,
  requestedProfileId?: string | null
): Promise<AppProfile> {
  const db = getDb();
  if (requestedProfileId && UUID_RE.test(requestedProfileId)) {
    const matched = await db.query.profiles.findFirst({
      where: and(eq(profiles.id, requestedProfileId), eq(profiles.userId, userId)),
    });
    if (matched) return matched;
  }

  const list = await ensureUserProfiles(userId);
  return list.find((p) => p.name === "private") ?? list[0];
}
