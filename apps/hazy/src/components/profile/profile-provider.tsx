"use client";

import type { ProfileDTO } from "@repo/api-client";
import { HAZY_PROFILE_STORAGE_KEY } from "@repo/api-client/react";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  PROFILES_QUERY_KEY,
  useCreateProfileMutation,
  useDeleteProfileMutation,
  useProfilesQuery,
  useUpdateProfileMutation,
} from "@/hooks/use-profiles";

type ProfileContextValue = {
  profiles: ProfileDTO[];
  activeProfile: ProfileDTO | null;
  isLoading: boolean;
  switchProfile: (profileId: string) => void;
  createProfile: (name: string) => Promise<ProfileDTO>;
  renameProfile: (id: string, name: string) => Promise<ProfileDTO>;
  deleteProfile: (id: string) => Promise<void>;
  accountDialogOpen: boolean;
  setAccountDialogOpen: (open: boolean) => void;
};

const ProfileContext = createContext<ProfileContextValue | null>(null);

function writeStoredProfileId(id: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (id) {
      window.localStorage.setItem(HAZY_PROFILE_STORAGE_KEY, id);
    } else {
      window.localStorage.removeItem(HAZY_PROFILE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useProfilesQuery();
  const createMutation = useCreateProfileMutation();
  const updateMutation = useUpdateProfileMutation();
  const deleteMutation = useDeleteProfileMutation();

  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(HAZY_PROFILE_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [accountDialogOpen, setAccountDialogOpen] = useState(false);

  const profiles = useMemo(() => data?.profiles ?? [], [data?.profiles]);

  const activeProfile = useMemo(() => {
    if (profiles.length === 0) return null;
    const matched = selectedId ? profiles.find((p) => p.id === selectedId) : undefined;
    return matched ?? profiles.find((p) => p.name === "private") ?? profiles[0];
  }, [profiles, selectedId]);

  useEffect(() => {
    if (activeProfile && activeProfile.id !== selectedId) {
      setSelectedId(activeProfile.id);
      writeStoredProfileId(activeProfile.id);
    }
  }, [activeProfile, selectedId]);

  const invalidateScopedQueries = useCallback(() => {
    void queryClient.invalidateQueries({
      predicate: (query) => query.queryKey[0] !== PROFILES_QUERY_KEY[0],
    });
  }, [queryClient]);

  const switchProfile = useCallback(
    (profileId: string) => {
      if (profileId === activeProfile?.id) return;
      setSelectedId(profileId);
      writeStoredProfileId(profileId);
      invalidateScopedQueries();
    },
    [activeProfile?.id, invalidateScopedQueries]
  );

  const createProfile = useCallback(
    async (name: string) => {
      const res = await createMutation.mutateAsync(name);
      setSelectedId(res.profile.id);
      writeStoredProfileId(res.profile.id);
      invalidateScopedQueries();
      return res.profile;
    },
    [createMutation, invalidateScopedQueries]
  );

  const renameProfile = useCallback(
    async (id: string, name: string) => {
      const res = await updateMutation.mutateAsync({ id, name });
      return res.profile;
    },
    [updateMutation]
  );

  const deleteProfile = useCallback(
    async (id: string) => {
      await deleteMutation.mutateAsync(id);
      if (id === activeProfile?.id) {
        const remaining = profiles.filter((p) => p.id !== id);
        const next = remaining.find((p) => p.name === "private") ?? remaining[0] ?? null;
        setSelectedId(next?.id ?? null);
        writeStoredProfileId(next?.id ?? null);
        invalidateScopedQueries();
      }
    },
    [activeProfile?.id, deleteMutation, invalidateScopedQueries, profiles]
  );

  const value = useMemo<ProfileContextValue>(
    () => ({
      profiles,
      activeProfile,
      isLoading,
      switchProfile,
      createProfile,
      renameProfile,
      deleteProfile,
      accountDialogOpen,
      setAccountDialogOpen,
    }),
    [
      accountDialogOpen,
      activeProfile,
      createProfile,
      deleteProfile,
      isLoading,
      profiles,
      renameProfile,
      switchProfile,
    ]
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile must be used inside ProfileProvider");
  return ctx;
}
