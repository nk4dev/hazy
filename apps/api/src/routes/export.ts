import { and, desc, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { getDb } from "@/db";
import { collectionItems, collections, notes, savedUrls } from "@/db/schema";
import { NotFoundError, ValidationError } from "@/lib/api/errors";
import { parseUuidParam } from "@/lib/api/params";
import { collectionInProfile, savedUrlInProfile } from "@/lib/auth/profile";
import {
  buildContentDisposition,
  type ExportableItem,
  formatCollectionExport,
  formatItemsExport,
} from "@/lib/export/format-export";
import type { AppEnv } from "@/types/hono";

export const exportRoute = new Hono<AppEnv>();

const MAX_BATCH_EXPORT_ITEMS = 100;

const exportQuerySchema = z.object({
  format: z.enum(["md", "json"]).default("md"),
  includeContent: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  includeNotes: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
});

const uuidSchema = z.string().uuid();

function parseExportQuery(c: { req: { query: (key: string) => string | undefined } }) {
  return exportQuerySchema.parse({
    format: c.req.query("format"),
    includeContent: c.req.query("includeContent"),
    includeNotes: c.req.query("includeNotes"),
  });
}

async function attachNotes(
  userId: string,
  rows: (typeof savedUrls.$inferSelect)[],
  includeNotes: boolean
): Promise<ExportableItem[]> {
  if (!includeNotes) {
    return rows.map((row) => ({ row, note: null }));
  }

  const noteIds = [
    ...new Set(rows.map((r) => r.relatedNoteId).filter((id): id is string => Boolean(id))),
  ];
  if (noteIds.length === 0) {
    return rows.map((row) => ({ row, note: null }));
  }

  const db = getDb();
  const noteRows = await db.query.notes.findMany({
    where: and(inArray(notes.id, noteIds), eq(notes.userId, userId)),
  });
  const noteById = new Map(noteRows.map((n) => [n.id, n]));
  return rows.map((row) => ({
    row,
    note: row.relatedNoteId ? (noteById.get(row.relatedNoteId) ?? null) : null,
  }));
}

function buildExportResponse(
  body: string,
  contentType: string,
  filenameBase: string,
  format: "md" | "json"
): Response {
  const bytes = new TextEncoder().encode(body);
  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": buildContentDisposition(filenameBase, format),
    },
  });
}

exportRoute.get("/items", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const options = parseExportQuery(c);

  const rawIds = c.req.query("ids");
  if (!rawIds?.trim()) {
    throw new ValidationError("Query parameter 'ids' is required.");
  }

  const idList = [
    ...new Set(
      rawIds
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    ),
  ];
  if (idList.length === 0 || idList.length > MAX_BATCH_EXPORT_ITEMS) {
    throw new ValidationError(`Provide between 1 and ${MAX_BATCH_EXPORT_ITEMS} item IDs.`);
  }
  for (const id of idList) {
    if (!uuidSchema.safeParse(id).success) {
      throw new ValidationError("All item IDs must be valid UUIDs.");
    }
  }

  const db = getDb();
  const rows = await db.query.savedUrls.findMany({
    where: and(
      inArray(savedUrls.id, idList),
      eq(savedUrls.userId, user.id),
      savedUrlInProfile(profile.id)
    ),
    orderBy: [desc(savedUrls.createdAt)],
  });
  if (rows.length === 0) throw new NotFoundError("Saved URL");

  const items = await attachNotes(user.id, rows, options.includeNotes);
  const { body, contentType, filenameBase } = formatItemsExport(items, {
    ...options,
    profileName: profile.name,
  });
  return buildExportResponse(body, contentType, filenameBase, options.format);
});

exportRoute.get("/items/:id", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const id = parseUuidParam(c.req.param("id"), "item ID");
  const options = parseExportQuery(c);

  const db = getDb();
  const row = await db.query.savedUrls.findFirst({
    where: and(eq(savedUrls.id, id), eq(savedUrls.userId, user.id), savedUrlInProfile(profile.id)),
  });
  if (!row) throw new NotFoundError("Saved URL");

  const items = await attachNotes(user.id, [row], options.includeNotes);
  const { body, contentType, filenameBase } = formatItemsExport(items, {
    ...options,
    profileName: profile.name,
  });
  return buildExportResponse(body, contentType, filenameBase, options.format);
});

exportRoute.get("/collections/:id", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const id = parseUuidParam(c.req.param("id"), "collection ID");
  const options = parseExportQuery(c);

  const db = getDb();
  const collection = await db.query.collections.findFirst({
    where: and(
      eq(collections.id, id),
      eq(collections.userId, user.id),
      collectionInProfile(profile.id)
    ),
  });
  if (!collection) throw new NotFoundError("Collection");

  const linkRows = await db.query.collectionItems.findMany({
    where: eq(collectionItems.collectionId, id),
    with: { savedUrl: true },
    orderBy: (t, { desc: d }) => [d(t.createdAt)],
  });
  const savedRows = linkRows
    .map((r) => r.savedUrl)
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const items = await attachNotes(user.id, savedRows, options.includeNotes);
  const { body, contentType, filenameBase } = formatCollectionExport(collection, items, {
    ...options,
    profileName: profile.name,
  });
  return buildExportResponse(body, contentType, filenameBase, options.format);
});
