"use client";

import type { ExportOptions, ExportResult } from "@repo/api-client";
import { useHazyClient } from "@repo/api-client/react";
import { useMutation } from "@tanstack/react-query";

export type ExportAction = "copy" | "md" | "json";

export function downloadExportResult(result: ExportResult): void {
  const blob = new Blob([result.content], { type: result.contentType });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = result.filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

export async function copyExportResult(result: ExportResult): Promise<void> {
  await navigator.clipboard.writeText(result.content);
}

export function useExportItemMutation() {
  const client = useHazyClient();
  return useMutation({
    mutationFn: ({ id, options }: { id: string; options?: ExportOptions }) =>
      client.export.item(id, options),
  });
}

export function useExportItemsMutation() {
  const client = useHazyClient();
  return useMutation({
    mutationFn: ({ ids, options }: { ids: string[]; options?: ExportOptions }) =>
      client.export.items(ids, options),
  });
}

export function useExportCollectionMutation() {
  const client = useHazyClient();
  return useMutation({
    mutationFn: ({ id, options }: { id: string; options?: ExportOptions }) =>
      client.export.collection(id, options),
  });
}
