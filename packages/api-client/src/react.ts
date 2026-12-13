"use client";

import { useMemo } from "react";
import {
  authClient,
  createHazyAuthClient,
  type HazyAuthClient,
  resolveDefaultApiBaseUrl,
  signInWithGitHub,
  signOut,
  useSession,
} from "./auth";
import { createHazyClient, type HazyClient } from "./client";

export const HAZY_PROFILE_STORAGE_KEY = "hazy:profile-id";

function readStoredProfileId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(HAZY_PROFILE_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * The hazy API client wired to Better Auth cookie sessions (`credentials: "include"`)
 * and the active profile (`X-Hazy-Profile-Id`). Memoised on `baseUrl` so
 * react-query's `queryFn` identity stays stable.
 */
export function useHazyClient(baseUrl?: string): HazyClient {
  const resolvedBaseUrl = baseUrl ?? resolveDefaultApiBaseUrl();
  return useMemo(
    () =>
      createHazyClient({
        baseUrl: resolvedBaseUrl,
        credentials: "include",
        getProfileId: readStoredProfileId,
      }),
    [resolvedBaseUrl]
  );
}

export {
  authClient,
  createHazyAuthClient,
  resolveDefaultApiBaseUrl,
  signInWithGitHub,
  signOut,
  useSession,
  type HazyAuthClient,
};
