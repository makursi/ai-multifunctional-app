import { defineConfig } from "@playwright/test";

import { SERVER_ENV } from "./e2e/server-environment";

/**
 * The browser gate: what the site *does*, driven through a real browser, against
 * the build that ships.
 *
 * It answers the half of the pre-flight checklist that is about behaviour — a
 * real click landing on the control it looks like it landed on, a file going in
 * and five files coming out that decode back, and a page that reaches nothing
 * off this origin. The other half is geometry and computed style (does anything
 * move, is anything under 44px) and stays in `scripts/` with the two
 * instruments: they measure the same page twice on one machine, which a test
 * runner cannot express and CI could not reproduce. The one exception is
 * `e2e/accessibility.spec.ts`: an accessible name, role or contrast is a
 * pass/fail assertion with no number to read, so it is a gate check.
 *
 * The browser is the one this package pins (`@playwright/test`), not the Chrome
 * those instruments connect to. Playwright 1.63 pins Chrome for Testing 153 and
 * this config asks for it by name (`channel: "chromium"`) rather than for the
 * headless shell that `chromium` means by default: the instruments were measured
 * on Chrome 153 in `--headless=new`, and the two reading the same build in the
 * same mode is worth one explicit line. What the two still do not share is a
 * lockfile. Install it once with
 * `pnpm --filter @toolbox/web exec playwright install chromium`.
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
   * Two workers, not one per core. The page places its floating layers in a pass
   * after the click that opens them, so a run with a worker per core measured
   * failures whose only cause was the click arriving before that pass — the same
   * family `apps/web/docs/design/log.md` records, and the same argument the
   * `expect` timeout below makes for AVIF. The gate is meant to race the page, not
   * the machine's core count, and a CI runner has the two cores this asks for.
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
   * click. A green run against it would mean nothing — see `apps/web/docs/design/log.md`
   * and the Gotchas in `AGENTS.md`.
   *
   * The gate builds the App it drives, and that is one line more than the obvious
   * arrangement for a reason the browser exports carry (#270, #276). A stored
   * picture's absolute URL is the store's public host plus the document's path,
   * and the host is a `NEXT_PUBLIC_*` value: Next inlines it into the browser
   * bundle at **build** time, because both exporters run in the browser. A server
   * started with the value cannot supply it to a build that did not see it, so
   * `webServer.env` alone is not enough — and a gate must not depend on a value a
   * caller's shell happened to set, nor does CI have a store host to set. So the
   * command below makes the build with this run's environment and serves it;
   * `BLOB_FAKE=1` is the runtime half, selecting the fake store.
   *
   * `pnpm exec next build` rather than the package script for the same reason the
   * start command is spelled out: under pnpm 12 a `--` reaches `next`.
   */
  webServer: {
    /*
     * Not `pnpm start -- -p 3111`: under pnpm 12 the `--` reaches `next` and it
     * reads `-p` as a project directory. (`pnpm start -p 3111` also works; this
     * form is spelled out so the two scripts' headers can be corrected to match.)
     *
     * The timeout covers the build the gate makes before it starts: a cold
     * production build is minutes on a loaded CI runner, and a timeout that fires
     * while `next build` is still working would report the page, not the build.
     */
    command: `pnpm exec next build && pnpm exec next start -p ${PORT}`,
    env: SERVER_ENV,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
