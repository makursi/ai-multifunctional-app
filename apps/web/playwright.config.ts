import { defineConfig } from "@playwright/test";

import { SERVER_ENV } from "./e2e/server-environment";

/**
 * The browser gate: what the site does, driven through a real browser against
 * the build that ships — accessibility included as a pass/fail gate check
 * (`apps/web/e2e/accessibility.spec.ts`), geometry left to the instruments
 * (`docs/adr/0012-playwright-for-the-browser-gate.md`, `AGENTS.md`).
 */
/*
 * The port the gate's server listens on, overridable because a worktree is a
 * full checkout: two gate runs at once would compete for 3111, and because
 * `reuseExistingServer` is on below, the second run would silently reuse the
 * first worktree's server and test the wrong build. Give each worktree its own
 * value — `PW_PORT=31216 pnpm --filter @toolbox/web e2e` — and the collision
 * cannot happen. The default keeps CI and a single checkout unchanged.
 */
const PORT = Number(process.env.PW_PORT ?? 3111);
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,

  /*
   * No retries. A retry that passes turns a flake into a green run and hides the
   * one thing this gate is for — the repo has no other check that would notice,
   * and "it is flaky" is a finding, not an inconvenience to be papered over.
   * `trace` keeps the evidence for a failure without one.
   */
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"]],

  /*
   * Two workers, not one per core: the gate races the page's placement pass, not
   * the machine's core count
   * (`docs/adr/0012-playwright-for-the-browser-gate.md`).
   */
  workers: 2,

  use: {
    baseURL: BASE_URL,
    viewport: { width: 1280, height: 900 },
    trace: "retain-on-failure",
  },

  // AVIF encoding is the slow one and the batch runs in a Worker; a default 5s
  // would be a race against the machine rather than against the page.
  expect: { timeout: 15_000 },

  projects: [{ name: "chromium", use: { browserName: "chromium", channel: "chromium" } }],

  /*
   * The production build, never `next dev`: the dev server holds hydration back
   * until its HMR origin is accepted, so the page renders and then ignores every
   * click. A green run against it would mean nothing
   * (`apps/web/docs/design/log.md`, `AGENTS.md`).
   *
   * The gate builds the App it drives because a stored picture's absolute URL is
   * a `NEXT_PUBLIC_*` value Next inlines into the browser bundle at **build**
   * time, so a server started with the value cannot supply it to a build that
   * did not see it; `BLOB_FAKE=1` selects the fake store at runtime
   * (`docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`).
   *
   * `pnpm exec next build` rather than the package script, because under pnpm 12
   * a `--` reaches `next` (`AGENTS.md`).
   */
  webServer: {
    /*
     * `pnpm exec next start -p ${PORT}`, not `pnpm start -- -p …`: under pnpm 12
     * a `--` reaches `next` (`AGENTS.md`), and the timeout below covers the cold
     * build this command makes before it starts.
     */
    command: `pnpm exec next build && pnpm exec next start -p ${PORT}`,
    env: SERVER_ENV,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
