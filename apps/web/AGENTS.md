<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may
all differ from your training data. Read the relevant guide in
`node_modules/next/dist/docs/` (resolved from this file's directory; in
monorepos the `next` package may not be visible from the repo root) before
writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at
`node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a
diff only re-creates the uncommitted change; committing it with your work keeps
the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md

The rules for the repository — commands, branches, the Tool contract — are in
the root `AGENTS.md`. What is here is only true inside this package.

## Where things live

```
apps/web/
├── src/                    the App: routes in src/app, Tools in src/tools
├── e2e/                    the gate: what the site does, with Playwright
├── scripts/                the instruments: what it draws, how big a hit area is (node + CDP)
├── docs/                   design.md (the entry) + design/ (one file per area), adding-a-tool.md
├── public/                 served as-is; Next.js requires it at the package root
├── assets/                 not served: the brand exports, and inbox/ for cover candidates
├── next.config.ts          the App's config
├── vitest.config.ts        the unit tests' config
└── playwright.config.ts    the gate's config
```

**Where each of these goes is the root `AGENTS.md`'s rule** — a runner's config
at the package root, the code it configures in the directory it names — and the
tree above is what that rule produces inside `apps/web`. Repository-level rules
get named in this file, never restated: two copies of a sentence drift apart.

**Every documentation path is written from the repository root** —
`apps/web/docs/design.md`, `docs/adr/0005-no-outbound-requests.md`,
`docs/agents/domain.md` — and never as a bare `docs/…`: inside this package,
`docs/` on its own would mean the App's own.

## The two tiers of browser check, and their names

The root `AGENTS.md` owns the rule that splits them, and the names, under
Conventions; this file points at it rather than stating it a second time. What
is true of this package alone: **the gate builds the App it drives**, inside its
own `webServer` (`playwright.config.ts`), so `pnpm e2e` needs no `build` ahead
of it.

## Running two worktrees at once

A worktree is a full checkout, so two can build and test side by side — but they
share two machine-wide resources, and both collisions are silent rather than
loud.

- **The gate's port.** `playwright.config.ts` reads `PW_PORT` (default 3111).
  Give every worktree its own value
  (`PW_PORT=31216 pnpm --filter @toolbox/web e2e`). A second run on a taken port
  does not fail: `reuseExistingServer` is on, so it reuses the first worktree's
  server and tests that worktree's build. **A reused server is worse than a
  wrong build on disk**: the gate's build carries the run's own build-time
  values (`NEXT_PUBLIC_BLOB_HOST` is inlined into the browser bundle), so a
  server another worktree or an earlier run started can serve exports that name
  a different host, and the gate would pass on a page this run never built. What
  a person must do: if a run reuses a server, stop that server and run again —
  or run `CI=1 PW_PORT=<port> pnpm --filter @toolbox/web e2e`, which turns reuse
  off so a taken port fails loudly instead of testing the wrong build. The
  gate's own build is what its server serves; there is no `build` task ahead of
  it to fall back on.
- **The pnpm store lock between two checkouts.** Two `pnpm` invocations from
  different worktrees can collide on the store's operation lock
  (`ERR_PNPM_STORE_DIR_OPEN_OPERATION_LOCK … access denied`) before the task
  starts. Run them one at a time; when a root `turbo` command dies this way, the
  package script run from `apps/web` is the same task without the extra pnpm
  layer. A single run that fails this way is not a collision, and the root
  `AGENTS.md` Gotchas names the two strings.
