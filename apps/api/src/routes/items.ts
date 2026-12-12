import { and, asc, desc, eq, gt, lt, notInArray, or } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { getDb } from "@/db";
import { readLaterState, savedUrlProfiles, savedUrls } from "@/db/schema";
import { summarizeItem } from "@/lib/ai/summarize-item";
import { ApiError, NotFoundError, ValidationError } from "@/lib/api/errors";
import { parseUuidParam } from "@/lib/api/params";
import { ok } from "@/lib/api/response";
import {
  getSavedUrlProfileIds,
  savedUrlInProfile,
  validateOwnedProfileIds,
} from "@/lib/auth/profile";
import { fetchUrlMetadata } from "@/lib/metadata/fetch-metadata";
import { parseAndNormalizeUrl } from "@/lib/metadata/normalize-url";
import { fetchSafeExternal, isSafeExternalUrl } from "@/lib/metadata/url-safety";
import { toFxTwitterUrl } from "@/lib/metadata/x-fallback";
import { serializeSavedUrl } from "@/lib/serializers";
import type { AppEnv } from "@/types/hono";

export const items = new Hono<AppEnv>();

async function loadOwnedItem(userId: string, profileId: string, id: string) {
  parseUuidParam(id, "item ID");
  const db = getDb();
  const row = await db.query.savedUrls.findFirst({
    where: and(eq(savedUrls.id, id), eq(savedUrls.userId, userId), savedUrlInProfile(profileId)),
    with: { readLaterState: true },
  });
  if (!row) throw new NotFoundError("Saved URL");
  return row;
}

/** Lowercase, trim, drop blanks/overlong entries, de-dupe, cap the list. */
function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  for (const raw of tags) {
    const tag = raw.trim().toLowerCase();
    if (tag && tag.length <= 50) seen.add(tag);
  }
  return [...seen].slice(0, 30);
}

const listQuerySchema = z.object({
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  sort: z.enum(["newest", "oldest"]).default("newest"),
});

items.get("/", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const { cursor, limit, sort } = listQuerySchema.parse({
    cursor: c.req.query("cursor"),
    limit: c.req.query("limit"),
    sort: c.req.query("sort"),
  });
  const db = getDb();

  const conditions = [eq(savedUrls.userId, user.id), savedUrlInProfile(profile.id)];
  if (cursor) {
    const cursorRow = await db.query.savedUrls.findFirst({
      where: and(
        eq(savedUrls.id, cursor),
        eq(savedUrls.userId, user.id),
        savedUrlInProfile(profile.id)
      ),
    });
    if (!cursorRow) {
      throw new ValidationError("Invalid cursor.");
    }
    const cursorCondition =
      sort === "newest"
        ? or(
            lt(savedUrls.createdAt, cursorRow.createdAt),
            and(eq(savedUrls.createdAt, cursorRow.createdAt), lt(savedUrls.id, cursorRow.id))
          )
        : or(
            gt(savedUrls.createdAt, cursorRow.createdAt),
            and(eq(savedUrls.createdAt, cursorRow.createdAt), gt(savedUrls.id, cursorRow.id))
          );
    if (cursorCondition) conditions.push(cursorCondition);
  }

  const rows = await db.query.savedUrls.findMany({
    where: and(...conditions),
    orderBy:
      sort === "newest"
        ? [desc(savedUrls.createdAt), desc(savedUrls.id)]
        : [asc(savedUrls.createdAt), asc(savedUrls.id)],
    limit: limit + 1,
    with: { readLaterState: true },
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;

  return ok({
    items: page.map((row) => serializeSavedUrl(row, row.readLaterState)),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  });
});

const createSchema = z.object({ url: z.string().min(1) });

items.post("/", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const { url } = createSchema.parse(await c.req.json());
  const { url: cleanUrl, normalizedUrl, domain } = parseAndNormalizeUrl(url);
  const db = getDb();

  const existing = await db.query.savedUrls.findFirst({
    where: and(
      eq(savedUrls.userId, user.id),
      savedUrlInProfile(profile.id),
      eq(savedUrls.normalizedUrl, normalizedUrl)
    ),
  });
  if (existing) {
    const profileIds = await getSavedUrlProfileIds(existing.id, existing.profileId);
    return ok(serializeSavedUrl(existing, null, profileIds), { status: 200 });
  }

  const result = await fetchUrlMetadata(cleanUrl);

  const [row] = await db
    .insert(savedUrls)
    .values(
      result.status === "success"
        ? {
            userId: user.id,
            profileId: profile.id,
            url: cleanUrl,
            normalizedUrl,
            domain,
            title: result.metadata.title,
            description: result.metadata.description,
            faviconUrl: result.metadata.faviconUrl,
            ogImageUrl: result.metadata.ogImageUrl,
            extractedText: result.metadata.extractedText,
            contentLanguage: result.metadata.contentLanguage,
            estimatedReadMinutes: result.metadata.estimatedReadMinutes,
            fetchStatus: "success" as const,
          }
        : {
            userId: user.id,
            profileId: profile.id,
            url: cleanUrl,
            normalizedUrl,
            domain,
            fetchStatus: "error" as const,
            fetchError: result.error,
          }
    )
    .returning();

  await db
    .insert(savedUrlProfiles)
    .values({ savedUrlId: row.id, profileId: profile.id })
    .onConflictDoNothing({ target: [savedUrlProfiles.savedUrlId, savedUrlProfiles.profileId] });

  await db.insert(readLaterState).values({ userId: user.id, savedUrlId: row.id });

  return ok(serializeSavedUrl(row, null, [profile.id]), { status: 201 });
});

