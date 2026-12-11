# Adding a Tool

The contract for adding a Tool to this site: what a Tool has to pass, which
files it touches, where its code lives, and the order the work happens in. It is
written for whoever adds the next one, human or agent, and it assumes
`CONTEXT.md` (the vocabulary), `apps/web/docs/design.md` (the UI) and
`docs/adr/` (the decisions) have been read.

A Tool is one user-facing capability at `/tools/<slug>`. It is not a Package —
that word is for code under `packages/*` with a second consumer — and it is not
an App: an App is a thing that deploys, and ADR-0001 settles that a Tool needing
a Web Worker is a route inside `apps/web`, not a second site.

## 1. The gates, before any code

- **It runs entirely in the browser.** Nothing may be requested after the page
  has loaded. That is enforced by the CSP in `apps/web/next.config.ts`, not by
  good intentions (ADR-0005): a Tool that needs a server, an account or a
  third-party API does not get an exception in the header, it reopens the
  decision.
- **No third-party assets, ever.** Images live in this repository (`public/`, or
  the icon files in `src/app`), the Latin font is self-hosted at build time by
  `next/font`, CJK deliberately falls back to the system's own fonts rather than
  downloading any (`apps/web/docs/design/typography.md`), and icons are Phosphor
  names compiled into the CSS at build time (ADR-0009) — so a new icon is a
  literal class name in the source, never a download.
- **The design language is the doc set behind `apps/web/docs/design.md`**, and
  it is not advisory: warm monochrome with no accent colour, hairline cards,
  44px targets, Chinese copy with no em dashes. Read it before writing UI, and
  change it in the same commit if a rule has to change.
- **The component layer is one layer, and it is named.** The site is on a
  **vendored** layer — a Primitive, generated into `apps/web/src/components/ui/`
  (`CONTEXT.md`) — and since #168 it is the _only_ one: the outgoing library
  left the App entirely, and with it its provider, its theme object, its scheme
  script, its stylesheet and its `@layer`. The move happened one page at a time
  (`docs/adr/0016-the-component-layer-is-shadcn-ui-again.md` introduced the
  two-layer state, and the successor ADR this round ends with — #169 — is what
  supersedes it); a second design system as a _destination_ stays rejected, and
  a second one as a _state_ is not available any more either. Write a new Tool
  against this layer: a Primitive from `src/components/ui/` where one exists,
  this site's own utilities where the registry's shape is wrong (the two
  recorded exceptions are the format row's stretched `<label for>` and the file
  input behind a real `<button>`, and both say why in place). Do not hand-edit a
  Primitive — the generator owns it and rewrites it, with one recorded
  exception: an icon the registry imports from a package this site does not have
  is replaced by this site's own Phosphor literal, because a second icon system
  is what the layer is here to avoid. Layout stays Tailwind utilities, and no
  icon is hand-rolled either way.

## 2. What a Tool touches

