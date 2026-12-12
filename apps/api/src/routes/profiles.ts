import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { getDb } from "@/db";
import { profiles } from "@/db/schema";
import { ApiError, NotFoundError, ValidationError } from "@/lib/api/errors";
import { parseUuidParam } from "@/lib/api/params";
import { ok } from "@/lib/api/response";
import { ensureUserProfiles, type AppProfile } from "@/lib/auth/profile";
import type { AppEnv } from "@/types/hono";

const createProfileSchema = z.object({
  name: z.string().trim().min(1).max(100),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(100),
});

function serializeProfile(row: AppProfile) {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const profilesRoute = new Hono<AppEnv>();

profilesRoute.get("/", async (c) => {
  const user = c.get("user");
  const list = await ensureUserProfiles(user.id);
  return ok({ profiles: list.map(serializeProfile) });
});

profilesRoute.post("/", async (c) => {
  const user = c.get("user");
  const body = createProfileSchema.parse(await c.req.json());
  const db = getDb();

  const existing = await db.query.profiles.findFirst({
    where: and(eq(profiles.userId, user.id), eq(profiles.name, body.name)),
  });
  if (existing) {
    throw new ApiError(409, "conflict", `Profile "${body.name}" already exists.`);
  }

  const [created] = await db
    .insert(profiles)
    .values({ userId: user.id, name: body.name })
    .returning();

  return ok({ profile: serializeProfile(created) }, { status: 201 });
});

profilesRoute.patch("/:id", async (c) => {
  const user = c.get("user");
  const id = parseUuidParam(c.req.param("id"), "profile ID");
  const body = updateProfileSchema.parse(await c.req.json());
  const db = getDb();

  const target = await db.query.profiles.findFirst({
    where: and(eq(profiles.id, id), eq(profiles.userId, user.id)),
  });
  if (!target) throw new NotFoundError("Profile");

  if (body.name !== target.name) {
    const dup = await db.query.profiles.findFirst({
      where: and(eq(profiles.userId, user.id), eq(profiles.name, body.name)),
    });
    if (dup) {
      throw new ApiError(409, "conflict", `Profile "${body.name}" already exists.`);
    }
  }

  const [updated] = await db
    .update(profiles)
    .set({ name: body.name, updatedAt: new Date() })
    .where(and(eq(profiles.id, id), eq(profiles.userId, user.id)))
    .returning();

  return ok({ profile: serializeProfile(updated) });
});

profilesRoute.delete("/:id", async (c) => {
  const user = c.get("user");
  const id = parseUuidParam(c.req.param("id"), "profile ID");
  const db = getDb();

  const all = await ensureUserProfiles(user.id);
  if (all.length <= 1) {
    throw new ValidationError("Cannot delete the last remaining profile.");
  }

  const [deleted] = await db
    .delete(profiles)
    .where(and(eq(profiles.id, id), eq(profiles.userId, user.id)))
    .returning();

  if (!deleted) throw new NotFoundError("Profile");
  return ok({ ok: true });
});
