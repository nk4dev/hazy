"use client";

import {
  Clock,
  Download,
  ExternalLink,
  ImagePlus,
  Loader2,
  NotebookPen,
  Pencil,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Favicon } from "@/components/favicon";
import { ExportMenuButton } from "@/components/export/export-menu-button";
import { AddToCollectionButton } from "@/components/item/add-to-collection-button";
import { EditableField } from "@/components/item/editable-field";
import { ItemTagsEditor } from "@/components/item/item-tags-editor";
import { useProfile } from "@/components/profile/profile-provider";
import { ProfileSelectorButton } from "@/components/profile/profile-selector-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  copyExportResult,
  downloadExportResult,
  type ExportAction,
  useExportItemMutation,
} from "@/hooks/use-export";
import {
  useDownloadItemImageMutation,
  useItemQuery,
  useRefetchItemMutation,
  useSetItemProfilesMutation,
  useUpdateItemMutation,
} from "@/hooks/use-item";
import { useDeleteItemMutation } from "@/hooks/use-items";
import { useSetReadLaterStatus } from "@/hooks/use-read-later";
import { useRouter } from "@/i18n/navigation";

// x.com / twitter.com block image scraping outright — the "download image"
// action falls back to fxtwitter.com server-side (see apps/api's
// lib/metadata/x-fallback.ts), so it only makes sense to show for those hosts.
const X_DOMAINS = new Set(["x.com", "twitter.com"]);

