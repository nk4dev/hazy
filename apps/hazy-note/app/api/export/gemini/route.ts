import { type NextRequest, NextResponse } from "next/server";
import { requireAppUser } from "@/lib/db/current-user";
import { buildGeminiItemExport, buildGeminiProjectExport } from "@/lib/db/repo";
import { buildContentDisposition, type GeminiExportFormat } from "@/lib/gemini-export";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await requireAppUser();
  const sp = req.nextUrl.searchParams;
  const kind = sp.get("kind");
  const id = sp.get("id") ?? "";
  const format: GeminiExportFormat = sp.get("format") === "json" ? "json" : "md";
  const includeContent = sp.get("includeContent") !== "false";

  if ((kind !== "item" && kind !== "project") || !id) {
    return NextResponse.json({ error: "kind (item|project) and id are required" }, { status: 400 });
  }

  const result =
    kind === "item"
      ? await buildGeminiItemExport(user.id, id, { format, includeContent })
      : await buildGeminiProjectExport(user.id, id, { format, includeContent });

  if (!result) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  return new NextResponse(new TextEncoder().encode(result.body), {
    status: 200,
    headers: {
      "Content-Type": result.contentType,
      "Content-Disposition": buildContentDisposition(result.filenameBase, format),
    },
  });
}
