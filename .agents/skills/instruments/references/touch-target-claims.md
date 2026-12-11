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

**`named-controls`.** Every name the page declares must be on the page. The name
matches as a substring, so one declared name can cover the colour switch's two
labels. A control that never renders fails as "missing", not as silence.

**`class-carriers`.** The page's declared selectors must match something, and
every match must carry `.touch-target`. The class is the only thing that makes a
control visible to the instrument, so losing it draws exactly as before and
leaves the report silent. Nothing declared means nothing to read: the home and
image-converter pages have only named controls, and that is the intended
division of labour — `named-controls` catches a class lost from a named control,
this catches one lost from a control with no name.

**`no-outgoing-layer`.** A declared region must render nothing from the
component layer being left. A dead import is dead code; a class name still
rendered is the thing the Claim exists to see. It matches by whole class name so
a library rename cannot pass by spelling. A page that declares no scope is held
to `body`, the strictest reading; an empty list is a deliberate statement, not a
gap. Per section, because the editor shows one panel at a time and a scan of
whatever the sweep left behind would miss a control in the unopened panels.

**`section-isolation`.** The other sections' controls must be gone, not merely
hidden: a section left on the page would let the row look switched while the old
panel is what a pointer reaches.

**`section-presence`.** "Showing" rather than "in the DOM", which is what lets
the Claim survive a change of component layer. The outgoing library kept every
panel mounted and hid the unpicked ones; since #117 an unpicked panel is not in
the DOM at all. Both answer `matched: 0, showing: 0`, and the question — is
another section's panel visible while this one is open — has the same answer
either way. Every declaration is counted, so a section whose selectors all went
stale reports zeroes rather than silence.

**`horizontal-overflow`.** The page's own `documentElement` must not overflow; a
page that declares the block hook is then read again
with 块操作 and 转换为 open, because the page's width is a claim about every
state a visitor can put it in, not only the one it loads in. A page that does
not overflow prints nothing: that silence is part of the report and must not
change. A menu that could not open is a failure, not silence.

**`reading-measure`.** At rest, read the column (`[data-slot="tool-page"]`), the
canvas card (`[data-slot="rich-text-canvas"]`) and the editable
(`[aria-label="文档内容"]`). The product document's 720px is the card's declared
ceiling; 960 is the column's, capped by the layout width. The editable is the
card's content box, so the difference between 720 and the text is the card's
`p-5` inset and 1px hairline (and, where the rail lives inside the card, its
100px left inset). The card must be inside the column's content box and centred
(±1px), and the column must be `min(960, layout)`. Every comparison tolerates
1px; the printed line carries all four numbers and the insets. The claim needs
no state: the card is on the page from the editor's first paint. Five injections
prove it, one per predicate that had never been seen red.

**`image-measure`.** Reach the picture's state with the `image` hook, put the
caret back in the body (the insert leaves a `NodeSelection` whose panel covers
the title at narrow widths, and the next Claim presses that title), then read
the picture, editable and card in one expression. The stored picture is uploaded
through the write route and drawn back through the read route, which is why the
instrument runs against `BLOB_FAKE=1`. Thresholds: the picture is drawn, no
wider than 720, and horizontally inside the editable's measure. The card's inset
is not part of the picture's measure.

**`hit-areas`.** The page's own control list is the reading; four extra readings
are taken with a surface the page cannot show at load, never instead of the
list: the file menu's four rows, the 表格 control and its seven rows, the slash
menu's fifteen rows, and the upload block's refused-state button. Each is
reached by its hook. A disabled control is left in the report by name rather
than walked: the incoming layer gives it `pointer-events: none`, so no pointer
reaches it and there is no hit area to require; the class is still required by
the carriers, so this is a recorded exception rather than a control outside the
instrument's sight. The floor is `SPAN_RESOLUTION` (43) on both axes.