export function ItemDetailView({ id }: { id: string }) {
  const t = useTranslations("item");
  const tCommon = useTranslations("common");
  const tExport = useTranslations("export");
  const tProfiles = useTranslations("profiles");
  const { activeProfile } = useProfile();
  const { data: item, isLoading } = useItemQuery(id);
  const refetch = useRefetchItemMutation(id);
  const update = useUpdateItemMutation(id);
  const setProfiles = useSetItemProfilesMutation(id);
  const exportItem = useExportItemMutation();
  const del = useDeleteItemMutation();
  const downloadImage = useDownloadItemImageMutation(id);
  const router = useRouter();
  const [editingThumbnail, setEditingThumbnail] = useState(false);
  const [thumbnailDraft, setThumbnailDraft] = useState("");

  function handleDownloadImage() {
    downloadImage.mutate(undefined, {
      onSuccess: ({ blob, contentType }) => {
        const ext = contentType.split("/")[1]?.split(";")[0] || "jpg";
        const filename = `${item?.domain ?? "x"}-${id.slice(0, 8)}.${ext}`;
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(objectUrl);
      },
      onError: (error) =>
        toast.error(error instanceof Error ? error.message : "Could not download the image."),
    });
  }

  function commitField(field: "title" | "domain" | "summary" | "ogImageUrl", next: string | null) {
    update.mutate(
      { [field]: next },
      {
        onError: (error) =>
          toast.error(error instanceof Error ? error.message : "Something went wrong."),
      }
    );
  }

  function startThumbnailEdit() {
    setThumbnailDraft(item?.ogImageUrl ?? "");
    setEditingThumbnail(true);
  }

  function handleThumbnailSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = thumbnailDraft.trim();
    if (!trimmed) {
      commitField("ogImageUrl", null);
      setEditingThumbnail(false);
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        toast.error(t("invalidThumbnailUrl"));
        return;
      }
    } catch {
      toast.error(t("invalidThumbnailUrl"));
      return;
    }
    commitField("ogImageUrl", trimmed);
    setEditingThumbnail(false);
  }

  function handleExport(
    action: ExportAction,
    options: { format?: "md" | "json"; includeContent?: boolean }
  ) {
    exportItem.mutate(
      { id, options },
      {
        onSuccess: async (result) => {
          if (action === "copy") {
            try {
              await copyExportResult(result);
              toast.success(tExport("copied"));
            } catch {
              toast.error(tExport("copyFailed"));
            }
            return;
          }
          downloadExportResult(result);
          toast.success(tExport("downloaded", { filename: result.filename }));
        },
        onError: (error) =>
          toast.error(error instanceof Error ? error.message : tExport("failed")),
      }
    );
  }

  const setReadLaterStatus = useSetReadLaterStatus();
  const readLaterMutation = {
    mutate: (status: "inbox" | "archived") =>
      setReadLaterStatus.mutate(
        { itemId: id, status },
        { onSuccess: () => toast.success(t("readLater")) }
      ),
    isPending: setReadLaterStatus.isPending,
  };

  if (isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-8 sm:px-6 sm:py-10">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!item) return null;

  // hazy-note is a separate app on the same database — the saved_urls row has
  // the same id there. Deep-link into its capture flow for this item.
  const hazyNoteUrl = process.env.NEXT_PUBLIC_HAZY_NOTE_URL || "http://localhost:3000";

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-2xl flex-col px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-4 flex items-center gap-3">
        <Favicon src={item.faviconUrl} domain={item.domain} size={22} />
        <EditableField
          value={item.domain}
          placeholder={t("addSite")}
          label={t("site")}
          pending={update.isPending}
          onCommit={(next) => commitField("domain", next)}
          className="text-sm"
          valueClassName="text-muted-foreground hover:text-foreground"
          onValueClick={() =>
            item.domain && router.push(`/library?q=${encodeURIComponent(`domain:${item.domain}`)}`)
          }
        />
        {item.estimatedReadMinutes && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="size-3" />
            {item.estimatedReadMinutes} min
          </span>
        )}
      </div>

      <h1 className="mb-3 text-[26px] font-medium leading-tight">
        <EditableField
          value={item.title}
          placeholder={item.url}
          label={t("title")}
          pending={update.isPending}
          onCommit={(next) => commitField("title", next)}
          inputClassName="text-[26px] font-medium h-auto"
          wrap
        />
      </h1>

      {editingThumbnail ? (
        <form onSubmit={handleThumbnailSubmit} className="mb-5 flex flex-col gap-2 rounded-lg border border-border/70 bg-card p-3">
          <label htmlFor="hz-thumbnail-url" className="text-xs font-medium text-muted-foreground">
            {t("thumbnail")}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id="hz-thumbnail-url"
              type="url"
              autoFocus
              value={thumbnailDraft}
              onChange={(e) => setThumbnailDraft(e.target.value)}
              placeholder={t("thumbnailPlaceholder")}
              className="min-w-0 flex-1"
            />
            <Button type="submit" size="sm" disabled={update.isPending}>
              {tCommon("save")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEditingThumbnail(false)}
            >
              {tCommon("cancel")}
            </Button>
          </div>
        </form>
      ) : item.ogImageUrl ? (
        <div className="relative mb-5">
          {/* biome-ignore lint/performance/noImgElement: arbitrary external OG image, not worth next/image's overhead */}
          <img
            src={item.ogImageUrl}
            alt=""
            className="w-full rounded-lg object-cover"
            style={{ maxHeight: 320 }}
          />
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            aria-label={t("editField", { field: t("thumbnail") })}
            className="absolute top-2 right-2 shadow-sm"
            onClick={startThumbnailEdit}
            disabled={update.isPending}
          >
            <Pencil className="size-3.5" />
          </Button>
        </div>
      ) : (
        <div className="mb-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 text-muted-foreground hover:text-foreground"
            onClick={startThumbnailEdit}
            disabled={update.isPending}
          >
            <ImagePlus className="size-3.5" />
            {t("addThumbnail")}
          </Button>
        </div>
      )}

      {item.fetchStatus === "error" && (
        <div className="mb-5 rounded-md bg-secondary p-3 text-sm text-muted-foreground">
          {item.fetchError ?? "Could not fetch this page's details."}
        </div>
      )}

      {item.description && (
        <p className="mb-6 max-w-prose text-[15px] leading-relaxed text-foreground/90">
          {item.description}
        </p>
      )}

      <div className="mb-6 flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">{t("summary")}</span>
        <EditableField
          value={item.summary}
          placeholder={t("addSummary")}
          label={t("summary")}
          pending={update.isPending}
          onCommit={(next) => commitField("summary", next)}
          multiline
          wrap
          className="w-full"
          valueClassName={
            item.summary
              ? "max-w-prose text-[15px] leading-relaxed text-foreground/90"
              : "text-sm text-muted-foreground"
          }
        />
      </div>

      <ItemTagsEditor item={item} />

      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" className="gap-1.5">
          <a href={item.url} target="_blank" rel="noreferrer">
            <ExternalLink className="size-3.5" />
            {t("openOriginal")}
          </a>
        </Button>
        <Button asChild variant="outline" size="sm" className="gap-1.5">
          <a href={`${hazyNoteUrl}/capture?id=${id}`} target="_blank" rel="noreferrer">
            <NotebookPen className="size-3.5" />
            {t("openInNote")}
          </a>
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => readLaterMutation.mutate("inbox")}
          disabled={readLaterMutation.isPending}
        >
          <Clock className="size-3.5" />
          {t("readLater")}
        </Button>
        <AddToCollectionButton savedUrlId={id} />
        <ProfileSelectorButton
          selectedProfileIds={item.profileIds}
          isPending={setProfiles.isPending}
          onSave={(nextProfileIds) => {
            setProfiles.mutate(nextProfileIds, {
              onSuccess: () => {
                toast.success(tProfiles("assignUpdated"));
                if (activeProfile && !nextProfileIds.includes(activeProfile.id)) {
                  router.push("/library");
                }
              },
              onError: (error) =>
                toast.error(error instanceof Error ? error.message : tProfiles("assignFailed")),
            });
          }}
        />
        <ExportMenuButton isPending={exportItem.isPending} onExport={handleExport} />
        {item.domain && X_DOMAINS.has(item.domain) && (
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={handleDownloadImage}
            disabled={downloadImage.isPending}
          >
            {downloadImage.isPending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            {t("downloadImage")}
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => refetch.mutate()}
          disabled={refetch.isPending}
        >
          {refetch.isPending ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <RefreshCw className="size-3.5" />
          )}
          {t("refetch")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5 text-destructive hover:text-destructive"
          onClick={() =>
            del.mutate(id, {
              onSuccess: () => router.push("/library"),
            })
          }
          disabled={del.isPending}
        >
          <Trash2 className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
