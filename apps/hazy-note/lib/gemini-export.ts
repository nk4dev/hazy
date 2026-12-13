import type { DeltaOp } from "@repo/db";
import { deltaToMarkdown } from "./note-delta";

export type GeminiExportFormat = "md" | "json";

export type GeminiExportItemRow = {
  id: string;
  url: string;
  domain: string | null;
  title: string | null;
  description: string | null;
  summary: string | null;
  summaryLines: string[];
  points: string[];
  tags: string[];
  contentLanguage: string | null;
  estimatedReadMinutes: number | null;
  extractedText: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type GeminiExportNoteRow = {
  id: string;
  title: string;
  body: DeltaOp[];
  updatedAt: Date;
};

export type GeminiExportItemEntry = {
  row: GeminiExportItemRow;
  note?: GeminiExportNoteRow | null;
};

export type GeminiExportProjectRow = {
  id: string;
  name: string;
  description: string | null;
  createdAt: Date;
};

export type GeminiExportOptions = {
  format: GeminiExportFormat;
  includeContent: boolean;
};

function yamlString(value: string): string {
  return JSON.stringify(value.replace(/\r?\n/g, " "));
}

function toItemJson(entry: GeminiExportItemEntry, includeContent: boolean) {
  const { row, note } = entry;
  return {
    id: row.id,
    url: row.url,
    domain: row.domain,
    title: row.title,
    description: row.description,
    summary: row.summary,
    summaryLines: row.summaryLines ?? [],
    points: row.points ?? [],
    tags: row.tags ?? [],
    contentLanguage: row.contentLanguage,
    estimatedReadMinutes: row.estimatedReadMinutes,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
    note: note
      ? {
          id: note.id,
          title: note.title,
          markdown: deltaToMarkdown(note.body),
          updatedAt: new Date(note.updatedAt).toISOString(),
        }
      : null,
    ...(includeContent ? { extractedText: row.extractedText } : {}),
  };
}

function formatItemMarkdown(entry: GeminiExportItemEntry, includeContent: boolean): string {
  const { row, note } = entry;
  const heading = row.title?.trim() || row.url;
  const lines: string[] = [`## ${heading}`, ""];

  lines.push(`- **URL**: ${row.url}`);
  if (row.domain) lines.push(`- **Domain**: ${row.domain}`);
  if (row.tags && row.tags.length > 0) lines.push(`- **Tags**: ${row.tags.join(", ")}`);
  if (row.contentLanguage) lines.push(`- **Language**: ${row.contentLanguage}`);
  if (row.estimatedReadMinutes) {
    lines.push(`- **Estimated Read Time**: ${row.estimatedReadMinutes} min`);
  }
  lines.push(`- **Saved At**: ${new Date(row.createdAt).toISOString()}`);

  if (row.description?.trim()) {
    lines.push("", "### Description", "", row.description.trim());
  }

  const trimmedSummary = row.summary?.trim() ?? "";
  const summaryLines = row.summaryLines?.filter((s) => s.trim()) ?? [];
  if (trimmedSummary || summaryLines.length > 0) {
    lines.push("", "### Summary", "");
    if (trimmedSummary) lines.push(trimmedSummary);
    if (summaryLines.length > 0) {
      if (trimmedSummary) lines.push("");
      for (const line of summaryLines) lines.push(`- ${line.trim()}`);
    }
  }

  const points = row.points?.filter((p) => p.trim()) ?? [];
  if (points.length > 0) {
    lines.push("", "### Key Points", "");
    for (const p of points) lines.push(`- ${p.trim()}`);
  }

  if (note) {
    const md = deltaToMarkdown(note.body);
    if (md) {
      lines.push("", `### Linked Note: ${note.title}`, "", md);
    }
  }

  if (includeContent && row.extractedText?.trim()) {
    lines.push("", "### Content", "", row.extractedText.trim());
  }

  return lines.join("\n");
}

export function formatGeminiItemExport(
  entry: GeminiExportItemEntry,
  options: GeminiExportOptions
): { body: string; contentType: string; filenameBase: string } {
  const exportedAt = new Date().toISOString();
  const title = entry.row.title?.trim() || entry.row.domain || "hazy-item";
  const filenameBase =
    entry.row.title?.trim() || entry.row.domain || `item-${entry.row.id.slice(0, 8)}`;

  if (options.format === "json") {
    return {
      body: `${JSON.stringify(
        {
          exportedAt,
          sourceCount: 1,
          items: [toItemJson(entry, options.includeContent)],
        },
        null,
        2
      )}\n`,
      contentType: "application/json; charset=utf-8",
      filenameBase,
    };
  }

  const frontmatter = [
    "---",
    `title: ${yamlString(title)}`,
    `exported_at: ${yamlString(exportedAt)}`,
    "source_count: 1",
    "---",
  ].join("\n");

  return {
    body: `${frontmatter}\n\n# ${title}\n\n${formatItemMarkdown(entry, options.includeContent)}\n`,
    contentType: "text/markdown; charset=utf-8",
    filenameBase,
  };
}

export function formatGeminiProjectExport(
  project: GeminiExportProjectRow,
  entries: GeminiExportItemEntry[],
  projectNotes: GeminiExportNoteRow[],
  options: GeminiExportOptions
): { body: string; contentType: string; filenameBase: string } {
  const exportedAt = new Date().toISOString();
  const filenameBase = project.name.trim() || `project-${project.id.slice(0, 8)}`;

  if (options.format === "json") {
    return {
      body: `${JSON.stringify(
        {
          exportedAt,
          sourceCount: entries.length,
          project: {
            id: project.id,
            name: project.name,
            description: project.description,
            createdAt: new Date(project.createdAt).toISOString(),
          },
          items: entries.map((e) => toItemJson(e, options.includeContent)),
          notes: projectNotes.map((n) => ({
            id: n.id,
            title: n.title,
            markdown: deltaToMarkdown(n.body),
            updatedAt: new Date(n.updatedAt).toISOString(),
          })),
        },
        null,
        2
      )}\n`,
      contentType: "application/json; charset=utf-8",
      filenameBase,
    };
  }

  const frontmatter = [
    "---",
    `title: ${yamlString(project.name)}`,
    `project: ${yamlString(project.name)}`,
    `exported_at: ${yamlString(exportedAt)}`,
    `source_count: ${entries.length}`,
    `note_count: ${projectNotes.length}`,
    "---",
  ].join("\n");

  const headerLines: string[] = [frontmatter, "", `# ${project.name}`];
  if (project.description?.trim()) {
    headerLines.push("", project.description.trim());
  }

  const itemSections = entries
    .map((e) => formatItemMarkdown(e, options.includeContent))
    .join("\n\n---\n\n");

  const noteSections = projectNotes
    .map((n) => {
      const md = deltaToMarkdown(n.body);
      return md ? `## Note: ${n.title}\n\n${md}` : `## Note: ${n.title}`;
    })
    .join("\n\n---\n\n");

  const parts = [headerLines.join("\n")];
  if (itemSections) parts.push(itemSections);
  if (noteSections) parts.push(noteSections);

  return {
    body: `${parts.join("\n\n---\n\n")}\n`,
    contentType: "text/markdown; charset=utf-8",
    filenameBase,
  };
}

export function buildContentDisposition(filenameBase: string, ext: GeminiExportFormat): string {
  const cleanBase = filenameBase
    .replace(/[\r\n"/\\?%*:|<>]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  const utf8Name = `${cleanBase || "hazy-export"}.${ext}`;
  const asciiBase = utf8Name.replace(/[^\x20-\x7e]/g, "_");
  const asciiFallback = asciiBase.startsWith(".") ? `hazy-export.${ext}` : asciiBase;
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(utf8Name)}`;
}
