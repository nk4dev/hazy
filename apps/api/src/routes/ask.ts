import { and, asc, eq, notInArray } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { getDb } from "@/db";
import { askMessages, askThreadProfiles, askThreads } from "@/db/schema";
import { runAskPipeline } from "@/lib/ai/ask-pipeline";
import { NotFoundError, ValidationError } from "@/lib/api/errors";
import { parseUuidParam } from "@/lib/api/params";
import { ok } from "@/lib/api/response";
import {
  askThreadInProfile,
  getAskThreadProfileIds,
  validateOwnedProfileIds,
} from "@/lib/auth/profile";
import { serializeSavedUrl } from "@/lib/serializers";
import type { AppEnv } from "@/types/hono";

export const ask = new Hono<AppEnv>();

const askSchema = z.object({
  question: z.string().min(1).max(2000),
  answerLanguageOverride: z.enum(["en", "ja"]).optional(),
  collectionIds: z.array(z.string().uuid()).max(5).optional(),
});

async function loadOwnedThread(userId: string, profileId: string, id: string) {
  parseUuidParam(id, "thread ID");
  const db = getDb();
  const thread = await db.query.askThreads.findFirst({
    where: and(eq(askThreads.id, id), eq(askThreads.userId, userId), askThreadInProfile(profileId)),
  });
  if (!thread) throw new NotFoundError("Thread");
  return thread;
}

ask.post("/", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const { question, answerLanguageOverride, collectionIds } = askSchema.parse(await c.req.json());
  const result = await runAskPipeline({
    user,
    profileId: profile.id,
    question,
    answerLanguageOverride,
    collectionIds,
  });
  return ok(result, { status: 201 });
});

ask.get("/threads", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const db = getDb();
  const rows = await db.query.askThreads.findMany({
    where: and(eq(askThreads.userId, user.id), askThreadInProfile(profile.id)),
    orderBy: (t, { desc }) => [desc(t.updatedAt)],
    limit: 50,
    with: { profileLinks: true },
  });

  return ok({
    items: rows.map((t) => {
      const profileIds = [
        ...new Set([t.profileId, ...t.profileLinks.map((l) => l.profileId)]),
      ];
      return {
        id: t.id,
        title: t.title,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
        profileIds,
      };
    }),
  });
});

ask.get("/threads/:id", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const id = c.req.param("id");
  const thread = await loadOwnedThread(user.id, profile.id, id);
  const db = getDb();

  const [messages, profileIds] = await Promise.all([
    db.query.askMessages.findMany({
      where: eq(askMessages.threadId, id),
      orderBy: [asc(askMessages.createdAt)],
      with: { citations: { with: { savedUrl: true } } },
    }),
    getAskThreadProfileIds(thread.id, thread.profileId),
  ]);

  return ok({
    thread: {
      id: thread.id,
      title: thread.title,
      createdAt: thread.createdAt.toISOString(),
      updatedAt: thread.updatedAt.toISOString(),
      profileIds,
    },
    messages: messages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      modelId: m.modelId,
      usedFallback: m.usedFallback,
      createdAt: m.createdAt.toISOString(),
      citations: m.citations
        .filter((cc): cc is typeof cc & { savedUrl: NonNullable<typeof cc.savedUrl> } =>
          Boolean(cc.savedUrl)
        )
        .map((cc) => {
          const dto = serializeSavedUrl(cc.savedUrl);
          return {
            savedUrlId: cc.savedUrlId,
            title: dto.title,
            domain: dto.domain,
            url: dto.url,
            faviconUrl: dto.faviconUrl,
            snippet: cc.snippet ?? "",
            rank: cc.rank,
          };
        }),
    })),
  });
});

const profilesPatchSchema = z.object({
  profileIds: z.array(z.string().uuid()).min(1),
});

ask.patch("/threads/:id/profiles", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const id = c.req.param("id");
  const thread = await loadOwnedThread(user.id, profile.id, id);
  const body = profilesPatchSchema.parse(await c.req.json());
  const validIds = await validateOwnedProfileIds(user.id, body.profileIds);
  const db = getDb();

  if (!validIds.includes(thread.profileId)) {
    await db
      .update(askThreads)
      .set({ profileId: validIds[0], updatedAt: new Date() })
      .where(and(eq(askThreads.id, id), eq(askThreads.userId, user.id)));
  }

  await db
    .delete(askThreadProfiles)
    .where(
      and(eq(askThreadProfiles.askThreadId, id), notInArray(askThreadProfiles.profileId, validIds))
    );
  await db
    .insert(askThreadProfiles)
    .values(validIds.map((profileId) => ({ askThreadId: id, profileId })))
    .onConflictDoNothing({
      target: [askThreadProfiles.askThreadId, askThreadProfiles.profileId],
    });

  return ok({ id, profileIds: validIds });
});

ask.delete("/threads/:id", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const id = c.req.param("id");
  await loadOwnedThread(user.id, profile.id, id);
  const db = getDb();
  await db.delete(askThreads).where(and(eq(askThreads.id, id), eq(askThreads.userId, user.id)));
  return ok({ id });
});

const messageSchema = z.object({
  question: z.string().min(1).max(2000),
  answerLanguageOverride: z.enum(["en", "ja"]).optional(),
  collectionIds: z.array(z.string().uuid()).max(5).optional(),
});

ask.post("/threads/:id/messages", async (c) => {
  const user = c.get("user");
  const profile = c.get("profile");
  const threadId = parseUuidParam(c.req.param("id"), "thread ID");
  const { question, answerLanguageOverride, collectionIds } = messageSchema.parse(
    await c.req.json()
  );

  try {
    const result = await runAskPipeline({
      user,
      profileId: profile.id,
      question,
      threadId,
      answerLanguageOverride,
      collectionIds,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "Thread not found") {
      throw new ValidationError("Thread not found");
    }
    throw error;
  }
});
