import { createAuthClient } from "better-auth/react";

const PROD_API_BASE_URL = "https://api.hz.nknighta.me";

function isProdHost(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return host === "hz.nknighta.me" || host.endsWith(".hz.nknighta.me");
}

/**
 * Resolves the hazy API base URL across Vite SPAs (`VITE_API_URL`) and
 * legacy Next.js builds (`NEXT_PUBLIC_API_URL`), defaulting to production on
 * `*.hz.nknighta.me` or local dev otherwise.
 */
export function resolveDefaultApiBaseUrl(): string {
  const viteUrl = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env
    ?.VITE_API_URL;
  if (viteUrl) return viteUrl;
  if (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (isProdHost()) {
    return PROD_API_BASE_URL;
  }
  return "http://localhost:8787";
}

export function createHazyAuthClient(baseUrl?: string) {
  return createAuthClient({
    baseURL: baseUrl ?? resolveDefaultApiBaseUrl(),
    basePath: "/api/auth",
    fetchOptions: {
      credentials: "include",
    },
  });
}

export type HazyAuthClient = ReturnType<typeof createHazyAuthClient>;

export const authClient: HazyAuthClient = createHazyAuthClient();

export const useSession = authClient.useSession;

export function signInWithGitHub(callbackURL?: string) {
  return authClient.signIn.social({
    provider: "github",
    ...(callbackURL ? { callbackURL } : {}),
  });
}

export function signOut() {
  return authClient.signOut();
}
