import { and, asc, eq, exists, inArray, or, type SQL, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  askThreadProfiles,
  askThreads,
  collectionProfiles,
  collections,
  profiles,
  savedUrlProfiles,
  savedUrls,
} from "@/db/schema";
import { ValidationError } from "@/lib/api/errors";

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

/** SQL predicate matching savedUrls assigned to `profileId` (primary or junction). */
export function savedUrlInProfile(profileId: string): SQL {
  const db = getDb();
  const sub = db
    .select({ one: sql`1` })
    .from(savedUrlProfiles)
    .where(
      and(eq(savedUrlProfiles.savedUrlId, savedUrls.id), eq(savedUrlProfiles.profileId, profileId))
    );
  return or(eq(savedUrls.profileId, profileId), exists(sub)) as SQL;
}

/** SQL predicate matching collections assigned to `profileId` (primary or junction). */
export function collectionInProfile(profileId: string): SQL {
  const db = getDb();
  const sub = db
    .select({ one: sql`1` })
    .from(collectionProfiles)
    .where(
      and(
        eq(collectionProfiles.collectionId, collections.id),
        eq(collectionProfiles.profileId, profileId)
      )
    );
  return or(eq(collections.profileId, profileId), exists(sub)) as SQL;
}

/** SQL predicate matching askThreads assigned to `profileId` (primary or junction). */
export function askThreadInProfile(profileId: string): SQL {
  const db = getDb();
  const sub = db
    .select({ one: sql`1` })
    .from(askThreadProfiles)
    .where(
      and(
        eq(askThreadProfiles.askThreadId, askThreads.id),
        eq(askThreadProfiles.profileId, profileId)
      )
    );
  return or(eq(askThreads.profileId, profileId), exists(sub)) as SQL;
}

/**
 * Validates that `rawProfileIds` is non-empty and every ID belongs to `userId`.
 * Returns deduplicated profile IDs.
 */
export async function validateOwnedProfileIds(
  userId: string,
  rawProfileIds: string[]
): Promise<string[]> {
  const uniqueIds = [...new Set(rawProfileIds)];
  if (uniqueIds.length === 0) {
    throw new ValidationError("At least one profile must be selected.");
  }

  const db = getDb();
  const owned = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(and(eq(profiles.userId, userId), inArray(profiles.id, uniqueIds)));

  if (owned.length !== uniqueIds.length) {
    throw new ValidationError("One or more profiles are invalid.");
  }
  return uniqueIds;
}

function mergeProfileIds(primaryId: string, linkRows: { profileId: string }[]): string[] {
  const set = new Set<string>([primaryId]);
  for (const row of linkRows) set.add(row.profileId);
  return [...set];
}

export async function getSavedUrlProfileIds(savedUrlId: string, primaryId: string): Promise<string[]> {
  const db = getDb();
  const rows = await db
    .select({ profileId: savedUrlProfiles.profileId })
    .from(savedUrlProfiles)
    .where(eq(savedUrlProfiles.savedUrlId, savedUrlId));
  return mergeProfileIds(primaryId, rows);
}

export async function getCollectionProfileIds(
  collectionId: string,
  primaryId: string
): Promise<string[]> {
  const db = getDb();
  const rows = await db
    .select({ profileId: collectionProfiles.profileId })
    .from(collectionProfiles)
    .where(eq(collectionProfiles.collectionId, collectionId));
  return mergeProfileIds(primaryId, rows);
}

export async function getAskThreadProfileIds(
  askThreadId: string,
  primaryId: string
): Promise<string[]> {
  const db = getDb();
  const rows = await db
    .select({ profileId: askThreadProfiles.profileId })
    .from(askThreadProfiles)
    .where(eq(askThreadProfiles.askThreadId, askThreadId));
  return mergeProfileIds(primaryId, rows);
}
