"use client";

import type { SavedUrlDTO } from "@repo/api-client";
import { CheckSquare, Inbox, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ExportMenuButton } from "@/components/export/export-menu-button";
import { ItemCard } from "@/components/library/item-card";
import { ItemRow } from "@/components/library/item-row";
import { useProfile } from "@/components/profile/profile-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewModeToggle } from "@/components/ui/view-mode-toggle";
import {
  copyExportResult,
  downloadExportResult,
  type ExportAction,
  useExportItemsMutation,
} from "@/hooks/use-export";
import { useItemsQuery } from "@/hooks/use-items";
import { useSearchQuery } from "@/hooks/use-search";
import { useViewMode, type ViewMode } from "@/hooks/use-view-mode";
import { cn } from "@/lib/utils";

const MAX_BULK_EXPORT = 100;

/** Staggers the first screenful of items in; later pages appear without delay. */
function riseDelay(index: number) {
  return { animationDelay: `${Math.min(index, 12) * 25}ms` };
}

function ItemList({
  items,
  view,
  selectable,
  selectedIds,
  onToggleSelect,
}: {
  items: SavedUrlDTO[];
  view: ViewMode;
  selectable: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
}) {
  if (view === "grid") {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
        {items.map((item, i) => (
          <div key={item.id} className="animate-hz-rise flex" style={riseDelay(i)}>
            <ItemCard
              item={item}
              selectable={selectable}
              selected={selectedIds.has(item.id)}
              onToggleSelect={() => onToggleSelect(item.id)}
            />
          </div>
        ))}
      </div>
    );
  }
  return (
    <ul className="flex flex-col">
      {items.map((item, i) => (
        <li key={item.id} className="animate-hz-rise" style={riseDelay(i)}>
          <ItemRow
            item={item}
            selectable={selectable}
            selected={selectedIds.has(item.id)}
            onToggleSelect={() => onToggleSelect(item.id)}
          />
        </li>
      ))}
    </ul>
  );
}

function ListSkeleton({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col gap-1">
      {Array.from({ length: rows }).map((_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static-length placeholder list, never reordered
        <div key={i} className="flex items-start gap-3 py-3.5">
          <Skeleton className="size-8 shrink-0 rounded-lg" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function LibraryView({ initialQuery = "" }: { initialQuery?: string }) {
  const t = useTranslations("library");
  const tCommon = useTranslations("common");
  const tExport = useTranslations("export");
  const tSearch = useTranslations("search");
  const { activeProfile } = useProfile();
  const [query, setQuery] = useState(initialQuery);
  const [view, setView] = useViewMode("hazy:library-view-mode");
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const exportItems = useExportItemsMutation();

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useItemsQuery("newest");
  const search = useSearchQuery(query);

  const isSearching = query.trim().length > 0;
  const items = data?.pages.flatMap((page) => page.items) ?? [];
  const searchResults = search.data?.items ?? [];
  const visibleItems = isSearching ? searchResults : items;

  const activeProfileId = activeProfile?.id ?? null;
  useEffect(() => {
    void activeProfileId;
    setSelectMode(false);
    setSelectedIds(new Set());
  }, [activeProfileId]);

  function toggleSelectMode() {
    setSelectMode((prev) => {
      if (prev) setSelectedIds(new Set());
      return !prev;
    });
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
        return next;
      }
      if (next.size >= MAX_BULK_EXPORT) {
        toast.error(tExport("maxSelected", { max: MAX_BULK_EXPORT }));
        return prev;
      }
      next.add(id);
      return next;
    });
  }

  function selectAllVisible() {
    const capped = visibleItems.slice(0, MAX_BULK_EXPORT).map((item) => item.id);
    if (visibleItems.length > MAX_BULK_EXPORT) {
      toast.info(tExport("maxSelected", { max: MAX_BULK_EXPORT }));
    }
    setSelectedIds(new Set(capped));
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  function handleBulkExport(
    action: ExportAction,
    options: { format?: "md" | "json"; includeContent?: boolean }
  ) {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    exportItems.mutate(
      { ids, options },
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

  return (
    <div
      className={cn(
        "hz-page transition-[max-width] duration-200",
        view === "grid" ? "max-w-[110rem] lg:px-8 xl:px-12" : "max-w-3xl"
      )}
    >
      <div className="mb-4 flex items-end gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="text-2xl font-medium tracking-tight">{t("title")}</h1>
          <span className="h-4 text-xs text-muted-foreground">
            {isSearching
              ? !search.isLoading && tSearch("resultCount", { count: searchResults.length })
              : !isLoading && t("itemCount", { count: items.length })}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {(visibleItems.length > 0 || selectMode) && (
            <Button
              type="button"
              variant={selectMode ? "secondary" : "outline"}
              size="sm"
              className="gap-1.5"
              onClick={toggleSelectMode}
            >
              <CheckSquare className="size-3.5" />
              {selectMode ? tExport("done") : tExport("select")}
            </Button>
          )}
          <ViewModeToggle view={view} onChange={setView} />
        </div>
      </div>

      <div className="sticky top-[env(safe-area-inset-top)] sm:top-14 z-10 -mx-4 mb-4 bg-background/80 px-4 py-2 backdrop-blur-md sm:-mx-6 sm:px-6">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-[22px] size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tSearch("placeholder")}
            className="peer h-11 rounded-xl bg-card pl-10 pr-10 dark:bg-card"
          />
          {isSearching && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-1.5 top-[22px] flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              aria-label={tCommon("close")}
            >
              <X className="size-4" />
            </button>
          )}
          <p className="hidden px-1 pt-1.5 text-[11px] text-muted-foreground peer-focus:block">
            {tSearch("filterHint")}
          </p>
        </div>
      </div>

      {isSearching ? (
        <>
          {search.isLoading && <ListSkeleton rows={3} />}
          {!search.isLoading && searchResults.length === 0 && (
            <p className="py-12 text-center text-sm text-muted-foreground">
              {tSearch("noResults")}
            </p>
          )}
          <ItemList
            items={searchResults}
            view={view}
            selectable={selectMode}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
          />
        </>
      ) : (
        <>
          {isLoading && <ListSkeleton rows={6} />}

          {!isLoading && items.length === 0 && (
            <div className="hz-surface animate-hz-rise flex flex-col items-center gap-4 px-6 py-16 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-secondary">
                <Inbox className="size-5 text-muted-foreground" />
              </span>
              <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">{t("empty")}</p>
            </div>
          )}

          <ItemList
            items={items}
            view={view}
            selectable={selectMode}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
          />

          {hasNextPage && (
            <Button
              variant="outline"
              className="mt-6 h-10 self-center rounded-full px-5"
              onClick={() => fetchNextPage()}
              disabled={isFetchingNextPage}
            >
              {isFetchingNextPage ? tCommon("loading") : t("more")}
            </Button>
          )}
        </>
      )}

      {selectMode && selectedIds.size > 0 && (
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] sm:bottom-4 z-20 mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-card/95 px-3.5 py-2.5 shadow-lg backdrop-blur-md">
          <span className="text-xs font-medium text-foreground">
            {tExport("selectedCount", { count: selectedIds.size })}
          </span>
          <Button type="button" variant="ghost" size="xs" onClick={selectAllVisible}>
            {tExport("selectAll")}
          </Button>
          <Button type="button" variant="ghost" size="xs" onClick={clearSelection}>
            {tExport("clearSelection")}
          </Button>
          <div className="ml-auto">
            <ExportMenuButton
              isPending={exportItems.isPending}
              showContentToggle
              onExport={handleBulkExport}
            />
          </div>
        </div>
      )}
    </div>
  );
}
