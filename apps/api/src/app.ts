import { Hono } from "hono";
import { cors } from "hono/cors";
import { env, isBetterAuthConfigured } from "@/env";
import { fail } from "@/lib/api/response";
import { isConnectedOrigin } from "@/lib/auth/api-token";
import { getBetterAuth } from "@/lib/auth/better-auth";
import { authMiddleware } from "@/middleware/auth";
import { ask } from "@/routes/ask";
import { collections_ } from "@/routes/collections";
import { connect, connectToken } from "@/routes/connect";
import { exportRoute } from "@/routes/export";
import { items } from "@/routes/items";
import { me } from "@/routes/me";
import { noteRoute } from "@/routes/note";
import { profilesRoute } from "@/routes/profiles";
import { readLater } from "@/routes/read-later";
import { search } from "@/routes/search";
import { webhooks } from "@/routes/webhooks";
import type { AppEnv } from "@/types/hono";

function allowedOrigins(): string[] {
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

export function createApp() {
  const app = new Hono<AppEnv>();

  app.use(
    "/api/auth/*",
    cors({
      origin: (origin) => (allowedOrigins().includes(origin) ? origin : null),
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization"],
      credentials: true,
      maxAge: 86400,
    })
  );

  app.on(["GET", "POST"], "/api/auth/*", (c) => {
    if (!isBetterAuthConfigured()) {
      return c.json(
        {
          error: {
            code: "service_not_configured",
            message: "Better Auth is not configured yet.",
          },
        },
        503
      );
    }
    return getBetterAuth().handler(c.req.raw);
  });

  const firstPartyV1Cors = cors({
    origin: (origin) => (allowedOrigins().includes(origin) ? origin : null),
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "X-Hazy-Profile-Id"],
    exposeHeaders: ["Content-Disposition"],
    credentials: true,
    maxAge: 86400,
  });

  const thirdPartyV1Cors = cors({
    origin: async (origin, c) => {
      // "Connect with Hazy": the code exchange comes from a client we don't
      // know yet (PKCE is the proof), and afterwards that client's origin is
      // allowed for as long as it holds an unrevoked `hz_…` token.
      if (c.req.path === "/v1/connect/token") return origin;
      return (await isConnectedOrigin(origin)) ? origin : null;
    },
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "X-Hazy-Profile-Id"],
    exposeHeaders: ["Content-Disposition"],
    credentials: false,
    maxAge: 86400,
  });

  app.use("/v1/*", (c, next) => {
    const origin = c.req.header("Origin");
    if (origin && allowedOrigins().includes(origin)) {
      return firstPartyV1Cors(c, next);
    }
    return thirdPartyV1Cors(c, next);
  });

  // Every thrown ApiError / ZodError -> shared envelope; anything else -> 500.
  app.onError((err) => fail(err));

  app.get("/health", (c) => c.json({ ok: true }));

  // Webhook (Svix signature, not a Clerk session): registered before the authed
  // group so its handler runs and returns before `authMiddleware` in the chain.
  app.route("/v1/webhooks", webhooks);
  // Code → token exchange: the client has no session yet, PKCE is the proof.
  app.route("/v1/connect/token", connectToken);

  const v1 = new Hono<AppEnv>();
  v1.use("*", authMiddleware);
  v1.route("/items", items);
  v1.route("/collections", collections_);
  v1.route("/ask", ask);
  v1.route("/read-later", readLater);
  v1.route("/search", search);
  v1.route("/me", me);
  v1.route("/profiles", profilesRoute);
  v1.route("/export", exportRoute);
  v1.route("/note", noteRoute);
  v1.route("/connect", connect);
  app.route("/v1", v1);

  return app;
}
