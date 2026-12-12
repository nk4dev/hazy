"use client";

import { useHazyClient } from "@repo/api-client/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export const PROFILES_QUERY_KEY = ["profiles"] as const;

export function useProfilesQuery() {
  const client = useHazyClient();
  return useQuery({
    queryKey: PROFILES_QUERY_KEY,
    queryFn: () => client.profiles.list(),
  });
}

export function useCreateProfileMutation() {
  const client = useHazyClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => client.profiles.create({ name }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PROFILES_QUERY_KEY });
    },
  });
}

export function useUpdateProfileMutation() {
  const client = useHazyClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      client.profiles.update(id, { name }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PROFILES_QUERY_KEY });
    },
  });
}

export function useDeleteProfileMutation() {
  const client = useHazyClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => client.profiles.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PROFILES_QUERY_KEY });
    },
  });
}
