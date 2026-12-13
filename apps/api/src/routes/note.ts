import { Hono } from "hono";
import { z } from "zod";
import { NotFoundError, ValidationError } from "@/lib/api/errors";
import { parseUuidParam } from "@/lib/api/params";
import { ok } from "@/lib/api/response";
import { buildContentDisposition, type GeminiExportFormat } from "@/lib/note/gemini-export";
import { isDelta } from "@/lib/note/note-delta";
import {
  acceptSuggestion,
  addItem,
  addMemo,
  createNote,
  createProject,
  appendParagraph,
  buildExport,
  buildGeminiItemExport,
  buildGeminiProjectExport,
  buildInsightProfile,
  deleteItem,
  deleteNote,
  deleteProject,
  dismissSuggestion,
  finishReading,
  getInsightProfile,
  getItem,
  getNote,
  getProject,
  listImportable,
  listItems,
  listNotes,
  listProjects,
  listTags,
  runSearchChat,
  updateItem,
  updateNote,
  updateProject,
} from "@/lib/note/repo";
import type { ExportFormat, InsightProfile, NoteStatus } from "@/lib/note/types";
import type { AppEnv } from "@/types/hono";

export const noteRoute = new Hono<AppEnv>();

const EMPTY_INSIGHT: InsightProfile = {
  projectId: "",
  generatedLabel: "",
  llm: false,
  stats: {
    noteCount: 0,
    noteCharTotal: 0,
    noteCharAvg: 0,
    notesLast30d: 0,
    urlCount: 0,
    urlReadCount: 0,
    topDomains: [],
    kindMix: [],
    topTags: [],
    languageMix: [],
    span: null,
  },
  profile: "",
  themes: [],
  leanings: [],
  blindSpots: [],
  nextSteps: [],
};

const EXPORT_FORMATS: ExportFormat[] = ["blog", "memo", "bullets"];

// ── Items ──────────────────────────────────────────────────

noteRoute.get("/items", async (c) => {
  const user = c.get("user");
  return ok(await listItems(user.id));
});

noteRoute.get("/items/importable", async (c) => {
  const user = c.get("user");
  return ok(await listImportable(user.id));
});

const createItemSchema = z
  .object({
    url: z.string().trim().optional(),
    text: z.string().trim().optional(),
  })
  .refine((v) => Boolean(v.text || v.url), "url or text is required");

noteRoute.post("/items", async (c) => {
  const user = c.get("user");
  const body = createItemSchema.parse(await c.req.json());
  if (body.text) {
    return ok(await addMemo(user.id, body.text), { status: 201 });
  }
  return ok(await addItem(user.id, body.url as string), { status: 201 });
});

noteRoute.get("/items/:id", async (c) => {
  const user = c.get("user");
  const id = parseUuidParam(c.req.param("id"), "item ID");
  const item = await getItem(user.id, id);
  if (!item) throw new NotFoundError("Item");
  return ok(item);
});

const patchItemSchema = z.object({
  title: z.string().optional(),
  tags: z.array(z.string()).optional(),
  projectId: z.string().uuid().nullable().optional(),
  summary: z.array(z.string()).optional(),
  points: z.array(z.string()).optional(),
});

noteRoute.patch("/items/:id", async (c) => {
  const user = c.get("user");
  const id = parseUuidParam(c.req.param("id"), "item ID");
  const patch = patchItemSchema.parse(await c.req.json());
  const item = await updateItem(user.id, id, patch);
  if (!item) throw new NotFoundError("Item");
  return ok(item);
});

noteRoute.delete("/items/:id", async (c) => {
  const user = c.get("user");
  const id = parseUuidParam(c.req.param("id"), "item ID");
  const deleted = await deleteItem(user.id, id);
  if (!deleted) throw new NotFoundError("Item");
  return ok({ ok: true });
});

noteRoute.post("/items/:id/read", async (c) => {
  const user = c.get("user");
  const id = parseUuidParam(c.req.param("id"), "item ID");
  const item = await finishReading(user.id, id);
  if (!item) throw new NotFoundError("Item");
  return ok(item);
});

// ── Projects ───────────────────────────────────────────────

noteRoute.get("/projects", async (c) => {
  const user = c.get("user");
  return ok(await listProjects(user.id));
});

const createProjectSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().optional(),
  tone: z.enum(["accent", "neutral"]).optional(),
});

noteRoute.post("/projects", async (c) => {
  const user = c.get("user");
  const body = createProjectSchema.parse(await c.req.json());
  return ok(
    await createProject(user.id, body.name, {
      description: body.description,
      tone: body.tone,
    }),
    { status: 201 }
  );
});

noteRoute.get("/projects/:id", async (c) => {
  const user = c.get("user");
  const id = parseUuidParam(c.req.param("id"), "project ID");
  const detail = await getProject(user.id, id);
  if (!detail) throw new NotFoundError("Project");
  return ok(detail);
});

const patchProjectSchema = z.object({
  name: z.string().trim().min(1).optional(),
  description: z.string().nullable().optional(),
  tone: z.enum(["accent", "neutral"]).optional(),
});

noteRoute.patch("/projects/:id", async (c) => {
  const user = c.get("user");
  const id = parseUuidParam(c.req.param("id"), "project ID");
  const patch = patchProjectSchema.parse(await c.req.json());
  const project = await updateProject(user.id, id, patch);
  if (!project) throw new NotFoundError("Project");
  return ok(project);
});

noteRoute.delete("/projects/:id", async (c) => {
  const user = c.get("user");
  const id = parseUuidParam(c.req.param("id"), "project ID");
  const deleted = await deleteProject(user.id, id);
  if (!deleted) throw new NotFoundError("Project");
  return ok({ ok: true });
});

// ── Notes ──────────────────────────────────────────────────

noteRoute.get("/notes", async (c) => {
  const user = c.get("user");
  return ok(await listNotes(user.id));
});

noteRoute.post("/notes", async (c) => {
  const user = c.get("user");
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const note = await createNote(user.id, {
    title: typeof body.title === "string" ? body.title : undefined,
    projectId: typeof body.projectId === "string" ? body.projectId : undefined,
    text: typeof body.text === "string" ? body.text : undefined,
    body: isDelta(body.body) ? body.body : undefined,
    suggestions: Array.isArray(body.suggestions) ? body.suggestions : undefined,
    tags: Array.isArray(body.tags) ? body.tags : undefined,
    status: body.status === "done" || body.status === "draft" ? body.status : undefined,
    sources: Array.isArray(body.sources) ? body.sources : undefined,
  });
  return ok(note, { status: 201 });
});

noteRoute.get("/notes/:id", async (c) => {
  const user = c.get("user");
  const id = parseUuidParam(c.req.param("id"), "note ID");
  const note = await getNote(user.id, id);
  if (!note) throw new NotFoundError("Note");
  return ok(note);
});

noteRoute.patch("/notes/:id", async (c) => {
  const user = c.get("user");
  const id = parseUuidParam(c.req.param("id"), "note ID");
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;

  if (typeof body.text === "string" && Object.keys(body).length === 1) {
    const text = body.text.trim();
    if (!text) throw new ValidationError("text is required.");
    const note = await appendParagraph(user.id, id, text);
    if (!note) throw new NotFoundError("Note");
    return ok(note);
  }

  const patch: Parameters<typeof updateNote>[2] = {};
  if (typeof body.title === "string") patch.title = body.title;
  if (body.status === "draft" || body.status === "done") patch.status = body.status as NoteStatus;
  if (typeof body.projectId === "string" || body.projectId === null) {
    patch.projectId = body.projectId ?? "";
  }
  if (isDelta(body.body)) patch.body = body.body;
  if (Array.isArray(body.suggestions)) patch.suggestions = body.suggestions;
  if (Array.isArray(body.tags)) patch.tags = body.tags;
  if (Array.isArray(body.sources)) patch.sources = body.sources;

  const note = await updateNote(user.id, id, patch);
  if (!note) throw new NotFoundError("Note");
  return ok(note);
});

noteRoute.delete("/notes/:id", async (c) => {
  const user = c.get("user");
  const id = parseUuidParam(c.req.param("id"), "note ID");
  const deleted = await deleteNote(user.id, id);
  if (!deleted) throw new NotFoundError("Note");
  return ok({ ok: true });
});

