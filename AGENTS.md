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

`toolbox` is a pnpm + Turborepo monorepo. Its single deployable is `apps/web`, a
Next.js site made of single-purpose browser tools.

## Commands

| Command                                    | Purpose                                            |
| ------------------------------------------ | -------------------------------------------------- |
| `pnpm dev`                                 | run the site via `turbo run dev`                   |
| `pnpm start`                               | serve the production build                         |
| `pnpm build`                               | production build                                   |
| `pnpm lint`                                | `oxlint --type-aware --deny-warnings` per package  |
| `pnpm lint:fix`                            | same, with `--fix`                                 |
| `pnpm typecheck`                           | `tsc --noEmit` per package                         |
| `pnpm test`                                | run Vitest via `turbo run test`                    |
| `pnpm e2e`                                 | the browser gate below, via `turbo run e2e`        |
| `pnpm fmt`                                 | format the repo with Oxfmt                         |
| `pnpm fmt:check`                           | check formatting without writing                   |
| `pnpm check:readme`                        | check the two READMEs against each other           |
| `pnpm check:docs`                          | check the instruments' manifest both ways          |
| `pnpm check:docs --falsify`                | prove the manifest check can fail                  |
| `pnpm check:comment-pointers`              | every pointer a comment carries resolves           |
| `pnpm check:comment-pointers --falsify`    | prove the pointer check can fail                   |
| `pnpm check:instrument-comments`           | enforce ADR-0022's rule on the instruments         |
| `pnpm check:instrument-comments --falsify` | prove the check can fail                           |
| `pnpm check:primitive-comments`            | the generated Primitive layer carries no comment   |
| `pnpm check:primitive-comments --falsify`  | prove the check can fail                           |
| `pnpm check:banned-calls`                  | the source rules no linter can express             |
| `pnpm check:banned-calls --falsify`        | prove the source rules can fail                    |
| `pnpm census:comments`                     | report comment mass per surface; not in the gate   |
| `pnpm gate`                                | the CI chain locally (`--full` adds build and e2e) |

**The two instruments** live in `apps/web/scripts/` (`node:` plus CDP, against
the Chromium `instrument-browser.mjs` starts — the launcher measures nothing and
is the one file there that takes a dependency, `@playwright/test`; the shared
`cdp.mjs` takes none). `pnpm --filter @toolbox/web fingerprint capture|compare`
(`ui-fingerprint.mjs`) snapshots every page at five widths in both colour
schemes and diffs two snapshots; it stays local.
`pnpm --filter @toolbox/web touch-targets` (`touch-targets.mjs`) measures every
`.touch-target` control's hit area and checks the controls and regions each page
declares. **CI runs that one**, with its falsification mode, as the Hit areas
step in `.github/workflows/ci.yml` — after the gate, on the build the gate
already drove, with the browser the gate pinned. What it can fail on is in the
instruments' module (`apps/web/docs/design/instruments.md#touch-targets`), and
how to run or edit either instrument — including starting the browser with
`pnpm --filter @toolbox/web instrument-browser` — is in the model-invoked
`instruments` skill (`.agents/skills/instruments/SKILL.md`).

`pnpm e2e` is the other half, and it **is** a `turbo` task: `@playwright/test`
against a production build, in `apps/web/e2e/`, never on `dev`. **The gate's
`webServer` is the one owner of that build** (`apps/web/playwright.config.ts`):
it runs `next build && next start` with the gate's own environment. The `e2e`
task does **not** depend on `build` in `turbo.json`. It needs its browser once
per machine — `pnpm --filter @toolbox/web exec playwright install chromium`; on
a slow link
`PLAYWRIGHT_DOWNLOAD_HOST=https://cdn.npmmirror.com/binaries/playwright` turns
ten minutes into one.

## Layout