items.get("/:id", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const row = await loadOwnedItem(user.id, profile.id, c.req.param("id"));
  const profileIds = await getSavedUrlProfileIds(row.id, row.profileId);
  return ok(serializeSavedUrl(row, row.readLaterState, profileIds));
});

const patchSchema = z.object({
  summary: z.string().max(4000).nullable().optional(),
  title: z.string().max(500).nullable().optional(),
  domain: z.string().max(255).nullable().optional(),
  ogImageUrl: z
    .string()
    .trim()
    .url()
    .max(2048)
    .refine((value) => isSafeExternalUrl(new URL(value)), {
      message: "Thumbnail URL must use a safe public http:// or https:// address.",
    })
    .nullable()
    .optional(),
  tags: z.array(z.string()).max(100).optional(),
});

items.patch("/:id", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const id = c.req.param("id");
  const existing = await loadOwnedItem(user.id, profile.id, id);
  const { tags, ...body } = patchSchema.parse(await c.req.json());
  const db = getDb();
  const [updated] = await db
    .update(savedUrls)
    .set({
      ...body,
      ...(tags ? { tags: normalizeTags(tags) } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(savedUrls.id, id), eq(savedUrls.userId, user.id)))
    .returning();
  const profileIds = await getSavedUrlProfileIds(id, existing.profileId);
  return ok(serializeSavedUrl(updated, existing.readLaterState, profileIds));
});

const profilesPatchSchema = z.object({
  profileIds: z.array(z.string().uuid()).min(1),
});

items.patch("/:id/profiles", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const id = c.req.param("id");
  const existing = await loadOwnedItem(user.id, profile.id, id);
  const body = profilesPatchSchema.parse(await c.req.json());
  const validIds = await validateOwnedProfileIds(user.id, body.profileIds);
  const db = getDb();

  if (!validIds.includes(existing.profileId)) {
    try {
      await db
        .update(savedUrls)
        .set({ profileId: validIds[0], updatedAt: new Date() })
        .where(and(eq(savedUrls.id, id), eq(savedUrls.userId, user.id)));
    } catch (error) {
      const code = (error as { code?: string; cause?: { code?: string } } | null)?.cause?.code
        ?? (error as { code?: string } | null)?.code;
      if (code === "23505") {
        throw new ApiError(409, "conflict", "This URL already exists in the target profile.");
      }
      throw error;
    }
  }

  await db
    .delete(savedUrlProfiles)
    .where(
      and(eq(savedUrlProfiles.savedUrlId, id), notInArray(savedUrlProfiles.profileId, validIds))
    );
  await db
    .insert(savedUrlProfiles)
    .values(validIds.map((profileId) => ({ savedUrlId: id, profileId })))
    .onConflictDoNothing({ target: [savedUrlProfiles.savedUrlId, savedUrlProfiles.profileId] });

  return ok({ id, profileIds: validIds });
});

