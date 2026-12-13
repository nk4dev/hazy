import { resolveDefaultApiBaseUrl } from "@repo/api-client";

/** The hazy web app — hosts the "Connect with Hazy" approval page and item pages. */
export const HAZY_URL = import.meta.env.VITE_HAZY_URL || "https://hz.nknighta.me";
/** apps/api — the `/v1/**` JSON API this dashboard reads with Cookie SSO or `hz_…` token. */
export const API_URL = import.meta.env.VITE_API_URL || resolveDefaultApiBaseUrl();