- `apps/web` — the only App, arranged the way Next.js documents for a project
  that uses `src` (see “Project structure and organization” in the installed
  `next` package's docs). `src/app` is the routing tree plus this project's own
  site-level files there (`globals.css` — the layer order, the document's
  typography, and the handful of rules that are geometry rather than decoration
  — the tests for the icon check, and `css-properties.d.ts`, which types a `--*`
  custom property on `style` so no call site needs a cast).
- The rest of `src` is ours, and the rule for it is **who owns it**: code a
  route or a Tool owns lives with it — a Tool's whole implementation is
  `src/tools/<slug>/` (`core/` pure and tested, `worker/`, `hooks/`, `meta.ts`,
  `README.md`), and the Tool Registry is `src/tools/registry.ts` with its
  `ToolMeta` in `src/tools/types.ts`; code no single route owns goes to
  `src/components/<name>/<name>.tsx`, `src/hooks/<name>/<name>.ts`, or
  `src/lib/` for helpers that are not UI.
- `apps/web/src/server/` — the App's server-only layer, and **the only code that
  runs only on the server**: every file imports `server-only`, it is the only
  thing that talks to the image store, and it is the only reader of that store's
  environment (`BLOB_FAKE`, `BLOB_INVENTORY_TOKEN`; the store id and the
  platform's short-lived OIDC token are read by the SDK itself). It returns
  minimal data (a pathname and a content type; an object's pathname, size and
  upload time for the inventory — never an SDK object) and states its
  authorisation as the origin check, the content checks, and the bearer token
  the inventory requires **only when that token is configured**. The route
  handlers under `src/app/api/images/` are thin wrappers that hold no
  `process.env` read and no storage call. `SITE_URL` and `NEXT_PUBLIC_BLOB_HOST`
  keep the readers they already have (`src/lib/site.ts`, the Tool's
  `core/blob-host.ts`): this layer owns the store's configuration, not every
  environment value in the App. The decision that created it is
  `docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`.
- Directory name equals file name, kebab-case, and no barrel files: every import
  names the file it wants.
- **Ownership is the threshold here, not the number of consumers** — Conventions
  names the one place consumer count decides (`packages/*`).
- `packages/tsconfig` — the only Package: shared TypeScript config, no runtime
  code.
- **A runner's config sits at the package root; the code it configures lives in
  the directory it names.** `apps/web/playwright.config.ts` configures
  `apps/web/e2e/`, `apps/web/vitest.config.ts` configures the `__tests__/`
  directories under `src/`. Which tier a browser check belongs to is a rule of
  its own, in Conventions below.
- **Docs are repo-level or App-level by the ownership rule above.** At the root:
  `docs/adr/` — decisions worth not re-litigating — `docs/agents/` — how agents
  file issues and read these docs — and `CONTEXT.md`, the vocabulary. Inside the
  App: `apps/web/docs/design.md` — the entry to the design doc set, with one
  module per rule area under `apps/web/docs/design/` — and
  `apps/web/docs/adding-a-tool.md` — the contract for the thing this repo does
  most: what a Tool has to pass, which files it touches, where its code lives,
  and the order the work happens in.

## Conventions

- **Root scripts only delegate.** Root `package.json` runs `turbo run <task>`;
  the actual task commands live in each package. Never put task logic in the
  root. The exception is repo-level tooling that belongs to no package: `fmt`
  and `fmt:check` run Oxfmt across the whole repository, `check:readme` runs
  `scripts/check-readme-parity.mjs` across its two READMEs, and `gate` runs
  `scripts/gate.mjs` — the CI chain for the whole repository; none has a package
  to live in, and none gains parallelism or caching as a task.
- **A Tool is not a Package.** No `packages/<tool-name>`. Shared code moves to
  `packages/*` when a second consumer reuses it, and Tool metadata lives beside
  its implementation.
- **Toolchain is Oxlint + Oxfmt.** There is no ESLint, Prettier or Biome
  anywhere; do not add configuration for them. Lint config is a root baseline
  (`.oxlintrc.json`) plus small per-package files that `extends` it — only
  `rules`, `plugins` and `overrides` are inheritable, so `env`, `settings` and
  `ignorePatterns` stay per package.
- **Type-aware linting runs from package scripts**
  (`oxlint --type-aware --deny-warnings`), never from `lint-staged`, which runs
  only `oxfmt` and a non-type-aware `oxlint --fix` on staged files. **A warning
  is a failure**: `suspicious` is a warn category, so without `--deny-warnings`
  a rule still prints and the run still exits 0 — which is how `no-shadow`
  reported a shadowed helper in `image-header.ts` and nothing stopped it.
- **Types are checked by `tsc`**, not by Oxlint's `--type-check` (still
  experimental).
- **Tests are Vitest unit tests in a `__tests__` directory beside the code they
  cover, named `*.test.ts`.** They run in a Node environment with no Next or
  DOM, and `@/*` resolves through `apps/web/vitest.config.ts`; see
  `docs/adr/0003-vitest-for-unit-tests.md`. `vite` is a required peer of
  `vitest`, so the two are versioned together in the catalog.
- **Browser checks split by what they claim, not by tool.** An **instrument**
  (`apps/web/scripts/`, `node:` plus CDP, connecting to a Chrome — one you
  started, or the one the CI step starts for the hit areas) measures the
  rendered page and prints numbers — geometry, computed style, whether anything
  moved — and it **reaches the state it measures** itself where a region only
  exists there: dropping a file, pressing the page's own action. Reaching a
  state is not asserting it, so what the site _does_ — the bytes that come out,
  the names they carry, the requests it makes — stays the gate's. A **gate**
  (`apps/web/e2e/`, `@playwright/test`) asserts what the site does and blocks a
  PR, on every change, against the production build. A claim about how something
  is drawn goes in `scripts/`; a claim about what it does goes in `e2e/`; when
  it could be either, `scripts/` wins, because geometry wants pixels rather than
  an expectation. Both words are defined in `CONTEXT.md` and the reasoning is in
  `docs/adr/0012-playwright-for-the-browser-gate.md`. The instrument that
  carries a threshold — the hit areas — runs in CI as well; the one whose
  "before" is a file a person saved stays local. **The directories are named for
  the tier, not for the tool, and neither is a `tests/`**: the unit tests are
  already `__tests__/*.test.ts` beside the code they cover, so a third name
  would say nothing about which runner runs what.
- **CI is the eight steps in `.github/workflows/ci.yml`, and `pnpm gate` is that
  chain locally** — format, the document checks and the source rules with their
  falsification runs, lint, types, tests, then `--full` adds `build` and `e2e`;
  the hit-area instrument stays CI's step because it needs a server and a
  Chrome. **The `e2e` step's own build is the one its server serves**
  (`apps/web/playwright.config.ts`'s `webServer`), so the `build` step before it
  is the tree's build check rather than a cache the gate reads — the gate must
  not serve a build made outside its environment. The pre-push hook runs
  `pnpm gate`, and a commit that bypasses the hooks with `--no-verify` is
  finished when the same chain has passed by hand — not before.
- **The README is one document in two languages.** `README.md` is the English
  original and the one GitHub shows; `README.zh-CN.md` is its Chinese
  translation. `pnpm check:readme` (`scripts/check-readme-parity.mjs`) compares
  the heading structure, every language-tagged code block verbatim, and the
  links and inline code spans — the parts a translation has no licence to change
  — because a translation that quietly stops tracking the original is invisible
  in review.
- **Server-only values** such as `SITE_URL` are read in server components and
  route metadata, never inlined into client code. `SITE_URL` is declared in the
  build task's `env` _and_ `.env*` is in its `inputs`, so a changed `.env.local`
  cannot be served a cached build with a stale origin.
- **Catalog versions.** The catalog holds versions shared by more than one
  package plus the repo toolchain; single-consumer dependencies use literal
  ranges in their own `package.json`. `typescript` and `oxlint-tsgolint` are
  pinned exactly because tsgolint tracks one TypeScript release, and
  `server-only` is pinned exactly because it has one release (`0.0.1`): `^0.0.1`
  would allow no other version, so a caret there would be a range in name only.
- Commits are English, conventional commits.
- **UI work follows the design doc set.** Start at `apps/web/docs/design.md`:
  the invariants that must never be missed, the directions already rejected, and
  the table from "what you are touching" to the file that owns the rule. Change
  the file that owns the rule, run `apps/web/docs/design/checklist.md` before
  merging, and update the owning file in the same commit as the change. The
  visual language comes from the `minimalist-ui` protocol, the gates from
  `design-taste-frontend`.
- **Before writing or editing any comment, load the `code-comments` skill.** A
  comment states one mechanism, and every other kind of knowledge has a home.
  Code says what the program does, the docs say why it is shaped that way, the
  agent rules say what may not be done; a rationale, a rule or a restatement
  moves to one of those homes, and the line keeps one sentence and a pointer
  written from the repository root. The model is
  `docs/adr/0023-a-comment-carries-one-mechanism-and-knowledge-has-a-home.md`;
  the test is the model-invoked `code-comments` skill.
- **Nothing is loaded from a third party.** The CSP in `apps/web/next.config.ts`
  allows `img-src 'self'` and `font-src 'self'`, so images, fonts and icons are
  all self-hosted or built at build time. See
  `docs/adr/0005-no-outbound-requests.md`.

## Gotchas

Traps that cost an hour to find the first time and that no check can see.

- **Verify UI against the production build** (`pnpm build && pnpm start`),
  because `next dev` holds back hydration until its HMR origin is accepted, so
  the page renders and then ignores every click. `apps/web/docs/design/log.md`
  carries the method, the evidence and what is still unverified.
- **A fixture that measures size has to be incompressible.** An index multiplied
  by a constant is periodic and compresses to nothing — a 3000×3000 "noise" PNG
  came out at 206 KB — so quality and file-size assertions pass on an image that
  has neither. Print the fixture's own size before trusting the measurement.
- **Wait for the state that receives the next step, not for an absence.**
  Polling for a transient control to disappear succeeds before React has
  rendered it at all, which reads as an empty result; wait for the control to go
  disabled and then enabled again. A keystroke needs its receiver too: after a
  menu press or close, wait for the caret, or for the focused row, before
  typing, because a character typed into the gap lands where the previous state
  left it; `e2e/rich-text-editor.spec.ts` reddened `main` on this and now waits
  on `caretBlock`.
- **A scratch file goes in the OS temporary directory.** A spec draft, an issue
  body, a PR body, a log — anything that is not part of the change — goes there,
  never in the repository or its parent; a PR body reaches the tracker with
  `gh pr create --body-file <temp path>`. The reason is that the parent
  directory is outside what `git status` can report, so no check will ever find
  a leftover.
- **A write-confined session's store-lock failure is not a worktree collision.**
  The first `pnpm` command dies on `ERR_PNPM_STORE_DIR_OPEN_OPERATION_LOCK` /
  `Failed to open the store operation lock` / `拒绝访问 (os error 5)`, because a
  write-confined session cannot write the package manager's lock, which lives
  outside the workspace. Pulling oxfmt out of `node_modules` fails too, with
  `spawn EPERM` on every file, because the formatter spawns a child per file.
  The checks run under full access — ask for it once, before the first command —
  and a session that cannot be granted it says so, because running the steps by
  hand and reporting them is a different sentence from "the gate passed".
- **`next build` rewrites `apps/web/CLAUDE.md`**, the agent-rules block Next
  re-adds itself. Run `pnpm fmt` after a build so the tree reads clean.
- **A build that dies spawning a worker** —
  `node process exited before we could connect`, exit code `0xc0000142` — is a
  Turbopack flake on this machine. Retry once before treating it as a
  regression.
- **The gate's `webServer` builds the tree when it starts, so an edit made while
  that build runs reddens it.** The failure names the build and does not
  reproduce: `[WebServer] Failed to type check.` then
  `Error: Process from config.webServer was not able to start.` Finish the edit
  before starting the gate; a `webServer` failure that a direct `pnpm typecheck`
  and `pnpm build` cannot reproduce is that race, not a regression.
- **Build large fixtures in a page that is not the one under test.** Generating
  a 13.7 MB PNG and then uploading it from that same page wedged the renderer
  twice; a fresh page took the same file in 9 ms. The mechanism is unknown, so
  the habit is the rule: build in one page, upload in another.
- **A control can pass keyboard QA and be dead to the mouse.** `.touch-target`
  grows a hit area with a pseudo-element, and a pseudo-element's clicks belong
  to the element it is generated on: put the class on the element that owns the
  click — a `<button>`, an `<a>`, a `<label for>` — never on a wrapper that only
  renders one. A key never hits a pseudo-element, so the keyboard keeps working
  and the bug survives a Space-key QA pass; `e2e/interaction.spec.ts` presses at
  coordinates for this reason, and it has been watched fail on it. The same
  overlay also masks an inner element a platform control needs: on
  `input[type=range]` it sits above the browser's own thumb, and
  `pointer-events: none` is the repair. Both halves, with the measurements, are
  in `apps/web/docs/design/components.md`.
- **`shadcn add` works only through this machine's wrapper.** The registry host
  is SNI-blocked here, so the bare CLI dies in the TLS handshake (`ECONNRESET`)
  with nothing in the error to act on. `C:\Users\29634\.local\bin\shadcn` —
  outside version control, and a premise of
  `docs/adr/0016-the-component-layer-is-shadcn-ui-again.md` — points the CLI at
  a local proxy and calls the real shim; `SHADCN_WRAPPER_INFO=1` prints what it
  resolved. The site does not depend on it — the Primitive layer is vendored in
  `apps/web/src/components/ui/` — so what it still decides is the next Primitive
  (`docs/adr/0018-one-component-layer.md`). Run `pnpm fmt` after a generation: a
  regenerated file arrives in the registry's own formatting.
- **A pull request that conflicts with `main` gets no CI run at all.** A
  `pull_request` workflow runs against the merge commit GitHub builds for the
  PR, and a conflicting PR has none: the checks list stays empty and the silence
  reads like a workflow that never triggered. Rebase onto `main` — or merge it
  in — and the run appears; until then the local checks are the only evidence,
  and a reviewer sees an untested diff.
- **`page.mouse.click` drops coordinates outside the viewport without a word.**
  `boundingBox()` is viewport-relative and does not scroll, so a row measured
  below the fold produces a click that lands nowhere — which reads as a missing
  handler rather than a missing scroll. Measure _after_
  `scrollIntoViewIfNeeded()`, and assert the point is inside
  `page.viewportSize()` so the failure is loud (`e2e/tool-page.ts`).
- **`--` reaches the command inside, not past it.** Under pnpm 12
  `pnpm start -- -p 3111` gives `next` a `-p` it reads as a project directory
  and exits; write `pnpm start -p 3111`, or `pnpm exec next start -p 3111` when
  the command is generated rather than typed. The gate's task has the same trap
  and echoes it: `pnpm --filter @toolbox/web e2e -- -g "<name>"` runs
  `playwright test "--" "-g" …`, the separator arriving as an argument like the
  rest. Run one case through the package's own executor instead —
  `PW_PORT=<port> pnpm --filter @toolbox/web exec playwright test -g "<name>"`.

## Agent skills

### Issue tracker

Issues and specs live as GitHub issues, driven by the `gh` CLI (it infers the
repo from `git remote`). See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles map 1:1 to `needs-triage`, `needs-info`,
`ready-for-agent`, `ready-for-human`, `wontfix`. See
`docs/agents/triage-labels.md`.

### Implementer dispatch

A background implementer's protocol — worktree base, checks, landing, the single
report — is `docs/agents/implementer-brief.md`.

### Review dispatch

A review axis's protocol — read-only, one diff dump, the standards sources, the
single report — is `docs/agents/review-brief.md`.

### Domain docs

Single-context: `CONTEXT.md` at the repo root plus `docs/adr/`. See
`docs/agents/domain.md`.

`docs/agents/design-notes.md` records each design tree a session settled — the
branches closed, still open and rejected, with the reason — and is read before
proposing a design in an area where a tree was already settled.
