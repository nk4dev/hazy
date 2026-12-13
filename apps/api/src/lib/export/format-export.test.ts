import { describe, expect, it } from "vitest";
import {
  buildContentDisposition,
  deltaToMarkdown,
  formatCollectionExport,
  formatItemsExport,
} from "./format-export";

const now = new Date("2026-12-13T00:00:00.000Z");

const baseRow = {
  id: "11111111-1111-4111-8111-111111111111",
  userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  profileId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  url: "https://example.com/article",
  normalizedUrl: "https://example.com/article",
  domain: "example.com",
  title: 'Article: "Quoted"\nTitle',
  description: "A concise description.",
  faviconUrl: null,
  ogImageUrl: null,
  summary: "High-level summary.",
  tags: ["ai", "gemini"],
  extractedText: "Detailed extracted article body.",
  contentLanguage: "en",
  estimatedReadMinutes: 4,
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
  relatedNoteId: "22222222-2222-4222-8222-222222222222",
  projectId: null,
  summaryLines: ["Bullet 1", "Bullet 2"],
};

const baseNote = {
  id: "22222222-2222-4222-8222-222222222222",
  userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  collectionId: null,
  projectId: null,
  title: "Reading Note",
  status: "draft" as const,
  tags: [],
  blocks: [],
  body: [
    { insert: "Key Takeaway" },
    { insert: "\n", attributes: { header: 2 } },
    { insert: "Hello " },
    { insert: "Gemini", attributes: { bold: true } },
    { insert: "\n" },
  ],
  suggestions: [],
  sources: [],
  links: [],
  flags: [],
  createdAt: now,
  updatedAt: now,
};

describe("format-export", () => {
  it("escapes frontmatter values and converts Delta notes to Markdown", () => {
    const md = deltaToMarkdown(baseNote.body);
    expect(md).toBe("## Key Takeaway\nHello **Gemini**");

    const result = formatItemsExport([{ row: baseRow, note: baseNote }], {
      format: "md",
      includeContent: true,
      includeNotes: true,
      profileName: "work",
    });

    expect(result.contentType).toBe("text/markdown; charset=utf-8");
    expect(result.body).toContain('title: "Article: \\"Quoted\\" Title"');
    expect(result.body).toContain('profile: "work"');
    expect(result.body).toContain("source_count: 1");
    expect(result.body).toContain("### Summary");
    expect(result.body).toContain("- Bullet 1");
    expect(result.body).toContain("### Linked Note: Reading Note");
    expect(result.body).toContain("Hello **Gemini**");
    expect(result.body).toContain("### Content\n\nDetailed extracted article body.");
  });

  it("omits extractedText when includeContent is false in both md and json", () => {
    const mdResult = formatItemsExport([{ row: baseRow, note: baseNote }], {
      format: "md",
      includeContent: false,
      includeNotes: true,
      profileName: "private",
    });
    expect(mdResult.body).not.toContain("Detailed extracted article body.");
    expect(mdResult.body).toContain("### Summary");
    expect(mdResult.body).toContain("### Linked Note: Reading Note");

    const jsonResult = formatItemsExport([{ row: baseRow, note: baseNote }], {
      format: "json",
      includeContent: false,
      includeNotes: false,
      profileName: "private",
    });
    expect(jsonResult.contentType).toBe("application/json; charset=utf-8");
    const parsed = JSON.parse(jsonResult.body);
    expect(parsed.sourceCount).toBe(1);
    expect(parsed.items[0].extractedText).toBeUndefined();
    expect(parsed.items[0].note).toBeUndefined();
  });

  it("formats collection JSON losslessly and encodes UTF-8 Content-Disposition", () => {
    const collection = {
      id: "33333333-3333-4333-8333-333333333333",
      userId: baseRow.userId,
      profileId: baseRow.profileId,
      name: "日本語: コレクション",
      description: "Desc",
      color: null,
      summary: "Collection summary",
      summaryUpdatedAt: now,
      tone: "neutral",
      createdAt: now,
      updatedAt: now,
    };

    const result = formatCollectionExport(collection, [{ row: baseRow, note: baseNote }], {
      format: "json",
      includeContent: true,
      includeNotes: true,
      profileName: "private",
    });
    const parsed = JSON.parse(result.body);
    expect(parsed.collection.name).toBe("日本語: コレクション");
    expect(parsed.collection.summary).toBe("Collection summary");
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].extractedText).toBe("Detailed extracted article body.");
    expect(parsed.items[0].note.markdown).toContain("Hello **Gemini**");

    const header = buildContentDisposition(result.filenameBase, "md");
    expect(header).toContain("filename*=UTF-8''");
    expect(header).toContain(encodeURIComponent("日本語-コレクション.md"));
  });
});
