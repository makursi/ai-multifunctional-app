# `touch-target-claims.mjs`

The hit-area instrument's claims, and how each one can be shown to fail. This
module is data and predicates; the readings stay in `touch-targets.mjs`, and the
rules — what each reading means and every exit-1 condition — are in the design
module's `touch-targets` section.

## Why the module exists

One record per Claim, beside the readings but not among them: its name, the
reading builder it evaluates, the predicate that judges the reading, and the
route that turns it red — an injected rule where one proves it, a source change
where none can. The falsification entries, the page they default to, the roster
and the coverage rule live here with the table, so "how can this Claim go red"
is a property of the data rather than a second list a reader has to cross-check.
The runner imports the table back, so no second list of Claims exists anywhere.

**The import back is a deliberate cycle.** This module imports the instrument's
reading builders, helpers and constants, and the instrument imports this
module's tables: `touch-targets.mjs` → this file → the instrument. It is safe
and deterministic because of what each top level does:

- The instrument is the entry, so it is evaluated **after** this module. While
  this module's body runs, every instrument binding it imports is still in its
  temporal dead zone.
- This module's top level therefore only **closes over** those bindings — each
  reading is called from a `read`, `prepare` or `judge` function, after both
  modules have finished evaluating — and never reads one during evaluation.
- The one description that interpolates a probe constant (`hit-areas`, the 43px
  floor) is a **getter**, read when the run prints, not when the table is built.
- Nothing here touches the page, the clock or the filesystem at evaluation time.

The one constraint the order puts on a future test: `touch-targets.mjs` runs
`await sweep()` at top level, so importing this module first starts the
instrument's CLI. A test must either import after the runner is gated, or the
runner must be made import-safe.

## A Claim record

```js
{
  name,          // the stable name the report, the roster and FALSIFY use
  about,         // one sentence: what the Claim says, printed as its heading
  per: "section" | "page",
  only,          // optional: which pages/sections the Claim applies to
  prepare,       // optional: reach the state the reading needs; resets the cache
  read,          // the reading expression, evaluated at most once per context
  judge,         // synchronous; returns { ok, line } or an array of them
  falsification, // { injection: true } | { source: "…" } | absent (a gap)
}
```

`read` takes its reading off the page, `judge` is the predicate and the lines it
prints, and `per` says whether it is taken once per editor section or once per
page. `runClaim` is the only thing that evaluates one, which is what lets the
falsification mode re-run a guard on a page it has just broken instead of
writing a second copy of it.

Readings are shared through `ctx.read`: several Claims read the same
measurement, and taking it once keeps a full pass at the ~40 seconds it has
always been. A Claim whose `prepare` changes the page calls `ctx.reset()`,
because the old reading is no longer what the page says.

## The claims, in report order

| #   | Claim                         | What it says                                                                                                              | Per     | Route     |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------- | --------- |
| 1   | `named-controls`              | every control the page says it must carry is on the page                                                                  | section | source    |
| 2   | `class-carriers`              | every control matching a declared selector carries the hit-area class                                                     | section | source    |
| 3   | `no-outgoing-layer`           | every declared region renders nothing from the layer being left                                                           | section | source    |
| 4   | `section-isolation`           | nothing another section owns is on the page while a section is open                                                       | section | source    |
| 5   | `section-presence`            | the section showing is this one, and nothing else is                                                                      | section | source    |
| 6   | `horizontal-overflow`         | the page does not scroll sideways, with 块操作 and its submenus open                                                      | section | source    |
| 7   | `reading-measure`             | the canvas's text is in a measure no wider than 720px, inside the 960px column                                            | page    | injection |
| 8   | `image-measure`               | the stored picture is drawn inside the 720px measure                                                                      | page    | injection |
| 9   | `hit-areas`                   | every `.touch-target` answers at 43+ on both axes                                                                         | section | injection |
| 10  | `drop-zone-pointer`           | the drop zone is a dashed box for a pointer and only a file button for a finger                                           | page    | injection |
| 11  | `column-order`                | the cover generator's two columns are on the rule's side of the breakpoint                                                | page    | injection |
| 12  | `preview-default-ratio`       | at 16:9 the preview is capped narrow and exactly its column wide                                                          | page    | injection |
| 13  | `preview-cap`                 | on 1:1 the preview is capped narrow and still fills its column wide                                                       | page    | injection |
| 14  | `tab-row-pinned`              | the tab row keeps its place while the page scrolls and does not sit over the preview                                      | page    | injection |
| 15  | `pinned-action-row`           | the Image to PDF result row keeps its place and does not cover the last row                                               | page    | injection |
| 16  | `selection-toolbar-clearance` | the selection toolbar is outside the words, below the pinned row, inside the viewport                                     | page    | injection |
| 17  | `convert-menu-box`            | the selection row's 转换为 menu is drawn, in-viewport, within its twelve rows, shorter when the window is                 | page    | injection |
| 18  | `image-panel-clearance`       | the image panel is outside the picture, below the pinned row, inside the viewport                                         | page    | injection |
| 19  | `block-handle-clearance`      | the rail sits beside its block, below the pinned row, inside the viewport                                                 | page    | injection |
| 20  | `block-submenus`              | 块操作's two submenus share one column, every row at the floor                                                            | page    | injection |
| 21  | `pinned-toolbar-row`          | the row above the canvas pins, keeps the measure, clears the caret, fits its wider states, and is centred over the canvas | page    | injection |
| 22  | `slash-menu-box`              | the slash menu sits below the pinned row, in-viewport, within its cap                                                     | page    | injection |

