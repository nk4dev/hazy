import { resolveDefaultApiBaseUrl } from "@repo/api-client";

const isProdHost = () =>
  typeof window !== "undefined" &&
  (window.location.hostname === "hz.nknighta.me" ||
    window.location.hostname.endsWith(".hz.nknighta.me"));

export const env = {
  VITE_APP_URL:
    import.meta.env.VITE_APP_URL ||
    (isProdHost() ? "https://hz.nknighta.me" : "http://localhost:3100"),
  VITE_HAZY_NOTE_URL:
    import.meta.env.VITE_HAZY_NOTE_URL ||
    (isProdHost() ? "https://note.hz.nknighta.me" : "http://localhost:3000"),
  VITE_API_URL: import.meta.env.VITE_API_URL || resolveDefaultApiBaseUrl(),
};
