import { createMiddleware } from "hono/factory";
import { UnauthorizedError } from "@/lib/api/errors";
import { API_TOKEN_PREFIX, resolveApiToken } from "@/lib/auth/api-token";
import { resolveBetterAuthSession } from "@/lib/auth/better-auth";
import { authenticate, resolveUser } from "@/lib/auth/current-user";
import { resolveActiveProfile } from "@/lib/auth/profile";
import type { AppEnv } from "@/types/hono";

/**
 * Gate for `/v1/**` (except the webhook and `/v1/connect/token`): verify the
 * session/bearer, resolve the internal user row and active profile, and stash
 * them on the context. Supports:
 * 1. `hz_…` connected-app tokens (`authVia: "api_token"`)
 * 2. Better Auth sessions via cookie or Bearer plugin (`authVia: "better_auth"`)
 * 3. Clerk session JWTs during transition (`authVia: "clerk"`)
 */
export const authMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const requestedProfileId = c.req.header("X-Hazy-Profile-Id");
  const bearer = c.req.header("Authorization")?.replace(/^Bearer\s+/i, "");
  if (bearer?.startsWith(API_TOKEN_PREFIX)) {
    const user = await resolveApiToken(bearer);
    if (!user) throw new UnauthorizedError();
    c.set("user", user);
    c.set("profile", await resolveActiveProfile(user.id, requestedProfileId));
    c.set("authVia", "api_token");
    return next();
  }

  const betterAuthUser = await resolveBetterAuthSession(c.req.raw.headers);
  if (betterAuthUser) {
    c.set("user", betterAuthUser);
    c.set("profile", await resolveActiveProfile(betterAuthUser.id, requestedProfileId));
    c.set("authVia", "better_auth");
    return next();
  }

  const clerkId = await authenticate(c.req.raw);
  if (!clerkId) throw new UnauthorizedError();
  const user = await resolveUser(clerkId);
  c.set("user", user);
  c.set("profile", await resolveActiveProfile(user.id, requestedProfileId));
  c.set("authVia", "clerk");
  await next();
});