**`drop-zone-pointer`.** The background drop zone lives in 内容, and the
page-scope Claims run after the section sweep has walked to its last tab, so the
Claim opens its own section (by its panel name) rather than inheriting the
loop's last state. It reads the pointer the **page** reports, not the one the
pass was asked for: a runner with no mouse answers `hover: none` on every pass.
With a finger the dashed box and the drag hint must be gone and the file button
at least 50px (the stylesheet's own thumb height); with a pointer the dashed box
and hint must be drawn and the button at least 44px.

**`column-order`.** Below 768 the canvas column comes before the editor and the
two widths match; at or above 768 the editor is to the left and the two tops
match. The rule number is the script's own `NARROW_BELOW`, not the page's
`flex-direction`: taking "narrow" from the page would let the check ratify any
band. A swap written with `order` moves what a visitor sees without moving the
DOM or overflowing, which is why the boxes are read directly.

**`preview-default-ratio`.** The Claim must **be** at 16:9, so it opens 导出 and
picks 16:9 itself; inheriting whatever the walk left would make its verdict
depend on running before the 1:1 Claim. A guard that follows the implementation
it guards cannot fail. Narrow: the pane is no taller than 45% of the viewport.
Wide: the pane is exactly its column.

**`preview-cap`.** Same state, but 1:1 — the ratio that can bind the cap. At
16:9 a narrow pane is 211px of a 667px screen, well inside the cap, so a guard
that only looked at the default would pass without exercising the rule. The
Claim opens 导出 itself; in the sweep that click lands on the already-selected
tab. Narrow: the pane is no taller than `PREVIEW_MAX_SHARE` (45%) of the
viewport. Wide: it still fills its column.

**`tab-row-pinned`.** Read from 内容, the long panel — the one a visitor scrolls
and the only one long enough for the preview to reach its pinned offset. At the
end of the page the row is inside the viewport; halfway, when the pane's static
position has been carried above the offset it pins at, the pane is pinned at
16px and, on narrow widths, the row clears the pane. A page too short to reach
the pin proves the clearance instead, and says "too short to reach the pin"
rather than reading as a pass on a pin it never exercised.

**`pinned-action-row`.** The page that declares `pinned`, and only the narrow
pass: the row's height is the narrow case's problem, and 390px is the viewport
the reading is named for; on a wide screen the row has room in the flow. The
reading takes three scroll positions (top, middle, end) plus the last page row.
If the page does not scroll, the Claim fails rather than passing on a pin it
never exercised. At halfway the row's flow position is below the viewport, so
the pin is what keeps it on screen; at the end the row must not sit over the
last row. The flow position is taken from the end, where the row is not
sticking, rather than derived from a sticky formula — a Claim that
re-implemented stickiness could agree with a broken row.

**`selection-toolbar-clearance`.** Reach a real text selection in the declared
block (`selectTextOnce`: `Input.insertText` then a real selection), wait for the
toolbar. Read the toolbar's box, the selected words' rect, the pinned row's box
and the viewport in one expression. Thresholds: the toolbar is above or below
the words (not across them), horizontally in the viewport with height > 0, and
its top is at or below the pinned row's bottom. The bar's controls are printed —
every edge and which ones sit past the bar's own right edge — but they add no
clause to `ok`: the reading informs, the predicate decides. The placement is
React's inline style, so the injection uses `!important`; the source route (move
the bar's `top` to the selection's top) still proves the "does not cover the
words" half that an injection cannot.

**`convert-menu-box`.** The menu exists only between a press and a close, so
`measureConvertMenu` puts a selection in the editable, presses the row's leading
trigger by name, waits for the menu by its own name, lets the popover's entrance
finish, reads the box, then Escape closes it and the scroll is restored. Every
number is the script's: twelve conversion rows at 44px, natural height 528. The
page's `max-height` is never read — it is the value under test, and a predicate
judging against it would be satisfied by any finite cap. Thresholds: drawn,
inside the viewport, no taller than 528, and shorter than 528 when the window
leaves less room below its top. The rows inside are the shared value list's and
are already measured by `block-submenus`, so this Claim reads the box, not a
third row walk. The injection removes the cap; at 375×667 the uncapped 528px
menu passes the viewport and fails both halves.

**`image-panel-clearance`.** Reach an image selection through the page's
own 插入图片 input and the insert's deliberate `NodeSelection` (#216); if the
draft already holds an image, press it instead of inserting a second. A caret is
put in the body first because the previous Claim left the title's probe selected
and an insert over a run of text would replace it. Read panel, picture, pinned
row and viewport in one expression: the panel is placed from the picture's rect,
and two evaluations could catch the page between the picture's move and the
panel's layout. Thresholds: outside the picture, inside the viewport, height >
0, top at or below the pinned row's bottom. Same `!important` injection as the
selection bar; the source route proves the "does not cover the picture" half.

