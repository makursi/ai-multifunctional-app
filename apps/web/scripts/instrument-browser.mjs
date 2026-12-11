#!/usr/bin/env node

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium } from "@playwright/test";

const port = Number(process.env.CDP_PORT ?? 9333);
const executable = chromium.executablePath();

function fail(message) {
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

      ...process.argv.slice(2),
      "about:blank",
    ],
    { stdio: "inherit" },
  );

  function discardProfile() {
    try {
      rmSync(profile, { force: true, maxRetries: 3, recursive: true, retryDelay: 100 });
    } catch {}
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

    if (!failed) process.exitCode = code ?? (signal === null ? 0 : 1);
  });
}
