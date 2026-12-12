import type { DeltaOp } from "@repo/db";
import type { collections, notes, savedUrls } from "@/db/schema";

export type ExportFormat = "md" | "json";

export type ExportOptions = {
  format: ExportFormat;
  includeContent: boolean;
  includeNotes: boolean;
  profileName: string;
};

type SavedUrlRow = typeof savedUrls.$inferSelect;
type CollectionRow = typeof collections.$inferSelect;
type NoteRow = typeof notes.$inferSelect;

export type ExportableItem = {
  row: SavedUrlRow;
  note?: NoteRow | null;
};

export type ExportedItemJson = {
  id: string;
  url: string;
  domain: string | null;
  title: string | null;
  description: string | null;
  summary: string | null;
  summaryLines: string[];
  tags: string[];
  contentLanguage: string | null;
  estimatedReadMinutes: number | null;
  createdAt: string;
  updatedAt: string;
  note?: {
    id: string;
    title: string;
    markdown: string;
    updatedAt: string;
  } | null;
  extractedText?: string | null;
};

export type ExportedItemsJsonPayload = {
  exportedAt: string;
  profile: string;
  sourceCount: number;
  items: ExportedItemJson[];
};

export type ExportedCollectionJsonPayload = ExportedItemsJsonPayload & {
  collection: {
    id: string;
    name: string;
    description: string | null;
    summary: string | null;
    summaryUpdatedAt: string | null;
    createdAt: string;
  };
};

type Attrs = Record<string, unknown>;

function inlineMd(text: string, attrs: Attrs | undefined): string {
  if (!attrs) return text;
  let out = text;
  if (attrs.code) out = `\`${out}\``;
  if (attrs.bold) out = `**${out}**`;
  if (attrs.italic) out = `*${out}*`;
  if (typeof attrs.link === "string") out = `[${out}](${attrs.link})`;
  return out;
}

function linePrefix(attrs: Attrs | undefined, ordinal: number): string {
  if (!attrs) return "";
  if (attrs.header === 1 || attrs.header === "1") return "# ";
  if (attrs.header === 2 || attrs.header === "2") return "## ";
  if (attrs.header === 3 || attrs.header === "3") return "### ";
  if (attrs.blockquote) return "> ";
  if (attrs.list === "ordered") return `${ordinal}. `;
  if (attrs.list === "bullet") return "- ";
  return "";
}

/** Workers-safe Quill Delta -> Markdown converter. */
export function deltaToMarkdown(ops: DeltaOp[] | undefined | null): string {
  if (!Array.isArray(ops)) return "";
  const lines: string[] = [];
  let buf = "";
  let ordinal = 1;

  for (const op of ops) {
    if (typeof op.insert !== "string") continue;
    const parts = op.insert.split("\n");
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) {
        const attrs = op.attributes as Attrs | undefined;
        const isOrdered = attrs?.list === "ordered";
        lines.push(linePrefix(attrs, ordinal) + buf);
        ordinal = isOrdered ? ordinal + 1 : 1;
        buf = "";
      }
      if (parts[i]) buf += inlineMd(parts[i], op.attributes as Attrs | undefined);
    }
  }
  if (buf) lines.push(buf);
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function yamlString(value: string): string {
  return JSON.stringify(value.replace(/\r?\n/g, " "));
}

function toItemJson(item: ExportableItem, options: ExportOptions): ExportedItemJson {
  const { row, note } = item;
  const noteMarkdown = options.includeNotes && note ? deltaToMarkdown(note.body) : "";
  return {
    id: row.id,
    url: row.url,
    domain: row.domain,
    title: row.title,
    description: row.description,
    summary: row.summary,
    summaryLines: row.summaryLines ?? [],
    tags: row.tags ?? [],
    contentLanguage: row.contentLanguage,
    estimatedReadMinutes: row.estimatedReadMinutes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...(options.includeNotes
      ? {
          note: note
            ? {
                id: note.id,
                title: note.title,
                markdown: noteMarkdown,
                updatedAt: note.updatedAt.toISOString(),
              }
            : null,
        }
      : {}),
    ...(options.includeContent ? { extractedText: row.extractedText } : {}),
  };
}

