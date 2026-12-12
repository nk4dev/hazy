import type {
  AskResponseDTO,
  AskThreadDetailDTO,
  AskThreadListDTO,
  CollectionDTO,
  CollectionDetailDTO,
  CollectionItemRefDTO,
  CollectionSummaryDTO,
  ConnectCodeDTO,
  ConnectedAppDTO,
  EntityProfilesDTO,
  MeDTO,
  PaginatedResponse,
  ProfileDTO,
  ReadLaterQueueDTO,
  ReadLaterStateDTO,
  ReadLaterStatsDTO,
  ReadLaterStatus,
  SavedUrlDTO,
  SearchResponseDTO,
} from "./types";

/** Thrown for every non-2xx response and every `{ error }` envelope. */
export class ApiClientError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
    readonly details?: unknown
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

export interface HazyClientConfig {
  /** e.g. `https://api.hz.nknighta.me` (no trailing `/v1`). */
  baseUrl: string;
  /** Resolves the current Clerk session token, or null when signed out. */
  getToken: () => Promise<string | null>;
  /** Resolves the active profile id for `X-Hazy-Profile-Id`, if any. */
  getProfileId?: () => string | null;
}

type RequestInitLite = {
  method?: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  signal?: AbortSignal;
};

type Envelope<T> =
  | { data: T }
  | { error: { code: string; message: string; details?: unknown } };

/** Fetches a binary response (image download) rather than the `{ data }` JSON envelope. */
function createBinaryRequest(config: HazyClientConfig) {
  return async function requestBinary(
    path: string
  ): Promise<{ blob: Blob; contentType: string }> {
    const url = new URL(`/v1${path}`, config.baseUrl);
    const token = await config.getToken();
    const profileId = config.getProfileId?.() ?? null;
    const res = await fetch(url, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(profileId ? { "X-Hazy-Profile-Id": profileId } : {}),
      },
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => null)) as Envelope<never> | null;
      if (json && "error" in json) {
        throw new ApiClientError(
          json.error.code,
          json.error.message,
          res.status,
          json.error.details
        );
      }
      throw new ApiClientError("internal_error", `Request failed (${res.status})`, res.status);
    }
    const blob = await res.blob();
    return { blob, contentType: res.headers.get("content-type") ?? blob.type };
  };
}

