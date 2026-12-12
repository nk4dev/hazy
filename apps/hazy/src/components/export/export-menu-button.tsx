"use client";

import type { ExportOptions } from "@repo/api-client";
import { Braces, Copy, Download, FileText, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ExportAction } from "@/hooks/use-export";

type ExportMenuButtonProps = {
  isPending?: boolean;
  showContentToggle?: boolean;
  onExport: (action: ExportAction, options: ExportOptions) => void;
};

export function ExportMenuButton({
  isPending = false,
  showContentToggle = false,
  onExport,
}: ExportMenuButtonProps) {
  const t = useTranslations("export");
  const [includeContent, setIncludeContent] = useState(true);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={isPending}>
          {isPending ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Download className="size-3.5" />
          )}
          {t("button")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={16} className="w-60">
        <DropdownMenuItem
          onSelect={() => onExport("copy", { format: "md", includeContent })}
          className="gap-2"
        >
          <Copy className="size-3.5" />
          <span>{t("copyForGemini")}</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => onExport("md", { format: "md", includeContent })}
          className="gap-2"
        >
          <FileText className="size-3.5" />
          <span>{t("exportMarkdown")}</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => onExport("json", { format: "json", includeContent })}
          className="gap-2"
        >
          <Braces className="size-3.5" />
          <span>{t("exportJson")}</span>
        </DropdownMenuItem>
        {showContentToggle && (
          <>
            <DropdownMenuSeparator />
            <button
              type="button"
              onClick={() => setIncludeContent((prev) => !prev)}
              className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <Checkbox
                checked={includeContent}
                tabIndex={-1}
                aria-hidden="true"
                className="pointer-events-none"
              />
              <span>{t("includeContent")}</span>
            </button>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
