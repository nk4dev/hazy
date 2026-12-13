"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { Spinner } from "@/components/loading";
import { Button } from "@/components/ui";
import { api } from "@/lib/api";

export function GeminiExportActions({
  kind,
  id,
}: {
  kind: "item" | "project";
  id: string;
}) {
  const [includeContent, setIncludeContent] = useState(true);
  const [busy, setBusy] = useState<null | "copy" | "md" | "json">(null);
  const [status, setStatus] = useState<string | null>(null);

  function flash(message: string) {
    setStatus(message);
    setTimeout(() => setStatus(null), 3200);
  }

  async function run(action: "copy" | "md" | "json") {
    setBusy(action);
    try {
      const format = action === "json" ? "json" : "md";
      const result = await api.exportGemini({ kind, id, format, includeContent });
      if (action === "copy") {
        try {
          await navigator.clipboard.writeText(result.content);
          flash("Gemini 用 Markdown をコピーしました");
        } catch {
          flash("コピーできませんでした（権限を確認してください）");
        }
        return;
      }

      const blob = new Blob([result.content], { type: result.contentType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      flash(`${result.filename} を保存しました`);
    } catch {
      flash("エクスポートに失敗しました");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-surface px-3 py-2.5 shadow-[0_0_0_1px_var(--color-neutral-900)]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] uppercase tracking-[0.08em] text-text/45">
          Gemini エクスポート
        </span>
        <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-[11.5px] text-text/65">
          <input
            type="checkbox"
            checked={includeContent}
            onChange={(e) => setIncludeContent(e.target.checked)}
            className="accent-[var(--color-accent)]"
          />
          本文を含める
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => run("copy")} disabled={busy !== null} className="text-[12px]">
          {busy === "copy" ? <Spinner className="size-3.5" /> : <Icon name="copy" />}
          Gemini 用にコピー
        </Button>
        <Button onClick={() => run("md")} disabled={busy !== null} className="text-[12px]">
          {busy === "md" ? <Spinner className="size-3.5" /> : <Icon name="download-simple" />}
          .md
        </Button>
        <Button onClick={() => run("json")} disabled={busy !== null} className="text-[12px]">
          {busy === "json" ? <Spinner className="size-3.5" /> : <Icon name="brackets-curly" />}
          .json
        </Button>
        {status && <span className="text-[11.5px] text-accent">{status}</span>}
      </div>
    </div>
  );
}