## Each Claim's own prose

The `about` sentence is the Claim's own words and is printed as its heading; the
route is the declaration `routeOf` reads. **The threshold and the exit-1
condition are the design module's** — this section names the reading, the route
and the printed line, and points at the module's bullet for the predicate's
numbers. The record in `CLAIMS` is the source of every field; the `judge` owns
the line a run prints.

| Claim                         | Own words (`about`)                                                                                                                                                                                                                                        | Reading                                                                     | Route     |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------- |
| `named-controls`              | every control the page says it must carry is on the page                                                                                                                                                                                                   | `MEASURE`, per section; a declared name is a substring of a control's label | source    |
| `class-carriers`              | every control matching a declared selector carries the hit-area class                                                                                                                                                                                      | `readCarriers`, per section                                                 | source    |
| `no-outgoing-layer`           | every region a page declares renders nothing from the component layer it is leaving                                                                                                                                                                        | `readOutgoing`, per section                                                 | source    |
| `section-isolation`           | nothing another section owns is on the page while a section is open                                                                                                                                                                                        | `MEASURE`, per section                                                      | source    |
| `section-presence`            | the section that is showing is this one, and nothing else is                                                                                                                                                                                               | `readPresence`, per section                                                 | source    |
| `horizontal-overflow`         | the page does not scroll sideways, with 块操作 and its submenus open where the page has them                                                                                                                                                               | `MEASURE` plus `measureBlockMenus`                                          | source    |
| `reading-measure`             | the canvas's text is set in a measure no wider than the declared 720px, inside the site's 960px column                                                                                                                                                     | `READING_MEASURE`, per page                                                 | injection |
| `image-measure`               | the picture the document stores is drawn inside the 720px reading measure                                                                                                                                                                                  | `IMAGE_MEASURE`, per page; `selectImageOnce` first                          | injection |
| `hit-areas`                   | every `.touch-target` control answers at 43+ on both axes                                                                                                                                                                                                  | `MEASURE` plus the file, table, slash and upload hooks                      | injection |
| `drop-zone-pointer`           | the background drop zone is a dashed box for a pointer and only a file button for a finger                                                                                                                                                                 | `DROPZONE`, per page                                                        | injection |
| `column-order`                | the cover generator's two columns are on the side of the breakpoint its rule names                                                                                                                                                                         | `LAYOUT`, per page                                                          | injection |
| `preview-default-ratio`       | at the default ratio the preview is capped on a narrow screen and exactly its column on a wide one                                                                                                                                                         | `LAYOUT`, per page; opens 导出 and picks 16:9                               | injection |
| `preview-cap`                 | on 1:1 the preview is capped on a narrow screen and still fills its column on a wide one                                                                                                                                                                   | `LAYOUT`, per page; opens 导出 and picks 1:1                                | injection |
| `tab-row-pinned`              | the tab row keeps its place while the page scrolls, and does not sit over the preview                                                                                                                                                                      | `STICKY`, per page; opens 内容                                              | injection |
| `pinned-action-row`           | the Image to PDF result row keeps its place while the page list scrolls, and does not sit over the last row                                                                                                                                                | `RESULT_ROW`, per page; narrow pass only                                    | injection |
| `selection-toolbar-clearance` | the toolbar that follows a selection sits outside the selected words, below the pinned row, and inside the viewport                                                                                                                                        | `SELECTION_CLEARANCE`; `selectTextOnce` first                               | injection |
| `convert-menu-box`            | the 转换为 menu in the selection row is drawn with height, inside the viewport, never taller than its twelve rows, and shorter than them when the window has less room                                                                                     | `measureConvertMenu`                                                        | injection |
| `image-panel-clearance`       | the panel an image gets sits outside the picture it edits, below the pinned row, and inside the viewport                                                                                                                                                   | `IMAGE_PANEL`; `selectImageOnce` first                                      | injection |
| `block-handle-clearance`      | 在上方插入 and 块手柄 sit beside the block they name, clear of that block's text, below the pinned row, and inside the viewport                                                                                                                            | `BLOCK_HANDLE`; caret in the first block first                              | injection |
| `block-submenus`              | 块操作's two submenus open into the card's own second column, and every row of both answers at the control floor                                                                                                                                           | `measureBlockMenus`                                                         | injection |
| `pinned-toolbar-row`          | the row above the canvas keeps the viewport's top while the page scrolls, does not narrow the words' measure, keeps the caret's line below it, holds its two wider states inside its own box, and is centred over the canvas without outgrowing the column | `PINNED_ROW`, `CARET_LINE`, `ROW_FIT`, `ROW_BOX`                            | injection |
| `slash-menu-box`              | the slash menu's box sits below the pinned row and inside the viewport, within the cap the surface that places it passes                                                                                                                                   | `measureSlashMenu`; the hook runs last                                      | injection |

