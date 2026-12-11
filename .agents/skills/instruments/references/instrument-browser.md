# `instrument-browser.mjs`

The one launch command: what it starts, what it owns, and what it deliberately
does not start. The design module's `cdp` section owns the rules; this file
carries the reasons beside the launcher.

The instruments' browser: the Chromium `@playwright/test` pins, headless with
remote debugging on `CDP_PORT` (default 9333), for both instruments to connect
to.

- `fail(message)` is the launcher's only failure output; it writes to stderr and
  sets exit code 1.
- If `chromium.executablePath()` does not exist, it says so and prints
  `pnpm --filter @toolbox/web exec playwright install chromium`.
- It creates a throwaway profile under the OS temp directory, spawns Chromium
  with `--headless=new`, `--no-first-run`, `--remote-debugging-port`,
  `--user-data-dir`, then `process.argv.slice(2)` (CI's runner flags), then
  `about:blank`.
- `SIGTERM`/`SIGINT` are forwarded to Chromium, so killing the launcher stops
  the browser.
- `discardProfile()` removes the profile best effort; the OS temp cleaner is the
  backstop. A browser helper may still hold a file.
- A spawn failure reports through `error`; the later `exit` must not overwrite
  that code. Otherwise the exit code is Chromium's, or 1 when it died by signal.

It starts the browser and nothing else. The site and its environment stay the
caller's business; CI starts `next start` and the launcher in the same step, and
kills both in its `trap`.
