"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useHazyClient } from "@repo/api-client/react";
import type { ItemPatch, SavedUrlDTO } from "@repo/api-client";

export function useItemQuery(id: string) {
  const client = useHazyClient();
  return useQuery({
    queryKey: ["item", id],
    queryFn: ({ signal }) => client.items.get(id, signal),
  });
}

export function useUpdateItemMutation(id: string) {
  const client = useHazyClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: ItemPatch) => client.items.update(id, patch),
    onSuccess: (data: SavedUrlDTO) => {
      queryClient.setQueryData(["item", id], data);
      queryClient.invalidateQueries({ queryKey: ["items"] });
      queryClient.invalidateQueries({ queryKey: ["collections"] });
      queryClient.invalidateQueries({ queryKey: ["search"] });
    },
  });
}

export function useRefetchItemMutation(id: string) {
  const client = useHazyClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => client.items.refetch(id),
    onSuccess: (data: SavedUrlDTO) => {
      queryClient.setQueryData(["item", id], data);
      queryClient.invalidateQueries({ queryKey: ["items"] });
    },
  });
}

export function useDownloadItemImageMutation(id: string) {
  const client = useHazyClient();
  return useMutation({
    mutationFn: () => client.items.downloadImage(id),
  });
}

export function useSummarizeItemMutation(id: string) {
  const client = useHazyClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => client.items.summarize(id),
    onSuccess: (data: SavedUrlDTO) => {
      queryClient.setQueryData(["item", id], data);
      queryClient.invalidateQueries({ queryKey: ["items"] });
      queryClient.invalidateQueries({ queryKey: ["collections"] });
    },
  });
}

export function useSetItemProfilesMutation(id: string) {
  const client = useHazyClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (profileIds: string[]) => client.items.setProfiles(id, profileIds),
    onSuccess: (result) => {
      queryClient.setQueryData(
        ["item", id],
        (prev: SavedUrlDTO | undefined) => (prev ? { ...prev, profileIds: result.profileIds } : prev)
      );
      queryClient.invalidateQueries({ queryKey: ["item", id] });
      queryClient.invalidateQueries({ queryKey: ["items"] });
      queryClient.invalidateQueries({ queryKey: ["read-later"] });
      queryClient.invalidateQueries({ queryKey: ["search"] });
    },
  });
}