**`block-handle-clearance`.** Wait for 块手柄 and 在上方插入, put the caret in
the first top-level block, scroll to the top. The rail names `hovered ?? caret`,
and this instrument never moves the pointer, so the caret is the page's own
statement of the block; the viewport clamp can move the pair up to 48px off the
block's top, and a top-nearest walk could name the neighbour. Read both
controls, the block and the pinned row. Thresholds: each control is clear of the
block on one axis (not across it), both are inside the viewport with a box, and
both tops are at or below the pinned row's bottom. Read as a pair: a second
control must not be the one that starts covering text. The `!important`
injection lands the pair in the row's band; the source route (move the gutter's
`left` to the canvas's left) proves the horizontal half.

**`block-submenus`.** Both submenus exist only after presses, so the hook
presses 块手柄, then 转换为 and 对齐 in turn, and each submenu's rows are walked
while it is open. It is a Claim rather than `hit-areas` because a submenu is not
a control: the reading is a column's geometry and a set of rows' hit
areas. 对齐's three rows are measured at the floor by the same reading that
measures 转换为's twelve. Thresholds: every row of both submenus is ≥43 on
either axis; the two columns' widths differ by ≤1px; each starts past 块操作's
right edge, and their offsets from that edge differ by ≤1px. The injection
narrows 对齐's column to 120px: its rows still pass the floor and still start in
the same place, so only the "one column" line moves.

**`pinned-toolbar-row`.** The state is a long document with the caret on its
first line and the page at its end; the instrument may reach it (typing,
scrolling) and must restore it with the page's own 清空. Three readings in one
Claim:

- **Pinning**: the row's top at the start, halfway and end of the page; the
  editable's width at all three; the caret's line after one typed character and
  the browser's own caret scroll. Positive thresholds: the page is long enough
  to scroll, the row is at 0 halfway and at the end, the editable width does not
  change, the row is still pinned when the caret is read, and the caret's top is
  at or below the row's bottom. `scroll-padding-top` (8px) is the clearance; the
  printed line says whether the page was long enough to pin.
- **Row fit**: the row's content box, both children's boxes, the middle region's
  scroll geometry and the 文件 trigger's box, in the resting state and in the
  two rare wider states — 表格 present, and a refused save with 重试.
  Thresholds: both regions inside the row's content box, the middle clips when
  its content does not fit (`overflow-x` read from computed style), the row's
  height does not change, and 文件 keeps width, height and top (not `left`: the
  card hugs its content) and stays on the row's right content edge. At rest the
  edge is structural and only the middle's overflow is read. Both states are
  reached as a visitor reaches them: `reachTableState` for 表格, and a
  browser-refused `IDBObjectStore.put` that throws the quota error, waited for
  by the failure sentence, recovered by 重试.
- **Row box**: the row, canvas and column boxes. Thresholds: the row's centre is
  within 1px of the canvas's, and the row is no wider than the column's content
  box (+1px). The reading is taken at rest, before the caret's keystroke; the
  save status's minimum width makes the three resting sentences one width.

Three injections prove the three readings: `position: static` on the wrapper,
`min-width: 400px` on the middle, and `min-width: 100vw` on the row. The first
cannot prove the second (a static wrapper changes where the row is, not what is
inside it); the second cannot prove the first.

**`slash-menu-box`.** The menu exists only between typing `/` and closing it, so
the Claim uses the `hit-areas` hook, which types the trigger in the body
paragraph, waits for the menu by its name, reads the box **before** the row
walk, then Escapes and undoes the slash. It is the **last** Claim on purpose:
its hook clears the document (through 文件 → 清空) to put the paragraph high
enough for the menu to open downward, and a reading that edits the document must
not run before the Claims whose state it would rewrite. Because it is last it
also ends each case by leaving the page where `pinned-toolbar-row` left it.
Thresholds: the menu is drawn; its top is at or below the pinned row's bottom;
its bottom is inside the viewport; its height is at most
`min(352, viewport − 112)`. The cap numbers are the script's, not the page's
`max-height` (a threshold read from the value under test can never fail). The
injection removes the cap at 375×667: the 726px menu passes the viewport and the
cap, while the fifteen rows stay 44px, so `hit-areas` stays green and only this
Claim moves.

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