function createRequest(config: HazyClientConfig) {
  return async function request<T>(path: string, init: RequestInitLite = {}): Promise<T> {
    const url = new URL(`/v1${path}`, config.baseUrl);
    for (const [key, value] of Object.entries(init.query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }

    const token = await config.getToken();
    const profileId = config.getProfileId?.() ?? null;
    const res = await fetch(url, {
      method: init.method ?? "GET",
      headers: {
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(profileId ? { "X-Hazy-Profile-Id": profileId } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: init.signal,
    });

    const json = (await res.json().catch(() => null)) as Envelope<T> | null;
    if (json && "error" in json) {
      throw new ApiClientError(json.error.code, json.error.message, res.status, json.error.details);
    }
    if (!res.ok || !json || !("data" in json)) {
      throw new ApiClientError("internal_error", `Request failed (${res.status})`, res.status);
    }
    return json.data;
  };
}

export interface ItemPatch {
  title?: string | null;
  domain?: string | null;
  summary?: string | null;
  ogImageUrl?: string | null;
  tags?: string[];
}

export interface CollectionPatch {
  name?: string;
  description?: string | null;
  color?: string | null;
}

export interface AskInput {
  question: string;
  answerLanguageOverride?: "en" | "ja";
  collectionIds?: string[];
}

export interface ConnectAuthorizeInput {
  clientName: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: "S256";
}

export function createHazyClient(config: HazyClientConfig) {
  const request = createRequest(config);
  const requestBinary = createBinaryRequest(config);

  return {
    items: {
      list: (
        query: { sort?: "newest" | "oldest"; cursor?: string; limit?: number } = {},
        signal?: AbortSignal
      ) => request<PaginatedResponse<SavedUrlDTO>>("/items", { query, signal }),
      save: (url: string) => request<SavedUrlDTO>("/items", { method: "POST", body: { url } }),
      get: (id: string, signal?: AbortSignal) =>
        request<SavedUrlDTO>(`/items/${id}`, { signal }),
      update: (id: string, patch: ItemPatch) =>
        request<SavedUrlDTO>(`/items/${id}`, { method: "PATCH", body: patch }),
      remove: (id: string) => request<{ id: string }>(`/items/${id}`, { method: "DELETE" }),
      refetch: (id: string) =>
        request<SavedUrlDTO>(`/items/${id}/refetch`, { method: "POST" }),
      summarize: (id: string) =>
        request<SavedUrlDTO>(`/items/${id}/summarize`, { method: "POST" }),
      setProfiles: (id: string, profileIds: string[]) =>
        request<EntityProfilesDTO>(`/items/${id}/profiles`, {
          method: "PATCH",
          body: { profileIds },
        }),
      downloadImage: (id: string) => requestBinary(`/items/${id}/image`),
    },

    collections: {
      list: () => request<{ items: CollectionDTO[] }>("/collections"),
      get: (id: string, signal?: AbortSignal) =>
        request<CollectionDetailDTO>(`/collections/${id}`, { signal }),
      create: (input: { name: string; description?: string; color?: string }) =>
        request<CollectionDTO>("/collections", { method: "POST", body: input }),
      update: (id: string, patch: CollectionPatch) =>
        request<CollectionDTO>(`/collections/${id}`, { method: "PATCH", body: patch }),
      remove: (id: string) =>
        request<{ id: string }>(`/collections/${id}`, { method: "DELETE" }),
      addItem: (collectionId: string, savedUrlId: string) =>
        request<CollectionItemRefDTO>(`/collections/${collectionId}/items`, {
          method: "POST",
          body: { savedUrlId },
        }),
      removeItem: (collectionId: string, savedUrlId: string) =>
        request<CollectionItemRefDTO>(`/collections/${collectionId}/items/${savedUrlId}`, {
          method: "DELETE",
        }),
      summarize: (id: string, locale?: "en" | "ja") =>
        request<CollectionSummaryDTO>(`/collections/${id}/summarize`, {
          method: "POST",
          body: { locale },
        }),
      setProfiles: (id: string, profileIds: string[]) =>
        request<EntityProfilesDTO>(`/collections/${id}/profiles`, {
          method: "PATCH",
          body: { profileIds },
        }),
    },

    ask: {
      ask: (input: AskInput) => request<AskResponseDTO>("/ask", { method: "POST", body: input }),
      threads: () => request<AskThreadListDTO>("/ask/threads"),
      thread: (id: string, signal?: AbortSignal) =>
        request<AskThreadDetailDTO>(`/ask/threads/${id}`, { signal }),
      deleteThread: (id: string) =>
        request<{ id: string }>(`/ask/threads/${id}`, { method: "DELETE" }),
      followUp: (threadId: string, input: AskInput) =>
        request<AskResponseDTO>(`/ask/threads/${threadId}/messages`, {
          method: "POST",
          body: input,
        }),
      setThreadProfiles: (id: string, profileIds: string[]) =>
        request<EntityProfilesDTO>(`/ask/threads/${id}/profiles`, {
          method: "PATCH",
          body: { profileIds },
        }),
    },

    readLater: {
      queue: () => request<ReadLaterQueueDTO>("/read-later"),
      stats: () => request<ReadLaterStatsDTO>("/read-later/stats"),
      setStatus: (input: {
        itemId: string;
        status: ReadLaterStatus;
        snoozedUntil?: string;
      }) =>
        request<ReadLaterStateDTO>(`/read-later/${input.itemId}`, {
          method: "PATCH",
          body: { status: input.status, snoozedUntil: input.snoozedUntil },
        }),
    },

    search: (q: string, limit?: number, signal?: AbortSignal) =>
      request<SearchResponseDTO>("/search", { query: { q, limit }, signal }),

    me: {
      get: () => request<MeDTO>("/me"),
      updatePreferences: (patch: Partial<MeDTO["preferences"]>) =>
        request<MeDTO["preferences"]>("/me", { method: "PATCH", body: patch }),
    },

    profiles: {
      list: () => request<{ profiles: ProfileDTO[] }>("/profiles"),
      create: (input: { name: string }) =>
        request<{ profile: ProfileDTO }>("/profiles", { method: "POST", body: input }),
      update: (id: string, input: { name: string }) =>
        request<{ profile: ProfileDTO }>(`/profiles/${id}`, { method: "PATCH", body: input }),
      remove: (id: string) =>
        request<{ ok: boolean }>(`/profiles/${id}`, { method: "DELETE" }),
    },

    // "Connect with Hazy" — needs a Clerk session (a connected app's own
    // `hz_…` token gets 403 here). The code → token exchange is the public
    // `POST /v1/connect/token`, called by the third-party client, not by hazy.
    connect: {
      authorize: (input: ConnectAuthorizeInput) =>
        request<ConnectCodeDTO>("/connect/authorize", { method: "POST", body: input }),
      apps: () => request<{ items: ConnectedAppDTO[] }>("/connect/apps"),
      revoke: (id: string) => request<{ id: string }>(`/connect/apps/${id}`, { method: "DELETE" }),
    },
  };
}

export type HazyClient = ReturnType<typeof createHazyClient>;
