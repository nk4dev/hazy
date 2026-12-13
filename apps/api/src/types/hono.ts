import type { AppUser } from "@/lib/auth/current-user";
import type { AppProfile } from "@/lib/auth/profile";

/** Hono generics for the authed part of the API — `c.get("user")` is the
 * resolved internal `users` row, `c.get("profile")` is the active profile
 * resolved from `X-Hazy-Profile-Id`, and `authVia` says which kind of bearer
 * got it there (a connected app's `hz_…` token can't manage connections). */
export type AppEnv = {
  Variables: {
    user: AppUser;
    profile: AppProfile;
    authVia: "clerk" | "better_auth" | "api_token";
  };
};