items.delete("/:id", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const id = c.req.param("id");
  await loadOwnedItem(user.id, profile.id, id);
  const db = getDb();
  await db.delete(savedUrls).where(and(eq(savedUrls.id, id), eq(savedUrls.userId, user.id)));
  return ok({ id });
});

items.post("/:id/refetch", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const id = c.req.param("id");
  const db = getDb();
  const existing = await loadOwnedItem(user.id, profile.id, id);

  const result = await fetchUrlMetadata(existing.url);

  const [updated] = await db
    .update(savedUrls)
    .set(
      result.status === "success"
        ? {
            title: result.metadata.title,
            description: result.metadata.description,
            faviconUrl: result.metadata.faviconUrl,
            ogImageUrl: result.metadata.ogImageUrl,
            extractedText: result.metadata.extractedText,
            contentLanguage: result.metadata.contentLanguage,
            estimatedReadMinutes: result.metadata.estimatedReadMinutes,
            fetchStatus: "success" as const,
            fetchError: null,
            updatedAt: new Date(),
          }
        : {
            fetchStatus: "error" as const,
            fetchError: result.error,
            updatedAt: new Date(),
          }
    )
    .where(and(eq(savedUrls.id, id), eq(savedUrls.userId, user.id), savedUrlInProfile(profile.id)))
    .returning();

  return ok(serializeSavedUrl(updated));
});

items.post("/:id/summarize", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const id = parseUuidParam(c.req.param("id"), "item ID");
  const result = await summarizeItem(user.id, id, profile.id);
  return ok(result);
});

const IMAGE_FETCH_TIMEOUT_MS = 8000;

/**
 * Streams the item's preview image straight through (never persisted here —
 * `og_image_url` only gets written by `refetch`). For x.com/twitter.com items
 * where og:image is blocked at the source, falls back to fxtwitter.com to
 * resolve an image URL on the fly.
 */
items.get("/:id/image", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const row = await loadOwnedItem(user.id, profile.id, c.req.param("id"));

  let imageUrl = row.ogImageUrl;
  if (!imageUrl) {
    const fxUrl = toFxTwitterUrl(row.url);
    if (fxUrl) {
      const result = await fetchUrlMetadata(fxUrl);
      if (result.status === "success" && result.metadata.ogImageUrl) {
        imageUrl = result.metadata.ogImageUrl;
      }
    }
  }
  if (!imageUrl) throw new NotFoundError("Image");

  let imageResponse: Response;
  try {
    const result = await fetchSafeExternal(imageUrl, {
      signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS),
      headers: { "User-Agent": "HazyBot/1.0 (+https://hazy.app; link preview fetcher)" },
    });
    imageResponse = result.response;
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    throw new ApiError(502, "image_fetch_failed", "Could not fetch the image.");
  }
  if (!imageResponse.ok || !imageResponse.body) {
    throw new ApiError(502, "image_fetch_failed", "Could not fetch the image.");
  }

  const contentType = imageResponse.headers.get("content-type") ?? "application/octet-stream";
  const ext = contentType.split("/")[1]?.split(";")[0] || "jpg";
  const filename = `${row.domain ?? "image"}-${row.id.slice(0, 8)}.${ext}`;

  return new Response(imageResponse.body, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
});