const suggestionSchema = z.object({
  id: z.string().min(1),
  action: z.enum(["accept", "dismiss"]),
});

noteRoute.post("/notes/:id/suggestion", async (c) => {
  const user = c.get("user");
  const id = parseUuidParam(c.req.param("id"), "note ID");
  const body = suggestionSchema.parse(await c.req.json());
  const note =
    body.action === "accept"
      ? await acceptSuggestion(user.id, id, body.id)
      : await dismissSuggestion(user.id, id, body.id);
  if (!note) throw new NotFoundError("Note");
  return ok(note);
});

// ── Tags ───────────────────────────────────────────────────

noteRoute.get("/tags", async (c) => {
  const user = c.get("user");
  return ok(await listTags(user.id));
});

// ── Analyze ────────────────────────────────────────────────

noteRoute.get("/analyze", async (c) => {
  const user = c.get("user");
  const projectId = c.req.query("project") ?? undefined;
  return ok((await getInsightProfile(user.id, projectId)) ?? EMPTY_INSIGHT);
});

noteRoute.post("/analyze", async (c) => {
  const user = c.get("user");
  const body = (await c.req.json().catch(() => ({}))) as { projectId?: unknown };
  const projectId = typeof body.projectId === "string" ? body.projectId : undefined;
  return ok(await buildInsightProfile(user.id, projectId));
});

// ── Search Chat ────────────────────────────────────────────

noteRoute.post("/search/chat", async (c) => {
  const user = c.get("user");
  const body = (await c.req.json().catch(() => ({}))) as {
    query?: unknown;
    history?: unknown;
  };
  const query = typeof body.query === "string" ? body.query.trim() : "";
  if (!query) return ok({ answer: "", sources: [], llm: false });

  const history = Array.isArray(body.history)
    ? body.history
        .filter(
          (t): t is { role: "user" | "assistant"; content: string } =>
            Boolean(t) &&
            typeof t === "object" &&
            ((t as { role?: unknown }).role === "user" ||
              (t as { role?: unknown }).role === "assistant") &&
            typeof (t as { content?: unknown }).content === "string"
        )
        .slice(-6)
    : undefined;

  return ok(await runSearchChat(user.id, query, history));
});

// ── Export ─────────────────────────────────────────────────

noteRoute.get("/export", async (c) => {
  const user = c.get("user");
  const noteId = c.req.query("noteId") ?? "";
  const fmt = c.req.query("format") as ExportFormat | undefined;
  const format = fmt && EXPORT_FORMATS.includes(fmt) ? fmt : "blog";
  return ok(await buildExport(user.id, noteId, format));
});

noteRoute.post("/export", async (c) => {
  const user = c.get("user");
  const body = (await c.req.json().catch(() => ({}))) as {
    noteId?: unknown;
    format?: unknown;
  };
  const noteId = typeof body.noteId === "string" ? body.noteId : "";
  const format: ExportFormat = EXPORT_FORMATS.includes(body.format as ExportFormat)
    ? (body.format as ExportFormat)
    : "blog";
  const draft = await buildExport(user.id, noteId, format);
  return ok({
    ...draft,
    exportedTo: format === "memo" ? "社内共有 (clipboard)" : "Markdown (download)",
  });
});

const geminiQuerySchema = z.object({
  kind: z.enum(["item", "project"]),
  id: z.string().uuid(),
  format: z.enum(["md", "json"]).default("md"),
  includeContent: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
});

noteRoute.get("/export/gemini", async (c) => {
  const user = c.get("user");
  const { kind, id, format, includeContent } = geminiQuerySchema.parse({
    kind: c.req.query("kind"),
    id: c.req.query("id"),
    format: c.req.query("format"),
    includeContent: c.req.query("includeContent"),
  });

  const result =
    kind === "item"
      ? await buildGeminiItemExport(user.id, id, { format, includeContent })
      : await buildGeminiProjectExport(user.id, id, { format, includeContent });

  if (!result) throw new NotFoundError(kind === "item" ? "Item" : "Project");

  return new Response(new TextEncoder().encode(result.body), {
    status: 200,
    headers: {
      "Content-Type": result.contentType,
      "Content-Disposition": buildContentDisposition(result.filenameBase, format as GeminiExportFormat),
    },
  });
});
