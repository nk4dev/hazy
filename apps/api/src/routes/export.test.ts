import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "@/app";

const mockState = vi.hoisted(() => ({
  authenticated: true,
  user: {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    clerkId: "user_123",
    email: "test@example.com",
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
  savedUrlsFindFirst: vi.fn(),
  savedUrlsFindMany: vi.fn(),
  collectionsFindFirst: vi.fn(),
  collectionItemsFindMany: vi.fn(),
  notesFindMany: vi.fn(),
}));

vi.mock("@/lib/auth/api-token", () => ({
  API_TOKEN_PREFIX: "hz_",
  resolveApiToken: vi.fn(),
  isConnectedOrigin: vi.fn(async () => false),
}));

vi.mock("@/lib/auth/better-auth", () => ({
  getBetterAuth: vi.fn(),
  resolveBetterAuthSession: vi.fn(async () => null),
}));

vi.mock("@/lib/auth/current-user", () => ({
  authenticate: vi.fn(async () => (mockState.authenticated ? mockState.user.clerkId : null)),
  resolveUser: vi.fn(async () => mockState.user),
}));

vi.mock("@/lib/auth/profile", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/profile")>();
  return {
    ...actual,
    resolveActiveProfile: vi.fn(async () => mockState.profile),
    savedUrlInProfile: vi.fn(() => ({})),
    collectionInProfile: vi.fn(() => ({})),
  };
});

vi.mock("@/db", () => ({
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({}),
      }),
    }),
    query: {
      savedUrls: {
        findFirst: mockState.savedUrlsFindFirst,
        findMany: mockState.savedUrlsFindMany,
      },
      collections: {
        findFirst: mockState.collectionsFindFirst,
      },
      collectionItems: {
        findMany: mockState.collectionItemsFindMany,
      },
      notes: {
        findMany: mockState.notesFindMany,
      },
    },
  }),
}));

const ITEM_ID = "11111111-1111-4111-8111-111111111111";
const COLLECTION_ID = "33333333-3333-4333-8333-333333333333";
const now = new Date("2026-12-13T00:00:00.000Z");

const sampleItem = {
  id: ITEM_ID,
  userId: mockState.user.id,
  profileId: mockState.profile.id,
  url: "https://example.com/article",
  normalizedUrl: "https://example.com/article",
  domain: "example.com",
  title: "日本語テスト記事",
  description: "Description",
  faviconUrl: null,
  ogImageUrl: null,
  summary: "Short summary",
  tags: ["gemini"],
  extractedText: "Extracted body content",
  contentLanguage: "ja",
  estimatedReadMinutes: 3,
  fetchStatus: "success" as const,
  fetchError: null,
  searchVector: "",
  createdAt: now,
  updatedAt: now,
  kind: "article" as const,
  points: [],
  suggestedTags: [],
  durationLabel: null,
  quoteCandidates: 0,
  relatedNoteId: null,
  projectId: null,
  summaryLines: [],
};

describe("/v1/export routes", () => {
  const app = createApp();

  beforeEach(() => {
    mockState.authenticated = true;
    mockState.savedUrlsFindFirst.mockReset();
    mockState.savedUrlsFindMany.mockReset();
    mockState.collectionsFindFirst.mockReset();
    mockState.collectionItemsFindMany.mockReset();
    mockState.notesFindMany.mockReset();
  });

  it("returns 401 when unauthenticated", async () => {
    mockState.authenticated = false;
    const res = await app.request(`/v1/export/items/${ITEM_ID}`);
    expect(res.status).toBe(401);
  });

  it("returns 400 validation_error for malformed UUIDs or invalid ids query", async () => {
    const resItem = await app.request("/v1/export/items/not-a-uuid", {
      headers: { Authorization: "Bearer test" },
    });
    expect(resItem.status).toBe(400);

    const resCol = await app.request("/v1/export/collections/not-a-uuid", {
      headers: { Authorization: "Bearer test" },
    });
    expect(resCol.status).toBe(400);

    const resMissing = await app.request("/v1/export/items", {
      headers: { Authorization: "Bearer test" },
    });
    expect(resMissing.status).toBe(400);

    const resBadIds = await app.request("/v1/export/items?ids=bad-uuid", {
      headers: { Authorization: "Bearer test" },
    });
    expect(resBadIds.status).toBe(400);

    const tooMany = Array.from(
      { length: 101 },
      (_, i) => `11111111-1111-4111-8111-${String(i).padStart(12, "0")}`
    ).join(",");
    const resOverLimit = await app.request(`/v1/export/items?ids=${tooMany}`, {
      headers: { Authorization: "Bearer test" },
    });
    expect(resOverLimit.status).toBe(400);
  });

  it("returns 404 when item or collection is not owned by the active user/profile", async () => {
    mockState.savedUrlsFindFirst.mockResolvedValue(undefined);
    const resItem = await app.request(`/v1/export/items/${ITEM_ID}`, {
      headers: { Authorization: "Bearer test" },
    });
    expect(resItem.status).toBe(404);

    mockState.collectionsFindFirst.mockResolvedValue(undefined);
    const resCol = await app.request(`/v1/export/collections/${COLLECTION_ID}`, {
      headers: { Authorization: "Bearer test" },
    });
    expect(resCol.status).toBe(404);
  });

  it("exports an item as Markdown with UTF-8 Content-Disposition and respects includeContent=false", async () => {
    mockState.savedUrlsFindFirst.mockResolvedValue(sampleItem);
    const res = await app.request(`/v1/export/items/${ITEM_ID}?format=md&includeContent=false`, {
      headers: { Authorization: "Bearer test" },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(res.headers.get("content-disposition")).toContain(
      `filename*=UTF-8''${encodeURIComponent("日本語テスト記事.md")}`
    );
    const text = await res.text();
    expect(text).toContain("Short summary");
    expect(text).not.toContain("Extracted body content");
  });

  it("exports batch items and collections as JSON", async () => {
    mockState.savedUrlsFindMany.mockResolvedValue([sampleItem]);
    const resBatch = await app.request(`/v1/export/items?ids=${ITEM_ID}&format=json`, {
      headers: { Authorization: "Bearer test" },
    });
    expect(resBatch.status).toBe(200);
    expect(resBatch.headers.get("content-type")).toBe("application/json; charset=utf-8");
    const batchJson = (await resBatch.json()) as { sourceCount: number; items: { id: string }[] };
    expect(batchJson.sourceCount).toBe(1);
    expect(batchJson.items[0].id).toBe(ITEM_ID);

    mockState.collectionsFindFirst.mockResolvedValue({
      id: COLLECTION_ID,
      userId: mockState.user.id,
      profileId: mockState.profile.id,
      name: "Collection",
      description: null,
      color: null,
      summary: null,
      summaryUpdatedAt: null,
      tone: "neutral",
      createdAt: now,
      updatedAt: now,
    });
    mockState.collectionItemsFindMany.mockResolvedValue([{ savedUrl: sampleItem }]);

    const resCol = await app.request(`/v1/export/collections/${COLLECTION_ID}?format=json`, {
      headers: { Authorization: "Bearer test" },
    });
    expect(resCol.status).toBe(200);
    const colJson = (await resCol.json()) as {
      collection: { id: string };
      items: { extractedText?: string }[];
    };
    expect(colJson.collection.id).toBe(COLLECTION_ID);
    expect(colJson.items[0].extractedText).toBe("Extracted body content");
  });
});
