import { mkdirSync, writeFileSync } from "node:fs";
import { test as setup } from "@playwright/test";

const authFile = "e2e/.clerk/user.json";
const EMPTY_STATE = JSON.stringify({ cookies: [], origins: [] });

/**
 * Better Auth GitHub SSO E2E session bootstrap.
 *
 * Set `E2E_SESSION_COOKIE` (or `PLAYWRIGHT_STORAGE_STATE`) when running
 * authenticated Playwright specs against a live `apps/api` instance;
 * otherwise an empty storage state is written and signed-in specs skip.
 */
setup("authenticate", async ({ page }) => {
  mkdirSync("e2e/.clerk", { recursive: true });
  const cookie = process.env.E2E_SESSION_COOKIE;

  if (!cookie) {
    writeFileSync(authFile, EMPTY_STATE);
    setup.skip(true, "set E2E_SESSION_COOKIE to run signed-in E2E specs");
    return;
  }

  const baseURL = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000";
  const url = new URL(baseURL);
  await page.context().addCookies([
    {
      name: "better-auth.session_token",
      value: cookie,
      domain: url.hostname,
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.goto("/notes");
  await page.waitForURL("**/notes");
  await page.context().storageState({ path: authFile });
});
