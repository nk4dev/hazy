import { describe, expect, it } from "vitest";
import {
  buildContentDisposition,
  formatGeminiItemExport,
  formatGeminiProjectExport,
} from "./gemini-export";

const now = new Date("2026-12-13T00:00:00.000Z");

describe("gemini-export", () => {
  it("formats an item as structured Markdown with linked note and respects includeContent", () => {
    const entry = {
      row: {
        id: "11111111-1111-4111-8111-111111111111",
        url: "https://example.com/post",
        domain: "example.com",
        title: "Sample Article: Part 1",
        description: "Short description",
        summary: "Summary paragraph",
        summaryLines: ["Line 1", "Line 2"],
        points: ["Point A"],
        tags: ["ai", "notes"],
        contentLanguage: "ja",
        estimatedReadMinutes: 5,
        extractedText: "Full article body text.",
        createdAt: now,
        updatedAt: now,
      },
      note: {
        id: "22222222-2222-4222-8222-222222222222",
        title: "My Note",
        body: [{ insert: "Hello " }, { insert: "world", attributes: { bold: true } }, { insert: "\n" }],
        updatedAt: now,
      },
    };

    const full = formatGeminiItemExport(entry, { format: "md", includeContent: true });
    expect(full.body).toContain('title: "Sample Article: Part 1"');
    expect(full.body).toContain("### Summary");
    expect(full.body).toContain("### Key Points");
    expect(full.body).toContain("### Linked Note: My Note");
    expect(full.body).toContain("Hello **world**");
    expect(full.body).toContain("### Content\n\nFull article body text.");

    const compact = formatGeminiItemExport(entry, { format: "md", includeContent: false });
    expect(compact.body).not.toContain("Full article body text.");
  });

  it("formats a project as JSON and builds UTF-8 Content-Disposition", () => {
    const project = {
      id: "33333333-3333-4333-8333-333333333333",
      name: "日本語プロジェクト",
      description: "Research notes",
      createdAt: now,
    };
    const result = formatGeminiProjectExport(
      project,
      [],
      [
        {
          id: "44444444-4444-4444-8444-444444444444",
          title: "Draft",
          body: [{ insert: "Draft text\n" }],
          updatedAt: now,
        },
      ],
      { format: "json", includeContent: true }
    );

    const parsed = JSON.parse(result.body);
    expect(parsed.project.name).toBe("日本語プロジェクト");
    expect(parsed.notes).toHaveLength(1);
    expect(parsed.notes[0].markdown).toBe("Draft text");

    const header = buildContentDisposition(result.filenameBase, "json");
    expect(header).toContain("filename*=UTF-8''");
    expect(header).toContain(encodeURIComponent("日本語プロジェクト.json"));
  });
});
