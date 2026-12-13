import { createHazyClient, resolveDefaultApiBaseUrl } from "@repo/api-client";

const client = createHazyClient({
  baseUrl: import.meta.env.VITE_API_URL || resolveDefaultApiBaseUrl(),
  credentials: "include",
});

export const api = client.note;
