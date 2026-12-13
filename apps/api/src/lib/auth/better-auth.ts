import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { account, session, userPreferences, users, verification } from "@/db/schema";
import { env, isBetterAuthConfigured } from "@/env";
import type { AppUser } from "@/lib/auth/current-user";
import { ensureUserProfiles } from "@/lib/auth/profile";

function resolveTrustedOrigins(): string[] {
  return [
    ...new Set([
      env.NEXT_PUBLIC_APP_URL,
      "http://localhost:3000",
      "http://localhost:3100",
      "http://localhost:3200",
      ...(env.CORS_ALLOWED_ORIGINS?.split(",")
        .map((s) => s.trim())
        .filter(Boolean) ?? []),
    ]),
  ];
}

function createBetterAuth() {
  const socialProviders =
    env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
      ? {
          github: {
            clientId: env.GITHUB_CLIENT_ID,
            clientSecret: env.GITHUB_CLIENT_SECRET,
          },
        }
      : undefined;

  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: { user: users, session, account, verification },
    }),
    user: {
      fields: {
        name: "displayName",
        image: "avatarUrl",
      },
    },
    ...(socialProviders ? { socialProviders } : {}),
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ["github"],
      },
    },
    plugins: [bearer()],
    trustedOrigins: resolveTrustedOrigins(),
    advanced: {
      database: {
        generateId: () => crypto.randomUUID(),
      },
      crossSubDomainCookies: env.COOKIE_DOMAIN
        ? { enabled: true, domain: env.COOKIE_DOMAIN }
        : { enabled: false },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (createdUser) => {
            const db = getDb();
            await db
              .insert(userPreferences)
              .values({ userId: createdUser.id })
              .onConflictDoNothing({ target: userPreferences.userId });
            await ensureUserProfiles(createdUser.id);
          },
        },
      },
    },
  });
}

let cachedAuth: ReturnType<typeof createBetterAuth> | null = null;

/** Lazily constructs Better Auth so keyless boot never crashes at module load. */
export function getBetterAuth() {
  if (!cachedAuth) {
    cachedAuth = createBetterAuth();
  }
  return cachedAuth;
}

/**
 * Resolves a Better Auth session (cookie or `Authorization: Bearer` via the
 * bearer plugin) to our internal `users` row, or null when absent/invalid.
 */
export async function resolveBetterAuthSession(headers: Headers): Promise<AppUser | null> {
  if (!isBetterAuthConfigured()) return null;
  const result = await getBetterAuth().api.getSession({ headers });
  const userId = result?.user?.id;
  if (!userId) return null;

  const row = await getDb().query.users.findFirst({ where: eq(users.id, userId) });
  return row ?? null;
}