| Path                                     | When                          | Note                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/tools/<slug>/`                      | required                      | The whole implementation. Nothing about its internal shape is a template to fill in: `core/` for the pure, tested logic, `worker/` for the browser-only half, `hooks/` for the Tool's React state, `<PascalName>.tsx` for the `"use client"` component. `image-converter/` is one Tool's answer, not the required one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `src/tools/<slug>/meta.ts`               | required                      | The Tool Registry entry. `description` states the **capability** — it is also the line on the homepage card and on a share card — and never repeats the "stays on your device" promise, which is the footer's, once a page.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `src/tools/registry.ts`                  | required                      | One import, one array entry. The registry is the single list the homepage grid and the sitemap read.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/app/tools/<slug>/page.tsx`          | required                      | `export const metadata = toolMetadata(meta)` and `<ToolPage meta={meta}>…</ToolPage>`. Every Tool has its own explicit, static route, and the registry stays data — no component field, so importing it does not pull a Tool's client code into the module graph (ADR-0001).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/tools/<slug>/README.md`             | required                      | What the Tool does, a map of its files, how a run works, and a **QA checklist** — named where the README says it lives: in the README, or in the sibling `qa-checklist.md` the README points at. The checklist is which items the browser gate in `apps/web/e2e/` already asserts on every pull request, and what a person still has to check — the input formats, the keyboard and drag paths, the limits, the thumbnails, and every claim about geometry or colour. The README carries the contract and that pointer; a Tool whose checklist has outgrown the contract moves it to the sibling, because the rule is about the reader, not a character count — no threshold decides it and no check enforces it. `image-converter/README.md` is the example of the inline shape, `rich-text-editor/README.md` of the pointer; `apps/web/docs/design/log.md` is where the evidence of a run is recorded.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/tools/<slug>/rules.md`              | optional                      | A Tool's own rules — its page structure, components, vocabulary, export surface. The site docs hold site-level rules only (ADR-0014); a Tool's private rules live here and the next Tool does not inherit them. `image-converter/rules.md` is the example, linked from its README.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `src/tools/<slug>/qa-checklist.md`       | optional                      | A Tool's manual QA checklist when it has outgrown the README's contract: the items the browser gate in `apps/web/e2e/` already asserts on every pull request, and what a person still has to check. The README carries the contract and points here; a Tool whose checklist still belongs beside its contract keeps it in the README, and no threshold decides it. `rich-text-editor/qa-checklist.md` is the example, linked from its README.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `apps/web/public/tools/<slug>/cover.jpg` | optional                      | A card cover, wired up by `meta.cover`. It is processed and placed by one command — `python scripts/assets.py cover --slug <slug> --input <path>` — and the frame, the minimum size, the move flag and the rest of the rule are in `apps/web/docs/design/assets.md`. Candidates are dropped in `apps/web/assets/inbox/`, whose README says what to supply. `apps/web/src/lib/__tests__/public-assets.test.ts` fails on a `public/` file nothing names. A Tool without a cover is set in type, and **no placeholder graphic is ever invented** to fill the slot.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `apps/web/scripts/ui-fingerprint.mjs`    | when a page is added          | One more entry in `PAGES`. Adding a page invalidates the previous snapshot by design — that is not a failure to fix, it is a new baseline to capture. The step-by-step is the `instruments` skill's `references/adding.md#a-page`; this row is the contract.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `apps/web/scripts/touch-targets.mjs`     | when a page is added          | One more line in `PAGES`, with its `controls`: the names of the `.touch-target` controls that page must carry, so a page that silently stops rendering one of them fails the Instrument instead of passing it. The step-by-step is the `instruments` skill's `references/adding.md#a-page`; this row is the contract. Add `fileInput` when a control only exists after a file is dropped, `convert` when a region only exists after the page's own action has run (the Instrument presses the page's button and waits for the first result), `layout` when the page's own columns are worth reading, and `sections` when the page shows one part of its editor at a time — each section names the controls it owns, the Instrument opens each in turn, and anything another section owns may not be on the page (the `instruments` skill's `references/touch-targets.md` explains `LAYOUT` and `STICKY`). Add `carriers` — the selectors whose matches must carry the hit-area class — when the page has controls that no name identifies: such a control that loses the class leaves the report without changing a pixel, and a declared selector that matches nothing fails rather than passes (#106). Add `presence` — the panel selectors that must be there while a section is open and the ones that must not — for a section whose own parts no name identifies, because a name check only ever sees what is _missing_, never what has leaked in (#107). Add `outgoing` — the regions the `no-outgoing-layer` claim scans on this page — as the regions a change has moved, growing to `body` in the ticket that makes the whole page true; a page that declares nothing is held to `body`, which is the strictest reading (#163). |
| `apps/web/e2e/accessibility.spec.ts`     | when a page is added          | One more route in its `ROUTES`: the gate's accessibility check runs axe on the five routes the site has, and declares them itself rather than importing the instruments' page list, so a new Tool page is not covered until its route is named here (#306).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `apps/web/docs/design/<area>.md`         | when the UI or a rule changes | In the same commit, and in the file that owns the rule: the entry (`apps/web/docs/design.md`) holds the invariants, the routing table, the rejected directions and the protocols the UI answers to. A design doc that lies is worse than none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `CONTEXT.md`                             | rarely                        | Only for a word the whole site uses. A Tool's own vocabulary belongs with the Tool, not in the site glossary.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `docs/adr/NNNN-*.md`                     | rarely                        | Only when the decision is hard to reverse, surprising without context, **and** the result of a real trade-off. Two of the three is not enough.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

## 3. Where the code goes

The rule is **ownership, not the number of consumers**: code a Tool owns lives
in `src/tools/<slug>/`, a Tool's hooks in
`src/tools/<slug>/hooks/<name>/<name>.ts`, and anything no single route owns
goes to `src/components/<name>/<name>.tsx`, `src/hooks/<name>/<name>.ts`, or
`src/lib/` for helpers that are not UI. The shell every Tool page shares is
already `src/components/tool-page/tool-page.tsx`. Directory name equals file
name, kebab-case, and no barrel files: every import names the file it wants.

`packages/*` is the one place where a consumer count decides: the threshold
there is the **second** consumer. The first duplication is a signal, not a
mandate — when Tool #2 needs what Tool #1 has (a Worker pool, a file queue, a
zip), that is when it becomes a Package, deliberately and in its own pull
request (ADR-0001).

## 4. Tests

Vitest in a Node environment with no DOM, in `__tests__/<name>.test.ts` beside
the module (ADR-0003). What is testable is what is pure, which is the reason a
Tool's logic goes to `core/` rather than into the component.

The sentences a visitor reads when something is refused belong in that pure
layer — `core/hints.ts`, `core/failures.ts`, `core/limits.ts`,
`core/admission.ts` in the image converter — because that is what lets a test
hold the wording. A browser's or a codec's own error message goes to the
console, never into the interface.

Do not add a DOM or browser test dependency of your own: the repo already has
one, and a Tool's browser behaviour belongs in it. `apps/web/e2e/` asserts what
the Tool _does_ on every pull request — that a real pointer reaches the control
it looks like it reached, that a file goes in and comes back out as a valid
file, that the page reaches nothing off this origin (ADR-0012). What a machine
cannot re-run is what stays in the Tool's manual checklist — the README's, or
the sibling `qa-checklist.md` it points at — and reaching that with a second
runner is a decision for the owner, not for one Tool.

## 5. The order of work

1. **Issue first.** When a candidate list exists, the candidates live in one
   roadmap issue until one is picked; the picked Tool gets its own GitHub issue,
   and `ready-for-agent` means it is specified enough to build.
   `docs/agents/issue-tracker.md` has the `gh` commands.
2. **Branch** `feat/<slug>` off the default branch. Never work on the default
   branch.
3. **Implement**, running `pnpm typecheck` and single test files as you go, and
   the full `pnpm test` at the end.
4. **Run what runs locally, before pushing**:
   `pnpm fmt:check && pnpm check:readme && pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
   The pre-push hook runs `pnpm gate` — the whole gate chain that needs no
   build, not a subset (`package.json`'s `simple-git-hooks` owns that line) — so
   "the hook passed" is "the chain passed".

   **Both browser tiers are CI's.** The gate (`pnpm e2e`) and the hit-area
   instrument (`pnpm --filter @toolbox/web touch-targets`) run on every push to
   `main` and every pull request, in `.github/workflows/ci.yml`, against the
   build CI just made. Locally each needs a server a person starts, and a Chrome
   the launcher starts on a debugging port; starting the server is the part that
   differs per machine, which is why the launcher takes no site. So a local
   browser run is evidence for a claim only a local run can make (the
   fingerprint's "before" is a file a person saved on the same machine; a
   measurement you are reading while you change the thing it measures), and
   never a precondition for pushing. The instrument's own numbers are the ones
   to read while working; its verdict is CI's.

5. **Prove the claim the change makes.** If it is a move, capture the UI
   fingerprint before and after and compare
   (`pnpm --filter @toolbox/web fingerprint capture|compare`). If it is new UI,
   run the Tool's checklist — the README's, or the sibling `qa-checklist.md` it
   points at — against the **production build** (`pnpm build && pnpm start`) —
   `next dev` withholds hydration until its HMR socket connects, so a dev page
   renders and then ignores every click. A new browser behaviour owes the gate a
   spec in `apps/web/e2e/`, and a spec that has never gone red is not yet a
   gate: break the thing on purpose, watch it fail, put it back.

   When the claim is **geometry**, the instrument can break it in place, with no
   second build and no browser of your own to arrange:
   `pnpm --filter @toolbox/web touch-targets --falsify` injects a style into the
   live page, re-runs that claim's own predicate and requires it to go red. The
   `instruments` skill says which properties that proves and which it cannot — a
   structural or behavioural claim can only be injected in the source. Every
   claim declares its own route in the registry — an injection entry, or a named
   source path for a property no style can break — and a claim that declares
   neither fails the run before a browser is asked for; the mode runs in CI on
   every change (#109), so a claim that has stopped being provable is loud
   rather than forgotten.

   When what has to go red is the **gate**, or a claim no injection reaches,
   "watch it fail" is a CI run — three steps, and no browser of your own:

   1. Push the branch and open a **draft** pull request:
      `gh pr create --draft --base main`. A push to a non-`main` branch triggers
      nothing by itself; CI runs on `push: [main]` and on pull requests.
   2. Read the **step conclusions**, not the log:

      ```bash
      RUN=$(gh run list --branch "$(git branch --show-current)" --limit 1 --json databaseId --jq '.[0].databaseId')
      gh run view "$RUN" --json jobs --jq '.jobs[].steps[] | "\(.name) → \(.conclusion)"'
      ```

      The step whose name says what it asserts (`Browser gate`, `Hit areas`) is
      the one to read — one job runs all the checks, so "the job failed" names
      nothing. The log is not the cheaper route: `gh run view --log-failed`
      needs a cache write outside the workspace, which a restricted shell
      refuses.

   3. Close the pull request and delete the branch:
      `gh pr close --delete-branch`. The evidence is the step that went red; the
      defect was the point of it, and `main` stays green.

6. **Update the docs in the same commit** as the change they describe: this
   file's neighbours in `apps/web/docs/`, and the Tool's own `README.md`.
7. **Open the pull request** (`gh pr create --base main`), with what changed,
   how it was verified and what is still risky. Merging is the owner's call, not
   CI's.

## 6. Anti-patterns, all of them already rejected here

- Adding fields to `ToolMeta` "for later". A field arrives when a Tool needs it.
- Scaffolding empty directories for Tools nobody has designed yet.
- A cell in the homepage grid for a Tool that does not exist. Rows stack
  full-width and become a grid when the second Tool lands
  (`apps/web/docs/design/layout.md`), so the count of cells is the count of
  Tools.
- `packages/<tool-name>` — see _A Tool is not a Package_, the root `AGENTS.md`'s
  rule.
- A placeholder graphic, an invented logo, a fake screenshot.
- A browser's or a codec's error text in the interface.
- Putting back a Tool's output settings after the Tool decided against them
  (ADR-0010).
- Writing a Tool's private rule as a site rule. A site-level rule binds the site
  itself; a Tool's page structure or export surface is not one (ADR-0014).
