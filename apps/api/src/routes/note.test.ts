import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "@/app";

const mockState = vi.hoisted(() => ({
  authenticated: true,
  user: {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    clerkId: "user_123",
    email: "test@example.com",
    emailVerified: true,
    displayName: "Tester",
    avatarUrl: null,
    createdAt: new Date("2026-12-13T00:00:00.000Z"),
    updatedAt: new Date("2026-12-13T00:00:00.000Z"),
  },
  profile: {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    name: "private",
    createdAt: new Date("2026-12-13T00:00:00.000Z"),
    updatedAt: new Date("2026-12-13T00:00:00.000Z"),
  },
  listItems: vi.fn(),
  getItem: vi.fn(),
  addItem: vi.fn(),
  listProjects: vi.fn(),
  getProject: vi.fn(),
  listNotes: vi.fn(),
  getNote: vi.fn(),
  buildGeminiItemExport: vi.fn(),
}));

vi.mock("@/lib/auth/api-token", () => ({
  API_TOKEN_PREFIX: "hz_",
  resolveApiToken: vi.fn(),
  isConnectedOrigin: vi.fn(async () => false),
}));

vi.mock("@/lib/auth/better-auth", () => ({
  getBetterAuth: vi.fn(),
  resolveBetterAuthSession: vi.fn(async () =>
    mockState.authenticated ? mockState.user : null
  ),
}));

vi.mock("@/lib/auth/current-user", () => ({
  authenticate: vi.fn(async () => null),
  resolveUser: vi.fn(),
}));

vi.mock("@/lib/auth/profile", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/profile")>();
  return {
    ...actual,
    resolveActiveProfile: vi.fn(async () => mockState.profile),
  };
});

vi.mock("@/lib/note/repo", () => ({
  listItems: mockState.listItems,
  listImportable: vi.fn(async () => []),
  getItem: mockState.getItem,
  addItem: mockState.addItem,
  addMemo: vi.fn(),
  updateItem: vi.fn(),
  deleteItem: vi.fn(),
  finishReading: vi.fn(),
  listProjects: mockState.listProjects,
  getProject: mockState.getProject,
  addProject: vi.fn(),
  updateProject: vi.fn(),
  deleteProject: vi.fn(),
  listNotes: mockState.listNotes,
  getNote: mockState.getNote,
  addNote: vi.fn(),
  updateNote: vi.fn(),
  deleteNote: vi.fn(),
  appendParagraph: vi.fn(),
  acceptSuggestion: vi.fn(),
  dismissSuggestion: vi.fn(),
  listTags: vi.fn(async () => []),
  getInsightProfile: vi.fn(async () => null),
  buildInsightProfile: vi.fn(),
  runSearchChat: vi.fn(async () => ({ answer: "ok", sources: [], llm: false })),
  buildExport: vi.fn(),
  buildGeminiItemExport: mockState.buildGeminiItemExport,
  buildGeminiProjectExport: vi.fn(),
}));

const ITEM_ID = "11111111-1111-4111-8111-111111111111";

describe("/v1/note routes", () => {
  const app = createApp();

  beforeEach(() => {
    mockState.authenticated = true;
    mockState.listItems.mockReset();
    mockState.getItem.mockReset();
    mockState.addItem.mockReset();
    mockState.listProjects.mockReset();
    mockState.getProject.mockReset();
    mockState.listNotes.mockReset();
    mockState.getNote.mockReset();
    mockState.buildGeminiItemExport.mockReset();
  });

  it("returns 401 when unauthenticated", async () => {
    mockState.authenticated = false;
    const res = await app.request("/v1/note/items");
    expect(res.status).toBe(401);
  });

  it("returns 400 for invalid UUIDs and invalid item payload", async () => {
    const badUuid = await app.request("/v1/note/items/not-a-uuid");
    expect(badUuid.status).toBe(400);

    const badPost = await app.request("/v1/note/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(badPost.status).toBe(400);
  });

  it("returns 404 when item, project, or note is missing", async () => {
    mockState.getItem.mockResolvedValue(undefined);
    const resItem = await app.request(`/v1/note/items/${ITEM_ID}`);
    expect(resItem.status).toBe(404);

    mockState.getProject.mockResolvedValue(undefined);
    const resProject = await app.request(`/v1/note/projects/${ITEM_ID}`);
    expect(resProject.status).toBe(404);

    mockState.getNote.mockResolvedValue(undefined);
    const resNote = await app.request(`/v1/note/notes/${ITEM_ID}`);
    expect(resNote.status).toBe(404);
  });

  it("returns 200/201 for valid items and Gemini export", async () => {
    mockState.listItems.mockResolvedValue([{ id: ITEM_ID, title: "Sample" }]);
    const resList = await app.request("/v1/note/items");
    expect(resList.status).toBe(200);
    const listBody = (await resList.json()) as { data: { id: string }[] };
    expect(listBody.data[0].id).toBe(ITEM_ID);

    mockState.addItem.mockResolvedValue({ id: ITEM_ID, title: "Created" });
    const resCreate = await app.request("/v1/note/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://example.com" }),
    });
    expect(resCreate.status).toBe(201);

    mockState.buildGeminiItemExport.mockResolvedValue({
      body: "# Sample\n",
      contentType: "text/markdown; charset=utf-8",
      filenameBase: "Sample",
    });
    const resExport = await app.request(`/v1/note/export/gemini?kind=item&id=${ITEM_ID}&format=md`);
    expect(resExport.status).toBe(200);
    expect(resExport.headers.get("content-disposition")).toContain("Sample.md");
    expect(await resExport.text()).toBe("# Sample\n");
  });
});