function formatItemMarkdown(item: ExportableItem, options: ExportOptions): string {
  const { row, note } = item;
  const heading = row.title?.trim() || row.url;
  const lines: string[] = [`## ${heading}`, ""];

  lines.push(`- **URL**: ${row.url}`);
  if (row.domain) lines.push(`- **Domain**: ${row.domain}`);
  if (row.tags && row.tags.length > 0) lines.push(`- **Tags**: ${row.tags.join(", ")}`);
  if (row.contentLanguage) lines.push(`- **Language**: ${row.contentLanguage}`);
  if (row.estimatedReadMinutes) {
    lines.push(`- **Estimated Read Time**: ${row.estimatedReadMinutes} min`);
  }
  lines.push(`- **Saved At**: ${row.createdAt.toISOString()}`);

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

  if (options.includeNotes && note) {
    const md = deltaToMarkdown(note.body);
    if (md) {
      lines.push("", `### Linked Note: ${note.title}`, "", md);
    }
  }

  if (options.includeContent && row.extractedText?.trim()) {
    lines.push("", "### Content", "", row.extractedText.trim());
  }

  return lines.join("\n");
}

export function formatItemsExport(
  items: ExportableItem[],
  options: ExportOptions
): { body: string; contentType: string; filenameBase: string } {
  const exportedAt = new Date().toISOString();
  const title =
    items.length === 1
      ? items[0].row.title?.trim() || items[0].row.domain || "hazy-item"
      : `Hazy Export (${items.length} items)`;
  const filenameBase =
    items.length === 1
      ? items[0].row.title?.trim() || items[0].row.domain || `item-${items[0].row.id.slice(0, 8)}`
      : `hazy-items-${items.length}`;

  if (options.format === "json") {
    const payload: ExportedItemsJsonPayload = {
      exportedAt,
      profile: options.profileName,
      sourceCount: items.length,
      items: items.map((item) => toItemJson(item, options)),
    };
    return {
      body: `${JSON.stringify(payload, null, 2)}\n`,
      contentType: "application/json; charset=utf-8",
      filenameBase,
    };
  }

  const frontmatter = [
    "---",
    `title: ${yamlString(title)}`,
    `exported_at: ${yamlString(exportedAt)}`,
    `profile: ${yamlString(options.profileName)}`,
    `source_count: ${items.length}`,
    "---",
  ].join("\n");

  const sections = items.map((item) => formatItemMarkdown(item, options)).join("\n\n---\n\n");
  return {
    body: `${frontmatter}\n\n# ${title}\n\n${sections}\n`,
    contentType: "text/markdown; charset=utf-8",
    filenameBase,
  };
}

export function formatCollectionExport(
  collection: CollectionRow,
  items: ExportableItem[],
  options: ExportOptions
): { body: string; contentType: string; filenameBase: string } {
  const exportedAt = new Date().toISOString();
  const filenameBase = collection.name.trim() || `collection-${collection.id.slice(0, 8)}`;

  if (options.format === "json") {
    const payload: ExportedCollectionJsonPayload = {
      exportedAt,
      profile: options.profileName,
      sourceCount: items.length,
      collection: {
        id: collection.id,
        name: collection.name,
        description: collection.description,
        summary: collection.summary,
        summaryUpdatedAt: collection.summaryUpdatedAt?.toISOString() ?? null,
        createdAt: collection.createdAt.toISOString(),
      },
      items: items.map((item) => toItemJson(item, options)),
    };
    return {
      body: `${JSON.stringify(payload, null, 2)}\n`,
      contentType: "application/json; charset=utf-8",
      filenameBase,
    };
  }

  const frontmatter = [
    "---",
    `title: ${yamlString(collection.name)}`,
    `collection: ${yamlString(collection.name)}`,
    `exported_at: ${yamlString(exportedAt)}`,
    `profile: ${yamlString(options.profileName)}`,
    `source_count: ${items.length}`,
    "---",
  ].join("\n");

  const headerLines: string[] = [frontmatter, "", `# ${collection.name}`];
  if (collection.description?.trim()) {
    headerLines.push("", collection.description.trim());
  }
  if (collection.summary?.trim()) {
    headerLines.push("", "## Collection Summary", "", collection.summary.trim());
  }

  const sections = items.map((item) => formatItemMarkdown(item, options)).join("\n\n---\n\n");
  const body = sections ? `${headerLines.join("\n")}\n\n${sections}\n` : `${headerLines.join("\n")}\n`;
  return {
    body,
    contentType: "text/markdown; charset=utf-8",
    filenameBase,
  };
}

export function buildContentDisposition(filenameBase: string, ext: "md" | "json"): string {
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