The per-Claim prose the comments carried is now this table plus the module's
bullet for that Claim: the table keeps the Claim's own sentence and the reading
that produces it, the module keeps the rule and its numbers, and the record
keeps the exact `falsification` declaration the roster prints. A source route's
full sentence and an injection entry's `note` are in `touch-target-claims.mjs`;
`references/touch-targets.md` carries the reasons beside the reading builders
and hooks.

## The falsification table

`FALSIFY` is one entry per geometry property the Claims guard: what to break (a
selector, a property, a value), which Claim must notice, and the case it binds
at.

- **`case` belongs to the entry**, not the mode, because the property decides
  where it binds: the preview cap only exists below the breakpoint and only a
  short screen makes it bind; the tab row reads 43 at 375×667 and 41 at 360. An
  entry measured where its property does not bind proves nothing.
- **`page` must be named when the property belongs to a page other than
  `FALSIFY_PAGE`** (the cover generator). A Claim is only proved on the page the
  sweep measures it on, and a selector that matches nothing there would leave
  the Claim green — "the injection proved nothing", not a pass (#161).
- **`touch: true`** says the property only binds for the phone pass. The desktop
  pass is the default and is the strict case for the 44px floor; a Claim about
  what `hover: none` does cannot be proved from it.
- **`note`** is the entry's own prose: why it binds where it does, and what it
  reddens. It is the record of an injection that was run, or — for `order: 2` on
  the canvas column and `max-width: 50%` on the pane — written from the
  mechanism and recorded as such.

The injection itself is **unlayered**, inserted as a `<style>` element and
removed again rather than overridden, so each entry starts from the page as
shipped. It must be **synchronous** in effect: `transform: scale(0.5)` on a
control with `transition-all` reads the old geometry and turns the _restored_
phase red; a guard that changes the page asynchronously is not a guard for a
synchronous reading. It must reach the **hit area**, not just the box: a 46px
overlay leaves `min-height: 30px` proving nothing; `display` cannot be animated,
so the control is simply not drawn when the Claim is asked. `!important` is what
lets an injection beat React's inline `top` on the selection bar, image panel,
block rail and pinned row; the source route remains the only way to prove the
"does not cover the words / picture / block" halves.

Every entry either has been watched go red by hand or is one of the two
mechanism-written entries; the runs are recorded in
`apps/web/docs/design/log.md`, and `FALSIFY_PAGE` is the default page.

## The coverage rule

`routeOf(claim)` is the one reader of a Claim's declaration: `none` when it says
nothing, `injection` when an injected style proves it, `source` when only a
source change can. `falsificationRoster()` prints each Claim's route at the
start of a falsification run, because "which of these guards has ever been red,
and how" should be something the run says rather than something a reader
assembles.

`coverageProblems()` is deliberately two-sided:

- a Claim that says an injection proves it **must** have an entry in `FALSIFY` —
  an unproven declaration is the same gap wearing a better word;
- a Claim that says an injection cannot prove it **must not** have one — an
  entry is what proves an injection, and a Claim cannot be proved by the thing
  it says cannot prove it;
- an entry **must** name a Claim in the registry: an entry pointing at nothing
  proves nothing.

These are checked before the browser is asked for, because a Claim that cannot
say how it goes red is a source-level mistake, and finding it should not cost a
connection, a navigation or thirty seconds.
