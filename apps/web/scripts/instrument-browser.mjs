#!/usr/bin/env node
// The rules this script implements — why both instruments launch the browser through this one command, and what the launch owns — are in apps/web/docs/design/instruments.md#cdp.
/**
 * The instruments' browser: the Chromium `@playwright/test` pins, headless with
 * remote debugging on `CDP_PORT` (default 9333), for both instruments to connect to.
 *
 * Usage — it starts the browser and nothing else; the site and its environment stay
 * the caller's business:
 *
 *   pnpm build && pnpm --filter @toolbox/web start -p 3111
 *   pnpm --filter @toolbox/web instrument-browser
 *   pnpm --filter @toolbox/web touch-targets http://127.0.0.1:3111
 *
 * `CDP_PORT` picks the debugging port. Extra arguments go to Chromium as they are,
 * which is how CI passes its runner's flags:
 *
 *   CDP_PORT=9341 pnpm --filter @toolbox/web instrument-browser \
 *     --no-sandbox --disable-dev-shm-usage
 *
 * It uses a throwaway profile under the OS temp directory and forwards `SIGTERM`
 * and `SIGINT` to Chromium, so `kill <this script>` stops the browser too. The
 * browser is never restarted: a browser that dies is a failure (#99).
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium } from "@playwright/test";

const port = Number(process.env.CDP_PORT ?? 9333);
const executable = chromium.executablePath();

/** A launcher that cannot start its browser must say why, and say how to fix it. */
function fail(message) {
  // oxlint-disable-next-line no-console -- this is the script's only failure output.
  console.error(message);
  process.exitCode = 1;
}

if (!existsSync(executable)) {
  fail(
    `the Chromium @playwright/test pins is not installed: ${executable}\n` +
      "Install it with: pnpm --filter @toolbox/web exec playwright install chromium",
  );
} else {
  const profile = mkdtempSync(join(tmpdir(), "toolbox-instruments-"));

  const browser = spawn(
    executable,
    [
      "--headless=new",
      "--no-first-run",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      // CI's runner flags arrive here, after the ones this script owns.
      ...process.argv.slice(2),
      "about:blank",
    ],
    { stdio: "inherit" },
  );

  /** Remove the throwaway profile, best effort: the OS temp cleaner is the backstop. */
  function discardProfile() {
    try {
      rmSync(profile, { force: true, maxRetries: 3, recursive: true, retryDelay: 100 });
    } catch {
      // A browser helper may still hold a file; the OS temp directory is throwaway.
    }
  }

  const forward = (signal) => browser.kill(signal);
  process.on("SIGINT", () => forward("SIGINT"));
  process.on("SIGTERM", () => forward("SIGTERM"));

  let failed = false;
  browser.on("error", (error) => {
    failed = true;
    discardProfile();
    fail(`the instruments' browser did not start: ${error.message}`);
  });

  browser.on("exit", (code, signal) => {
    discardProfile();
    // A spawn failure reports through `error`; its exit must not overwrite that code.
    if (!failed) process.exitCode = code ?? (signal === null ? 0 : 1);
  });
}
