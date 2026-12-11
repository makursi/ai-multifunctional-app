# `touch-targets.mjs`

The hit-area instrument: the hit area of every `.touch-target` control, measured
in a real browser, plus the geometry Claims that share its walk. The design
module's `touch-targets` section owns the rules; this file carries the reasons
beside the constants, readings, hooks and waits, and the arithmetic that used to
sit inside the page-side expressions.

The file reads in six groups, in order: the cases and thresholds, the page hooks
(`PAGES`), the readings and expressions, the claims registry, the falsification
table, and the runner. There are no banners left to grep; the symbols below are
the way in. The Claims themselves are data in `touch-target-claims.mjs`; their
prose and routes are in `touch-target-claims.md`.

## Cases and thresholds

- **`CASES`** — five width × height cases: 360×900, 375×667, 390×900, 768×900,
  1024×900. 900 used to be the only height because only width was measured; the
  short screen's defect (the cover preview eating half the viewport) is
  invisible at 900. 375×667 is the owner's own iPhone SE, a width and a height
  that were never in the table before.
- **`NARROW_BELOW`** — 768, the site's own `sm` (Mantine's `sm` is 48em,
  Tailwind's `md` is 48rem — the same 768). Below it a Tool page keeps its
  one-column layout; at or above it the cover generator's editor and canvas sit
  side by side. The layout Claim expects this number rather than reading the
  page's `flex-direction`, which would let the check ratify any band, including
  the wrong one.
- **`POINTERS`** — the two pointers the site keeps apart ("narrow and touch are
  two things", `apps/web/docs/design/layout.md`). Every width runs the desktop
  pass first because it is the strict case for the 44px rule: the touch branch
  may grow a control (`@media (hover: none)` takes the Image Converter's
  drop-zone button to 50px), so a control can pass as a phone and fail as a
  narrow desktop window. The narrow widths are then measured again as the phone,
  the device the rule is written for, which no other check looks at.
  - **`touch` is the whole of the phone emulation, measured rather than assumed
    (#130).** The list used to carry `hover: none` and `pointer: coarse` for
    `setEmulatedMedia`; those are not in the protocol's emulatable list, so with
    both sent the page still reported
    `matchMedia('(hover: none)').matches === false`, and no Claim had ever read
    a phone. `Emulation.setTouchEmulationEnabled` — what DevTools' device mode
    flips — does move them, and it is turned back off for the desktop pass
    rather than left on for the next case.
- **`SCHEMES`** — both, because the toggle swaps a moon for a sun and the two
  icons could differ in size, which would move the control it sits in.
- **`SPAN_RESOLUTION`** — 43. Not an error: whole pixels hold 43 interior sample
  points for a 44px span (the design module's reading semantics), and the
  incoming layer's overlay is 46px so the walk still reads 43
  (`.touch-target::after`). One name for the number, read by `hit-areas`' floor,
  the block submenus' rows and the sweep's closing line, so a new Claim cannot
  restate 43 wrongly.
- **`SEARCH_LIMIT`** — 120 steps each way, so one axis stops reading at 241
  however wide the control is. Interpolated into `WALK`, which is a template
  literal, so the page-side expression carries the number rather than a host
  binding.
- **`WHOLE_PIXEL`** — `"Math.round"`, written as source because `WALK` and
  `MEASURE` are template literals and both interpolate it, so the whole-pixel
  rule is stated once (#91).
- **`PREVIEW_MAX_SHARE`** — 0.45: the cover preview may take 45% of the viewport
  on a narrow screen.
- **`SLASH_MENU_CAP`** (352) and **`SLASH_MENU_VIEWPORT_GUARD`** (112) — 22rem
  and 7rem at the site's 16px root: the menu's cap is
  `min(352, viewport − 112)`, so it is never taller than a 400px window. Written
  here rather than read off the page: the page's `max-height` is what the Claim
  measures, and a threshold taken from the value under test could never fail.
- **`CONVERT_MENU_ROWS`** (12), **`CONVERT_MENU_ROW_HEIGHT`** (44), and
  **`CONVERT_MENU_NATURAL`** (528) — the 转换为 menu's own ceiling. 12 is the
  command table's conversion rows (正文, 标题 1–6, the three
  lists, 引用, 代码块); 44 is the shared value list's row height (not the
  probe's 43 floor). The natural height is what the rows ask for when nothing
  caps them: a window with less room below the menu's top must get a shorter
  menu; one with at least that much room may leave the list at natural height.
  That is the half a finite-but-too-large cap cannot satisfy, and why the Claim
  does not read the cap back.

## Page hooks

`PAGES` is the six pages and what each must carry. A page whose controls exist
only after a file is dropped names its input in `fileInput`; a Claim that needs
the page list to scroll also names `fileCount` (#200). `layout` asks for the
cover generator's two-column check; `pinned` marks the Image to PDF result row;
`selection`, `image`, `table`, `slash`, `upload`, `files` and `convertMenu`
declare the states a Claim has to be read in. `sections` says the page is an
editor that shows one panel at a time, so each section names its own controls
and is visited (#91). A section declares `carriers` (selectors whose matches
must carry the hit-area class) and `presence` (`.show` — the panel that must be
showing — and `.hidden` — the ones that must not). The page-level names still
have to be there for every section: the shell and the tab row itself.

`carriers` is for a control no name identifies. The class is the only thing that
makes a control visible to the instrument, so losing it is a failure rather than
an absence; each declared selector must match at least one element, because a
selector that matches nothing guards nothing.

`outgoing` names the regions `no-outgoing-layer` scans; a page that declares
nothing is held to `body`, the strictest reading rather than a silence. It is
the one declaration that grows as a round proceeds: it starts as the frame's
anchors on a page whose body has not moved, gains a region in the ticket that
moves that region, and reaches `body` in the ticket that makes the whole page
true.

### home and not-found

- **home** — `切换到`; whole document since #167 (the frame moved in #163, the
  cards with it, and this ticket moved the hero).
- **not-found** — `切换到`, `回到首页`; whole document, because the whole
  document is the frame on this page. Path `/no-such-page`; Next renders this
  route for any miss.

### tool (Image Converter)

The five format labels are nameable controls — each is a `<label for>` stretched
across its row, so it owns the click and says what it is — and 选择文件 is named
for the first time in #164. It was never in this list because the outgoing
layer's `FileButton` drew it without the hit-area class, so the instrument could
not see the control a file is handed to (#81's shape, found again). #166
named 转换 and the ZIP with it and declared the download links as carriers: a
28×20 line of text is under the floor, and its class is the only thing that
makes it visible. `convert` drives the page to the state its last region lives
in, so the page's own reading is possible.

### image-to-pdf

Every name is fixed by the page rather than by a row: the picker stays 选择图片,
the row handle is 拖动排序 on every row, the remove control is 移除 on every
row, because twenty names for twenty rows cannot be declared. The three paper
controls are the radios' own visible text.

`取消` is deliberately absent: it exists only while a run is in flight, and
`convert` drives the page to the finished state where 取消 has unmounted. A
declared name that cannot be found in the driven state is a failure, and
in-flight controls are not what the instrument measures.

`fileCount: 8` hands the same fixture eight times in one change — eight rows at
1.5 M pixels each, under the Tool's limits. One fixture leaves the page too
short at 390×900; the pinned row's Claim reads position, not names. Eight is
measured from the page, and the list must scroll at 360×900 too.

The download link's derived name is the date (`图片-YYYY-MM-DD.pdf`), which the
instrument cannot write in advance, so it is a carrier; every match must carry
the class.

### cover

- **`fileInput`** is `.cover-background-input`, the site's own hook class. It
  used to be `.mantine-Dropzone-root input[type=file]` — a selector against the
  outgoing library's markup, which #130 moved the drop zone out of; a selector
  that matches nothing guards nothing while the file it drops never arrives.
- **内容** — carriers `.cover-field`, `.cover-icon-option` (the icon result rows
  are the page's only controls no name identifies, ~50 of them; since #129 the
  text fields, weight and two icon switches carry `.cover-field` for the same
  reason — a field's name is its `<label for>`, which the label helper does not
  read). Controls: 获取系统字体, 清除. Presence: content present; style and
  export absent.
- **样式** — carriers `.cover-field`; controls 全部/文字/图标/无 (the four
  shadow-scope buttons carry their own text). Seven sliders, four colour fields
  and two switches cannot be named (a field's name is its `<label for>`; a
  slider's name is on the element the platform names it on), so they are
  carriers by one hook class. Presence still holds the section in both
  directions: a panel leaking _in_ is the side a name can never see (#107). The
  absence is real because the tabs unmount the unpicked panel since #117.
- **导出** — carriers `#cover-filename`, `#cover-transparent`; controls the four
  ratio buttons, the four scale buttons and 下载 16:9. Every control carries the
  hit-area class; the registry's own sizes are 24–40px, all under the floor. The
  two that cannot be named are carriers for the same `<label for>` reason.

### rich-text-editor

The canvas is **not** a `.touch-target`: it is the editing surface, its hit area
is the whole 720px measure, and an overlay across it would sit on the platform's
own caret placement. The 44px floor is about the small controls around a
document, not the document; #172 is the same lesson from the other side.

The resting row is four controls since #251 — 撤销, 重做, 插入图片 in the
middle, then the save status and 文件 at the right — plus 表格 only while the
caret is inside a table (#250). The six marks, three
lists, 块类型 trigger, 链接, 引用, 代码块 and 分隔线 left the row for the slash
menu, the selection toolbar and the block handle; they are measured through the
surface each moved to. The document's two placeholder sentences are painted
`::before`, so they are not controls and no name reaches them.

Transient surfaces are **not** in `controls` (a name there means "present when
the page loads"; a name absent in the driven state is a failure): the file
popover's 导入 row and alert dialog, the slash menu, the selection toolbar, the
refusal sentence, the retry. The gate presses those; the instruments reach the
ones with a hook.

The hooks:

- **`row`** — `[data-slot="rich-text-toolbar"]`, the card above the canvas. Its
  bottom edge is the usable top of the viewport for the three clearance Claims
  and the pinning Claim. The wrapper has no anchor on purpose; the fingerprint's
  anchor is the card.
- **`block`** — the rail's two controls, the root menu and the rows that open
  the submenus, selected by their own `aria-label` (since #249 two items open a
  submenu, so `aria-haspopup` no longer names which). The submenus are their
  named `role="menu"` lists; a submenu's column is the list's parent.
- **`files`** — the file menu's trigger and four rows in menu order; since #261
  the rows are the registry menu's `role="menuitem"`, reached through the
  trigger's `aria-controls`. `menu` is this menu's own element, not "any menu":
  three other `role="menu"` surfaces live on the page, and a close detector that
  accepted any of them would report the file menu closed while it was still up.
- **`image`** — the input behind 插入图片, the panel and the picture, plus the
  row.
- **`upload`** — the block a chosen file is uploaded through (#270 user story
  31). It exists between choosing a file and the upload answering; the refused
  state is deterministic (a text file fails admission after the 16-byte sniff),
  so the block stays with the sentence and 换一个文件. The canvas holds no other
  `.touch-target`, so the selector names the block's only button. `undo` is the
  page's own 撤销.
- **`reading`** — the content column `[data-slot="tool-page"]`, the canvas card
  and the editable inside it, named by the editor's accessible name
  (`[aria-label="文档内容"]`) rather than ProseMirror's class: the class belongs
  to the library, and the instrument reads the site's declarations.
- **`selection`** — the title block, the toolbar and the row. `selectTextOnce`
  fills the title through a real input event and selects it, the only state the
  toolbar exists in.
- **`convertMenu`** — the selection row's leading 转换为 trigger, the list it
  opens (named by the same word as the block submenu, so the selector is scoped
  to the row's trigger), and the editable where the selection is made.
- **`slash`** — the `role="menu"` list named 插入内容, the component's own name,
  so a renamed region is a menu the hook cannot find rather than rows that
  quietly go unmeasured.
- **`table`** — the 表格 control and its menu. Neither exists at load: the
  control renders only while the caret is in a table. The hook reaches it
  through the slash menu's 表格 row, which inserts the documented 3×3, and the
  menu's rows are the same list `core/table.ts` gives the page.

## Readings

The expressions below are JavaScript **inside** template literals. None may
contain a backtick — not even one inside a comment-shaped string, because that
is where the outer template ends; a `45dvh` written this way once broke the
whole file with `Invalid or unexpected token` hundreds of lines below (#108). A
comment-only line inside a template literal is still string content to the file
and comment trivia to the page-side program;
`docs/adr/0022-the-instruments-knowledge-lives-in-a-skill.md` owns the scripts'
rule, and this reference is where their arithmetic lives.

### `FIXTURE` and `REFUSED_FILE`

`FIXTURE` is the repository's real JPEG —
`apps/web/public/tools/image-converter/cover.jpg`, the Tool's own cover — so no
fixture is committed and no encoder lives in the script. It is only ever queued,
never converted.

`REFUSED_FILE` is the file the refused-block reading drops: a text file named
like an image, written in the OS temp directory. Admission refuses on the first
16 bytes, so the refusal is deterministic — no timing, no network, no store
write, the same answer at every width. Its bytes, not its name, are what the
sniffer reads.

### `LABEL`

How a control is named, in one place because two expressions need the exact same
rule: `aria-label` first (an icon-only control has no text), the visible text
otherwise. A name is matched as a **substring**, which lets one expected name
cover the colour switch's two labels (切换到深色 / 浅色).

### `WALK` — the hit-area arithmetic

The page-side walk shared by `MEASURE` and `FILE_MENU` as source, because two
expressions want the same reading; a second copy of this arithmetic is the drift
the file exists to prevent.

- `hits(el, x, y)` asks `document.elementFromPoint(x, y)` and accepts the
  control itself or anything inside it. **Both sides must answer** for the walk
  to continue: a target that grew and covers a neighbour reads as failing, which
  is the same defect seen from the other side.
- `span(el, cx, cy, axis)` walks out from the centre one pixel at a time, at
  most `SEARCH_LIMIT` (120) each way, and stops when either side stops
  answering. The result is a span in whole pixels, not an error, so a 44px box
  reads 43: 44 whole pixels hold 43 interior sample points.
- **The centre is taken as it is, not rounded first.** The sampling points are
  rounded to whole pixels; a box whose top is fractional is landed on whole
  pixels before it is measured (`MEASURE`, below). Rounding the centre first
  biases every step by up to half a pixel, and a walk that requires both sides
  turns that into a 2–3px smaller area — the cover generator's tab row sits at a
  fractional top and read 41 at 360 while reading 43 elsewhere (#91).
- **A disabled control is not walked.** The incoming layer gives it
  `pointer-events: none`, so every step would answer 1×1 off a 44px box and
  report a control nobody can reach as too small. It is reported by name
  instead, and the Claim says so out loud. The class is still required of it by
  the carriers, so it stays inside the instrument's sight (#130; first seen on
  the font picker).

### `MEASURE`

The page's own sweep: every `.touch-target`, landed on whole pixels and read
with `WALK`, plus the label, its own box, the page's overflow and the overlay.
The walk is built from `LABEL` and `WALK`; the landing is where a row's
fractional top would otherwise make the same 44px control measure differently
from one visit to the next (the cover tab row read 43 one pass and 41 the next
with only the scroll position different, #91). The page is landed by
scrolling/positioning the control so its box starts on an integer; the walk then
answers in whole pixels.

### `FILE_MENU`

The file menu's four rows, read while the menu is open. They exist only then, so
nothing that runs at load can see them; the hook reaches the state and this is
the reading taken in it. The menu is found through the page's own wiring: the
trigger reports `aria-expanded` and names its content with `aria-controls`. A
row is selected by name, not by role, because the name is what the page declares
and what the gate presses. The whole-pixel landing cannot happen on a row: the
menu is fixed to the viewport, so scrolling under it moves everything except the
rows. It happens on the trigger before the menu opens.

The expression is also the closure detector for the hook: it reports
`open: false` if the menu element is gone, and the hook closes and reports
`missing` when it never arrived.

### `TABLE_CONTROL`

The 表格 control, read in its only state. It is conditional — the caret must be
inside a table — so it is not in `controls`; `measureTableControl` reaches the
state and this is the reading. The control is landed on whole pixels before it
is read because the popover is anchored to it and its rows are laid out from
that box; the landing is on the control, not the rows, for the file-menu reason.
Since #262 the rows are a registry menu: it opens on `pointerdown` or Enter and
ignores a bare `synthetic click`; the Enter that opens it is dispatched outside
this expression.

### `TABLE_MENU`

The contextual menu's seven rows, read while open. Each is a `role="menuitem"`
button over `.touch-target`, walked like every other control (44px reads 43).
The menu has no scrolling of its own — seven rows fit — but each row is still
scrolled into view before it is walked, because a row the popover's collision
handling moved under another element would read 1×1.

### `SLASH_MENU`

The slash menu's rows and its own box, read while open (#251, #258).

- The menu is the page's own `/` surface: `role="menu"` named 插入内容, appended
  to the body by the suggestion plugin and anchored to the caret. Its rows are
  `role="menuitem"` buttons over `.touch-target`.
- It is fifteen 44px rows and two headings — 726px — so on every swept viewport
  it is taller than the space below the caret, and its last rows would answer
  `elementFromPoint` below the fold. Each row is scrolled into view before it is
  walked and landed on whole pixels first. Unlike a popover, the menu is
  positioned in the document: scrolling the page under it really moves it, so
  the row is on screen when the walk starts.
- **The menu's own box is read before the walk**, because the walk scrolls the
  menu's scroller and the page under the reading. Since #258 the surface caps
  the menu and gives it its own scroller; the scroller's offset must be whole
  too — a 44px row on a fractional `scrollTop` reads 41 (#91). `scrollIntoView`
  leaves the fraction, so the offset it chose is rounded before the row is
  walked, and the page landing below then puts the row itself on a whole pixel.
- The whole reading is one synchronous expression, before the menu's own
  `autoUpdate` re-anchors it to the caret and the page comes back.

### `readCarriers`

What the page's declared selectors match, and whether each match carries the
hit-area class. `MEASURE` walks what _does_ carry the class; this walks what
_should_. The class is the only thing that makes a control visible, so a control
that lost it draws exactly as before and, when nothing else names it, leaves the
report silent (#106). A declaration that matches nothing fails rather than
passes — a check that cannot see its own subject is not a check.

### `readPresence`

Which of a section's declared panels are **showing**, and each one's height. It
asks "showing" rather than "in the DOM", which is what lets it survive the layer
change: the outgoing library kept every panel mounted and hid the unpicked ones,
while since #117 an unpicked panel is not in the DOM at all. Both answer
`matched: 0, showing: 0`. The question — is another section's panel visible
while this one is open — has the same answer either way. Every declaration is
counted, so a section whose selectors all went stale reports zeroes rather than
silence.

### `assertNoDanglingInterpolation`

A guard over an emitter: after interpolation, the page-side source must contain
no `${` at all. Called by the emitters that interpolate — `readCarriers`,
`readPresence` and `FILE_MENU` — at the moment they build the expression, which
is when the mistake would be made. It is **not** "at load": `MEASURE`, `LAYOUT`
and `STICKY` interpolate only `LABEL`, itself a literal, so they cannot carry a
dangling one and are not wired to this. A mistyped emitter is caught when a
Claim first reads it, not before the browser is asked for.

### `LAYOUT`

The cover generator's two columns, which side of the breakpoint they are on, and
the preview pane's box. A swap written with `order` moves what a visitor sees
without moving the DOM, resizing anything or overflowing: on 2026-09-30 the
editor column was first and 320px wide from 768 to 991 with the preview below
it, and every measurement the script already made stayed green (#80). So the
boxes are read directly — where the canvas is relative to the editor, and how
wide each is. The pane is read in the same pass because the cap (#90) is a claim
about its box, and because the pane's width is where its height comes from.

### `DROPZONE`

The background drop zone: its border, its drag hint, its file input's height and
the pointer the page reports. The pointer comes from `matchMedia`, not from the
pass's intent: a machine without a mouse answers `hover: none` on every pass,
and the shape follows the environment (#130). The box's dashed border and the
hint's `display` are drawn things, read directly rather than inferred from the
button's size.

### `readOutgoing`

The declared regions, and whether anything inside them still carries a class
from the outgoing layer. It matches by **whole class name**, so a
library-internal rename cannot make a declaration pass by spelling. A scope that
matches nothing is a failure — it guards nothing.

### `STICKY`

The cover tab row at the top, middle and end of the page, plus the preview
pane's static position and the row's own box. The long panel (内容) is the one
to read from: it is the panel a visitor scrolls, and the only one long enough
for the preview to reach its pinned offset. The preview has to be pinned once
the scroll has carried its static position above the offset it pins at; a page
too short to get there proves the clearance instead, not the pinning.

### `RESULT_ROW`

The Image to PDF result row and the last page row, at three scroll positions.
The pin is the bottom of the viewport, which only a page taller than the
viewport can exercise: at the top the row may already be stuck; at the middle it
is what a scroller sees; at the end its own place in the flow is what the
browser scrolled to. The flow position is taken from the end, where the row is
not sticking, rather than derived from a sticky formula — a Claim that
re-implemented stickiness could agree with a broken row. `last` is the last page
row, the one the result row must not sit over.

### `SELECTION_CLEARANCE`

The selection toolbar's box, the box of the words it follows, the pinned row's
box, the viewport, and the bar's own controls. The words are the DOM selection's
own rectangle: a paragraph is taller than its line of text, so comparing against
the block would prove less. Since #252 the row's bottom edge is the usable top
of the viewport, and a bar placed inside it is the defect. Since #291 it also
reads every `.touch-target` control in the bar — each one's accessible name and
right edge — because the bar scrolls sideways at 360/375/390, and the width
record (#286) is about which control a swipe pushes past the bar's own right
edge. The controls are printed rather than judged: the reading does not decide;
the Claim's predicate does.

### `CONVERT_MENU_BOX`

The 转换为 menu's own box. The menu is transient — between the press on the
selection row's leading control and the close — so the reading is taken while
`measureConvertMenu` has it open, before Escape. The subject is the list's own
`role="menu"` element; the rows inside are the shared value list's, already
measured by `block-submenus`, so this reads the box the visitor sees, not a
third walk. It reads the box and the viewport and **nothing else**: every
threshold is a number the script owns, derived from twelve conversion rows at
44px, not from the page's `max-height` — a cap read back off the page is the
value under test answering its own question, and the injection removes exactly
that cap.

### `IMAGE_PANEL`

The image panel's box, the picture it is drawn for, the pinned row and the
viewport. Both boxes are in one expression for the selection Claim's reason: the
panel is placed from the picture's rectangle, and two evaluations could catch
the page between the picture's move and the layout effect that placed the panel
against the old box. The panel is `position: fixed`, so both rectangles are
viewport coordinates.

### `UPLOAD_CONTROL`

The upload block's one control, read in the refused state. The block exists
between choosing a file and the upload answering, so it is not in `controls`;
the hook reaches the refused state and this is the reading: the button's hit
area with the walk every control gets, and the words the block shows, so the
report says which state it measured. The button is landed on whole pixels first,
the way `MEASURE` lands every control (#91).

### `BLOCK_HANDLE`

The rail's boxes, the box of the block it names, the pinned row and the
viewport.

- The block is taken from the **caret**, not the handle's top. The handle names
  `hovered ?? caret`, and this instrument never moves the pointer, so the caret
  is the page's statement. The DOM selection is inside the named block; the
  reading climbs from its node to the editor's own child, which is the top-level
  block the rail acts on. The old top-nearest reading could name the neighbour
  whenever the pair stood off a block near the top; since #266 the pair is
  centred on a block shorter than itself, and the viewport and pinned row clamp
  it, so the handle's top is not the block's own line. Midpoint/nearest-top
  stays only as the fallback for a page that reaches this Claim without a caret.
- Its own box — not a text range — is what the clearance is measured against:
  the box contains the text and, unlike a range, still exists for an image, a
  table or a rule the handle can name.
- Both of the rail's controls are read: a second control must not be the one
  that starts covering text, and the Claim is about the pair. Since #252 the
  pinned row is read too.

### `PINNED_ROW`

The pinned row at the top, middle and end of the page. One expression reads
three scroll positions because the row's place relative to the viewport is what
changes, and each is read after the browser has laid the page out at that
scroll. `window.scrollTo` plus a synchronous `getBoundingClientRect` is the same
reading a sticky formula would produce: the row is CSS-sticky, not
React-positioned, so it needs no frame to settle; a `requestAnimationFrame`
would only slow the hook.

The editable's width is read in the same three states, because the Claim is
about the row _not narrowing_ the words: a wrapper that adds an inset when it
pins would answer a smaller width at the scrolled positions. The document's
scroll height and the computed `scroll-padding-top` are read too, so the printed
line says whether the page was long enough to pin the row and which mechanism
kept the caret clear.

### `CARET_LINE`

The caret's own line after the browser has scrolled it into view. The rectangle
comes from the document's selection, not from a `caretRange` this file would
have to keep in step with ProseMirror: after typing into the editor the DOM
selection is the caret, and a collapsed range's rect is the line the browser
scrolled to. The row's box is read beside it, so the predicate compares the
caret with the row the browser actually drew rather than with a remembered
number.

### `ROW_FIT`

The row's two regions and the file trigger, against the row's own content box
(#253's review of #251).

The row above the canvas is 60px and its right end is `shrink-0`. Two rare
states make the middle wider than its column — 表格 present, and the failure
sentence with 重试 — and they used to be drawn over the save status rather than
measured: the page-level overflow Claim cannot see it because the overflow stays
inside the card. This reads the card's content box, both children's boxes, the
middle's scroll geometry and the 文件 trigger's box.

Since #255 the card hugs its content, so the trigger's box is read against the
row's right content edge rather than a fixed position: the card grows until the
column caps it, and the property the review fixed is that the middle clips
instead of pushing the end region out. The trigger is the last control, so its
right edge is the row's right content edge in every state unless the middle
pushed it out.

The comparison against the resting box keeps the three axes that do not move
with the row — width, height and top — and drops only `left`, the axis the
content-width row moves. The edge clause alone would pass a 文件 squeezed to
zero width at that edge, so #255's review restores them. The resting state does
not ask for the edge at all: the end group carries no right padding and 文件 is
its last control, so the two coincide by construction and the clause could only
go red once something were added after it — a reading that cannot fail, removed
rather than kept. What can fail at rest is the middle overflowing, read
directly.

The children's boxes are `getBoundingClientRect` boxes, the layout box rather
than the painted one: a child that overflows its _region_ is clipped by that
region, so what says "drawn outside the row" is the region's own box leaving the
card, plus the region's `overflow-x` when its content does not fit. That pair is
the predicate; a box alone would report the scroll region's own overflow as a
child drawn over its neighbour.

### `ROW_BOX`

The row's own box against the canvas's centre line and the column's content box
(#255). The row used to be the column's width, leaving ~600px of nothing
between 插入图片 and the save status at 1024. Since #255 the card hugs its
content and is centred over the canvas, capped at the column's width. The canvas
is the surface the row acts on, which is why the centre line is the canvas's and
not the column's: the two coincide while the canvas is centred, and reading the
canvas makes the predicate about the document rather than the page frame.

The column is `[data-slot="tool-page"]`, whose content box is its border box
minus its own `px-4`; reading the insets rather than assuming 16px is the same
arithmetic `reading-measure` uses, so a change to the shell's padding moves this
reading rather than silently redefining it.

### `READING_MEASURE`

The canvas's reading measure, the card that carries it, and the site column it
is set in (#238 row 4).

The product document's number is 720px, and the canvas is the card that carries
`max-w-[720px]`. What the words are set in is the card's **content** box,
narrower than that number by the card's `p-5` inset and 1px hairline (42px: 20 +
20 + 1 + 1), and by the block-handle rail's 100px left inset where the rail
lives inside the card instead of the page gutter (122px: 100 + 20 + 1 + 1). The
reading takes the three boxes the comparison needs — the column's content box,
the card's border box and content box, and the editable — and reads the insets
rather than assuming them, so the printed line says where the difference between
720 and the text comes from.

`contentWidth` is the box width minus padding and border in the same
expression's arithmetic, so the column and the card are measured the same way.
`layout` is `documentElement.clientWidth`, the width the column can be at most,
which makes the column's own 960 a read number rather than an assumed one — a
narrower viewport or a platform scrollbar is part of the reading.

### `IMAGE_MEASURE`

The picture the document stores, and the reading measure it is drawn in (#270).
The insert case used to assert this in the gate, and its comment handed the
geometry to this instrument, which declared no image; the picture's box against
the 720px measure is a drawing property, so it belongs here, where the box is
read off the rendered page. The picture is the one `selectImageOnce` puts in the
document — a stored JPEG, normalised and served by the read route — and the
measure is the same editable `reading-measure` reads. Three boxes in one
expression for the clearance Claims' reason: the picture is placed from the
editable's box, and two evaluations could catch the page between the picture's
arrival and the layout around it.

## Hooks and helpers

### `convertOnce(client)`

Presses 转换 with a pointer sequence (`mousedown` + `mouseup` + `click`) because
the new layer's buttons act on `mousedown` (#117), and waits for the state that
receives the next step: the button becomes enabled when a file is queued and a
target format exists, then the first download link must appear. Waiting for a
disappearance would succeed before React renders. One conversion is enough: WebP
is the page's selected format, and encoding is the gate's business.

### `waitForControls(client, names)`

Waits until the page carries every control it names, and lets the name check
report the one that never arrived. A control that appears a beat after a file is
read would otherwise be measured as a control the page does not have.

### `clickByText(client, selector, text)`

Presses the matching element with the pointer sequence. A programmatic `click()`
alone leaves a label row looking untouched.

### `selectTab(client, name)` and `selectRatio(client, ratioKey)`

`selectTab` opens an editor section and waits on `aria-selected`, the transition
the tab row makes — a section with no control of its own (样式) would otherwise
have nothing to wait for, and the measurement after it would report a panel
nobody opened.

`selectRatio` picks a ratio preset and waits for the download button named after
it ("下载 16:9"). That is a state transition, not a sleep, and unlike waiting
for something to disappear it cannot be true before React renders it. It throws
rather than returning quietly: a ratio that never changed would leave the cap
measuring the one ratio that does not bind it, which reads as a pass. The
presets are the incoming layer's toggle group since #117, a `radiogroup`; the
outgoing layer drew them as `<label>`s beside radio inputs, so this is one of
the declarations re-derived with the move.

### `selectTextOnce(client, selection)`

Drives the page to a non-empty selection in the block it declares. The toolbar
only exists while something is selected, and the served document is empty, so
the page has to be brought to the state first. The text goes in through
`Input.insertText` — the browser's own input event — so what the page holds is
ProseMirror's document, not a DOM edit it will notice later. The probe goes in
only while the block is empty: a reused draft would pile copies into the title,
and a title long enough to wrap is a different measurement. The block is brought
on screen before the probe goes in: earlier Claims can leave the page scrolled
to the canvas's end, and a block above the viewport receives no typing
(measured: the probe went to the body instead).

The probe goes in through a **real press on the block**, not a DOM range. A
range plus a synthetic `selectionchange` is not always adopted as the editor's
selection: after the Claims before this one the editor's state still points into
the body, and the typing lands there while the title stays empty. A press at the
block's coordinates is the gesture a visitor makes and puts both the DOM
selection and ProseMirror's state in the block. The expression also dispatches
`selectionchange` for the case where the range was already what it is and the
browser saw no change worth announcing; ProseMirror reads the selection on its
own document listener.

Throws rather than returning quietly: a page a Claim cannot reach is not a page
whose geometry passed.

### `selectImageOnce(client, image)`

Puts the page into the one state the image panel exists in: an image selected.
The panel is transient — not in the document unless the selection is an image —
so the Claim reaches the state as a visitor does. The image goes in through the
page's own 插入图片 control: the hidden file input is set with the shared
fixture, and the Tool's insert deliberately leaves the new node as a
`NodeSelection` (#216), so the panel follows without a second press.

A caret is put in the body first, because the selection Claim before this left
the title's probe selected: an insert is `insertContent`-shaped, so a block
inserted over a run of text replaces it and the page would be measured in a
state a visitor never reaches. When the draft already holds an image (the page
stores one after the first case), the picture is pressed instead of inserting a
second, so a sweep cannot accumulate pictures. A restored draft can hold the
image without the selection being on it; pressing a picture is how a visitor
selects one, and ProseMirror makes a `NodeSelection` on the press rather than
the click.

### `placeCaretInBody(client)`

A caret at the end of the page's first body paragraph, set through the browser's
own selection and announced the way a real one is — the seam `selectTextOnce`
uses. The insert that follows is a block into text, so where the caret is
decides whether the paragraph is split or a run of words is replaced.

### `measureUploadBlock(client, page)`

Reach the refused-upload state as a visitor does, read the block's control, put
the document back.

The block appears before any decision about the file, and a refused file leaves
it with the rule's sentence and 换一个文件, so the state is deterministic: a
text file, refused after the 16-byte sniff, no network or store wait. The button
is waited for by its selector rather than a sleep, so a block that never arrived
is a `missing` answer the Claim reports.

The insertion is one transaction and a refusal changes nothing in the document,
so one press of the page's own 撤销 takes the block out. The write that press
starts is waited for, because the draft is what the next case restores: a
refused block left in it would count against the ten-image ceiling the next
case's picture must fit under. A cleanup that cannot be confirmed is a `missing`
answer too.

Since #284 no key is sent before the reading: the insert can leave a node
selection, and the formatting row used to be drawn for any non-empty selection —
at 375×667 its 高亮 button sat exactly on this button and the walk read 1×1. The
row is no longer drawn for a node selection, so the Claim reads the state the
insert leaves; a right-arrow would hide a regression of that rule instead of
proving it.

The undo is a change, so the status goes 未保存 then 已保存到本机 after the
debounce; waiting for the second alone could read the first state's leftover
word and return before the write landed. Pressing a control in the pinned row
can have scrolled the page; the scroll is put back the way the file-menu and
slash hooks do, so the next Claim reads the page it expected.

### `waitForElement` / `waitForGone` / `clickOnce`

`waitForElement` and `waitForGone` wait on a selector without deciding what the
page should have said. `clickOnce` clicks one element with the browser's own
click event: `element.click()` carries `detail: 0`, the credential the block
handle's handler reads to tell a keyboard click (a toggle) from a pointer press
(which opens only when the menu was already closed). A click also has no
`pointerdown`, so it cannot dismiss the very menu it is about to open through
Radix's outside press.

### `caretInFirstBlock(client, block)`

Puts the browser's caret in the page's first top-level block (#236 review). The
rail names `hovered ?? caret`, and this instrument never moves the pointer, so
the caret is the block it names. The Claim needs the block by identity rather
than by its top: the viewport clamp can move the pair up to 48px off the block's
top, and a top-nearest walk can then measure the neighbour. The selection is set
through the browser's own range and announced the way a real one is, which is
how ProseMirror's document listener reads it.

### `BLOCK_SUBMENU(block, menu)`

One submenu of 块操作, open in the card's second column (#249). It reads the
three boxes the placement comparison needs — the root menu, the submenu's column
(the list's parent) and the list itself — and walks every row with the same
hit-area reading `hit-areas` uses, which is what lets 对齐's three rows be
measured at the floor by the reading that measures 转换为's twelve.

The card scrolls inside itself when the rows are taller than the popover's space
(#235): 12 rows next to the root's 8 are 530px on a short viewport. The boxes
are read with the card at its top so the column's geometry is the column's, not
the last row's offset; then rows are scrolled into view one at a time, because a
row below the card's fold answers `elementFromPoint` with the card and would
read 1×1.

### `measureBlockMenus(client, block)`

块操作 with each submenu open in turn: the page's width, both submenus' columns
and rows (#236 review, #249). The menus exist only after presses, so the hook
reaches the state as a visitor does: the handle, then the row that opens the
submenu —转换为 first, then 对齐. Each submenu's rows are walked while it is
open. The presses are the browser's own click events, each state waited for by
its named element rather than a sleep. Rows close by pressing their own row
again, the root by pressing the handle, so later Claims read the page they
expect; the scroll is put back.

The handle is landed on whole pixels before anything opens, because the popover
is anchored to it and every row is laid out from that box; a row from a
fractional top reads short (the same landing `MEASURE` gives every control, done
on the anchor because the rows are fixed). `missing` is what did not open — a
declaration that cannot reach its own state is a failure. `overflow` is read
with 转换为 open, the widest state the card can be in, which is what
`horizontal-overflow` judges.

The press is made with the pointer where the sweep left it. #258 used to move
the pointer out of the content column first, because the rail named a position
measured over a version of the document an earlier Claim had since cleared or
rewritten, and the card opened with no rows (measured at 360/375/390, where the
rail's inset home puts it over the text). #268 fixed the page instead: the rail
re-reads the hover at the pointer's last `clientY` when the document changes,
and the press resolves the block it names against the current document before
snapshotting it. The move is gone, and this press is now the check that the page
opens its own menu from a pointer it did not reset.

The submenu arrives with the layer's entrance animation; a box read while it is
still scaling is not the box the visitor ends up with — the same "a reading is
taken after the page stops changing" rule every navigation gets.

### `measureFileMenu(client, files)`

Open the file menu, read its four rows, close it again (#238 row 3). The rows
exist only while it is open, so the state is reached as a visitor reaches it:
press the page's own 文件 trigger, wait for the state the trigger reports
(`aria-expanded` and the content it names — a state, not a timeout), read the
rows with the walk, press the trigger again.

The page is scrolled to the top first and put back afterwards. The toolbar is at
the top and the popover is anchored to it, while the hit-area walk before this
hook left the page scrolled to its last control; putting the scroll back is part
of closing it, because a hook that left the page elsewhere would move every
later reading.

The trigger is landed on whole pixels before the press — the landing `MEASURE`
gives every control (#91), done here because on the rows it is impossible: the
popover is fixed to the viewport, so scrolling under it moves everything except
the rows. A row laid out from a fractional popover top reads 42 for a 44px row,
and the fix is a whole anchor, not a lower floor (the review of #238's row 3).

A real press since #261: the rows are a registry menu now, and a menu opens on
`pointerdown` rather than on a synthetic `click`. The menu arrives with an
entrance animation, and a width or box read while it is still scaling is not the
final box.

The close is the menu's own element leaving the DOM, and the second press is
what closes it. A press that opened nothing leaves nothing to close, so the
press is only made when a menu really is up — which also puts back a menu this
reading could not name but the page did open. The element is this menu's, not
any menu's: the page has three others, and a detector that accepted them would
call the file menu closed while it was still drawn. `missing` is what did not
arrive: a declaration that cannot reach its own state is a failure, not silence.

### `waitForFocus`, `pressPoint`, `pressEnter`, `centreOf`

`waitForFocus` waits until an element a selector names has the focus.
`pressPoint` sends one left press at a viewport point through CDP; it sends
`mouseMoved` first so the page sees the pointer arrive — a handler can read the
position on the press, and a jump straight to `mousePressed` has been the
difference between a menu opening and not. `pressEnter` sends one Enter (keydown
and keyup) as a keyboard does. `centreOf` is the centre of the first element a
selector names, or `null` when it is not drawn.

### `clearRichTextDocument(client)`

Empty the editor through the page's own 文件 → 清空 row (#251). The slash hook
needs a document whose first body paragraph sits high enough that the menu opens
downward, and the Claims before it leave their own subjects in the
draft. 清空 is the page's own action — the file menu's last row — so this is the
gesture a visitor makes, not a second way to write the document. The state is
waited for by the empty title and the closed menu rather than a sleep.

**The press is the keyboard's since #261.** The rows are the registry menu's
now: a menu opens on `pointerdown` and selects on `pointerup`, and a synthetic
`click()` dispatches only `click`, so it neither opened the menu nor ran the
row. A coordinate press would work in a healthy pass but not in the
falsification one, whose injections deliberately push the row's right end out of
the viewport — a press is then dropped without a word. Focus plus a real Enter
is the gesture a visitor makes with a keyboard and reaches the menu whatever the
injected layout did.

The trigger press is retried once: the `files` hook and this one run in the same
pass, and a menu Radix has only just begun to close can swallow the opening
press. A second press after a frame opens the menu the visitor would have seen,
so the retry is the gesture's own idempotence rather than a sleep; a third
failure still returns 清空 and reddens the Claim.

The registry restores focus to the trigger when its menu closes, and that focus
— on a control inside the sticky row — scrolls the page back to the top. The
restore lands a frame after the menu unmounts, so a caller that scrolled as soon
as the menu was gone would have that scroll undone under it: that is how the
slash menu came to be read 304px above the document top, with the caret at 426
and the page at scroll 0 while the page could still scroll. Waiting for the
focus makes the caller's scroll the last one.

### `typeLongDocument(client)`

Type a document long enough that its first line can be scrolled out of a 900px
viewport (#252). The document is `PINNED_ROW_PROBE`, the same sentence repeated
120 times, inserted through `Input.insertText`, so the document is
ProseMirror's. The pinned-row Claim needs the browser's own caret scrolling,
which only happens when the caret is off screen: a short document cannot put the
first line above the viewport, so the padding would be untested. The paragraph
is then left with the caret on its first line while the page is scrolled to its
end — the state the Claim's `read` types into.

The paragraph is reached by the keyboard, not by a press on its line. A press
below the empty title maps to the title's own position in this editor (measured:
the DOM selection lands in the `h1`, and the text typed next goes to the title).
Ctrl+Home then ArrowDown is the walk a writer already uses to start the body,
and it lands the caret on the first line whether or not the title is empty. The
editor is focused directly and the caret walked with the keyboard: a press was
the way this worked until #253's review made the Claim read more of the page,
and it is not reliable on a document that has just been cleared — measured twice
in full `--falsify` runs, the press landed on the empty body paragraph
(`elementFromPoint` answered the `p`) and the editor still did not take the
caret — the DOM's selection stayed where an earlier surface had left it — so the
keyboard walk started in the wrong block. A focus plus real keys needs no
coordinates, and the keys (`pressKey`, which sends a keyDown and a keyUp through
`Input.dispatchKeyEvent`) still go through ProseMirror's own keymap, so the
caret that types the long document is the editor's own; the retry is for the
frame a page needs between being cleared and taking a focus. `inParagraph` is
the check that the focus-and-keys walk landed in a `<p>` under the editable,
read from the DOM selection; a walk that did not is a thrown failure with the
selection's state, not a silent pass.

清空 first is the page's own action, so a sweep cannot pile a second long
paragraph into a draft the previous case filled. Throws rather than returning
quietly: a page this Claim cannot reach is not a page whose caret was measured.

The insert left the caret at the paragraph's end; Ctrl+Home then ArrowDown is
the same walk to the first line. The caret is then above the viewport once the
page is taken to its end, which is the state the browser's own scroll rescues.

### `measureSlashMenu(client, slash, row)`

The slash menu's rows, reached by typing its trigger (#251).

The rows exist only between typing `/` at a line start in a body paragraph and
closing the menu, so the hook reaches that state as a writer does and puts it
back.

- **Closing is the trigger's undo, not an Escape.** Escape closes the menu but
  leaves the slash as text (`rules.md`), and a hook that left a `/` behind would
  feed it into the next case's draft. Escape first, then 撤销 — the editor's own
  history — takes the typed character out, so the paragraph this hook found is
  the paragraph it leaves. Both are real key events, so the plugin's key handler
  and ProseMirror's history are the handlers a writer's keys reach.
- The caret is walked into the paragraph's first line with the keyboard — focus,
  Ctrl+Home, ArrowDown — because a press on a document that has just been
  cleared is the unreliable path `typeLongDocument` records: `elementFromPoint`
  answers the paragraph while the editor does not take the caret, the file menu
  having been committed from the keyboard and the DOM selection staying where an
  earlier surface left it (measured twice in full `--falsify` runs). A DOM range
  plus `selectionchange` is not a way out either: after the earlier Claims the
  editor's state still points into the body, the range is not always adopted,
  and a typed trigger lands elsewhere with no menu.
- The trigger is a real `Input.insertText` — the browser's own typing, so the
  suggestion plugin's match and ProseMirror's document see the same event a
  writer's slash produces. The menu is waited for by its own name, and the
  reading is taken once the page has settled (`SLASH_MENU` puts each row on
  screen and on whole pixels before walking it).
- The paragraph is cleared through 文件 → 清空 first. That is not a reading
  convenience: the menu is anchored to the caret and flips above it when the
  space below runs out, and earlier Claims leave their subjects in the draft —
  an image per case from `image-panel-clearance`, a title probe — so by the
  middle of a sweep the first body paragraph sits low enough on a 900px page
  that the menu opens _above_ it at negative document coordinates, where its
  first rows cannot be brought on screen at all (measured: thirteen of fifteen
  read 1×1 or 41 that way). 清空 is the state the gate's own slash cases start
  from, and this hook already edits the document.
- The paragraph is then scrolled to the top of the viewport, which is
  load-bearing for the same reason: with it at the top there is more room below
  than above, the menu opens downward and every row's document position is
  positive. A caret that never landed in the paragraph is a failure the Claim
  reports, not a reading.
- The page is scrolled by the reading itself (each row is brought into the
  menu's scroller and then the viewport), so the scroll this hook found is
  restored before it returns. `missing` is what did not arrive: a declaration
  that cannot reach its own state is a failure.

### `measureConvertMenu(client, convert)`

Reach 转换为 in the selection row and read the menu's own box (#286). The menu
exists only between a press and a close, so the state is reached as a visitor
reaches it: `selectTextOnce` puts words in the first block inside the declared
editable and selects them (the same probe the selection Claim uses, and the only
selection the row follows), the row's leading trigger is pressed by name, the
list is waited for by its own name, and the box is read after the popover's
entrance has finished — the block submenus' hook waits for the same reason.
Escape, the browser's own key, closes the menu and returns focus to the trigger;
the page's scroll is put back. `missing` is what did not arrive.

### `measureTableControl(client, table)` and `leaveTableState`

Reach the one state the 表格 control exists in, and read it with its menu
(#250). The control is conditional, so it is not in the resting list. The hook
reaches the state itself, which an Instrument is allowed to do (`CONTEXT.md`,
"Instrument"): the body paragraph takes a `/`, the slash menu is waited for by
its own name, and its 表格 row is pressed with the browser's own click event.
The table is the documented 3×3, so the state is the one a writer reaches, not a
second one built for the measurement.

When the draft already holds a table — the instrument's Chrome keeps a profile
between runs — the caret is put inside its first cell instead of inserting a
second, the way the image hook presses a picture the draft already holds. A
table this hook inserted is deleted again through the menu's own 删除表格 row,
so a sweep cannot pile tables into the draft and later Claims see the page they
expect. A table that was already there is left alone. If the row cannot be
found, the popover is closed the way it was opened, so a failed cleanup cannot
leave it over the next Claim. Enter runs the focused row; a synthetic `click`
does not reach a registry menu item (#262). Escape closes the menu if the row
could not be found.

The trigger took the focus above; Enter is what opens a registry menu from it.
The same deferred focus return the file menu's clear waits for applies: the
trigger is in the sticky row, and focusing it scrolls the page to the top after
the menu is gone.

### `measureRowFit(client, page)`

The row's fit in its two rare, wider states (#253's review of #251). The resting
row fits at 360/375/390 — the premise the middle scroll region was retired on —
and two states the spec did not enumerate make it wider: 表格 present (+44px and
its gaps), and a refused save bringing the failure sentence and 重试 (+134px at
the right end). The region scrolls again, so the reading is that the overflow
stays inside the card: both regions are drawn inside the content box, the middle
clips what it cannot fit, and 文件 keeps the box it has at rest on the axes that
do not move with the row. Since #255 the card grows with its content until the
column caps it, so the trigger's left edge travels; width, height and top are
compared back to the resting reading, and its right edge to the row's right
content edge.

Both states are reached as a visitor reaches them: the slash menu's 表格 row
(`reachTableState`, the same hook the 表格 reading uses, so there is one way
into that state), and a browser-refused write — the one `put` the page attempts
throws the quota error a full disk raises, exactly as the gate refuses one, and
the failure sentence is waited for by its own words. 重试 is the page's own
recovery and the patched `put` passes through afterwards, so the page is back in
its saved state.

### `waitForSaveStatus(client, text)`

Wait for the save status to say one of its four sentences (#253). The write is
debounced by 800ms, so the sentence arrives a beat after the edit; it is waited
for by its own words rather than a sleep, so a status that never changes reddens
the Claim instead of being read as the state it was not in.

### `reachTableState(client, table)`

Put the caret inside a table, inserting the documented one when the document has
none (#250). `existing` and `inserted` are the two states the reading is taken
in; any other answer names what was missing (the editor, a paragraph to type
into, the slash menu, its row, the table itself), so the Claim can say what
failed rather than pass on a page it never reached. The caret is placed through
the browser's own range and announced the way a real selection is — the seam
`selectTextOnce` and `caretInFirstBlock` use.

## Predicates

### `hitAreaLine(control)`

One control's line, the whole of what `hit-areas` says about it: the box it
draws, the overlay it declares, and the area a pointer really answers on. Shared
by the page's controls and the file menu's rows, because a row is reported as
the control it is — the same line, the same floor, the same reading. A disabled
control is left in the report by name rather than measured:
`pointer-events: none` means no pointer can reach it and there is no hit area to
require; the class is still required by the carriers, so this is a recorded
exception.

### `boxInside(box, content)`

Whether a box is drawn inside another, with the 1px tolerance every reading on
this page uses (boxes are fractional, and a hairline can move an integer).

### `rowRegions(state)`

A row reading's two regions, by the role `ROW_FIT` gave each child.

### `rowEndProblem(state, label)`

The end region's place: 文件 is the last control, so its box must stay inside
the row's content box and its right edge on the row's right content edge unless
the middle pushed it out (#255). Only the wider states call this; at rest the
edge is structural and is not re-read.

### `triggerDeformationProblem(read, resting, label)`

The axes of 文件 that must not change with the row's width (#255's review):
width, height and top compared back to the resting reading. `left` is
deliberately absent: the card hugs its content, so the row's right end grows and
the trigger's left edge travels. The edge clause cannot see a trigger squeezed
to zero width, so these three axes are what makes that case red.

### `judgeRowFit(fit)`

The row's two wider states against its own box (#253's review). The reading is
three states of the same four numbers: the row's content box, its two children's
boxes and文件's box. The predicate: no child is drawn outside the content box,
the end region stays at the right content edge, the resting row does not scroll
(the premise the middle region was retired on), and the row's height does not
change in either rare state (the pre-hydration placeholder's promise). A middle
region that overflows is not a failure by itself — that is the state the region
exists for — but it must clip what it cannot fit, or the overflow is painted
over the save status. `overflow-x` is read from computed style, so a rule that
turns the clipping off reddens the line. `missing` is what did not arrive.

### `judgeRowBox(box)`

The row's own box, centred over the canvas and no wider than the column (#255).
Two clauses, because a row can fail in two ways: a row that is not centred has
stopped belonging to the document under it, and a row wider than the column has
escaped the frame that holds it. The tolerance is ±1px. A full-width row is not
a failure by itself — the capped states are the row doing the right thing at
phone width — so the predicate does not assert a narrow row; it asserts the pair
the spec names, and the falsification forces the row to the viewport's width,
which is wider than the column and therefore off the canvas's centre line as
well.

## Registry plumbing and the sweep

### The registry in this file

The Claims are data in `touch-target-claims.mjs`, beside the readings rather
than among them. The module imports this file's readings, helpers and constants
back through the deliberate cycle its header explains; this file imports the
table, so a Claim is added in one place and the functions below read it.

### `context({ client, page, pointer, scheme, section, shape })`

One Claim's context: what is being measured, and the readings it has asked for.
`read` takes each expression at most once per context — several Claims share one
measurement, and paying for it again would make the pass slower than it has ever
been. `reset` is how a caller says the page has moved on (a tab opened, a ratio
picked, a style injected) and the next `read` must look again. Taken as one
object rather than six positional arguments: `client`, `pointer`, `scheme` and
`shape` travel together, and two swapped would measure the wrong thing silently.

`context` also turns a page's missing `outgoing` into `["body"]`: a page that
declares nothing is held to the whole document, the strictest reading, because
"I did not say" is not "I claim less".

### `runClaims(scope, ctx)` and `runClaim(claim, ctx)`

`runClaims` walks the registry for one context: every Claim of the scope,
prepared, read, judged, printed and counted. The `per` check lives here rather
than at the two call sites, so "which Claims run now" is answered in one place.

`runClaim` evaluates one: prepare the page, take its reading, apply its
predicate. It is the single path any Claim is ever evaluated by — the sweep
walks the registry through it, and the falsification mode calls it again on a
page it has just broken, which is what makes that a replay of the guard rather
than a copy. `judge` is synchronous and reads nothing but its reading and the
context; a predicate that measured something of its own could not be replayed.

### `reportResults(results)`

Prints a Claim's lines and counts what failed.

### `applyCase(client, shape, pointer, scheme)`

Puts the browser in one case: viewport, pointer and colour scheme, taken
**before** a page is opened, because a page already loaded does not re-evaluate
a media query the same way.

The pointer is emulated with touch emulation, not media features, for the reason
`POINTERS` records: `hover` and `pointer` are not emulatable through
`setEmulatedMedia` in this Chrome, and sending them anyway is how the file
measured a desktop for months while calling it a phone. `maxTouchPoints` is sent
only when touch is switched **on**: the protocol refuses
`{ enabled: false, maxTouchPoints: 0 }` ("Touch points must be between 1 and
16"), and leaving it off is the same request without the argument it would have
rejected.

### `openPage(client, baseUrl, page)`

Open one page: navigate through the shared connection layer (which owns the
arrival check and the wait for React, ADR-0015), and put the file in when the
page's controls only exist after something has been dropped. Shared by the sweep
and the falsification mode, so "the page as measured" is one definition rather
than two.

The file is the connection layer's `setFile` since #165; the fingerprint needed
the same call once it read the second Tool's file list. The wait after it is not
a sleep: whatever the file triggers (a row, a background image, 清除) is waited
for by name in `waitForControls`, which is faster and stricter than the 1200 ms
it used to wait.

One file unless the page says its list has to scroll: `fileCount` is the same
fixture repeated, handed over in one change, so every pass measures the same
page (#200).

### `openSection(client, page, section)`

Open one of a page's sections, and wait until every control the page and that
section name is on the page — the state every Claim is measured in.

### `sweep(baseUrl)`

Connect to the browser, then for every page and every case (width × height ×
colour scheme, plus the touch pass on narrow widths), open the page, walk its
sections, run the section Claims, the page Claims, print the closing line and
set the exit code.

A page with sections is visited one section at a time: the editor's panels are
unmounted when not picked (#91), so a flat list of names would be a list of
controls that are never on the page together, and the hit areas of the sections
nobody opened would never be measured. A page without sections is the single
pass it always was.

The closing line prints `SPAN_RESOLUTION` and the total failure count; a run
with a failure exits 1.

### `inject(client, entry)` and `falsify(baseUrl)`

`inject` puts one rule in the live page, unlayered, and hands back the undo; the
element is removed again rather than overridden, so the next entry starts from
the page as shipped.

`falsify` is the in-place proof: for each entry, measure the Claim (it has to be
green — on an already-red page an injection proves nothing), inject the rule,
measure **the same Claim** again through the same `runClaim`, require it to go
red, remove the rule, and measure once more to show the page came back. Only the
first measurement is new work; the reading, the predicate and the report line
are the ones the normal pass uses. Exit 1 if any Claim stays green under its
injection, if one was already red before it, or if the page does not come back
green.

The declarations are checked before a browser is asked for: a Claim that cannot
say how it goes red is a source-level mistake, and finding it should not cost a
connection, a navigation or thirty seconds. A fresh page per entry is opened the
way the sweep opens it — a tab, a file — so what is broken is the page the sweep
actually measures; the default section is used because that is the state before
anything is picked, and a Claim that needs another one opens it in its own
`prepare`. Every measurement re-reads the page: the whole point is that the
reading after the injection is the same expression against a page that has
changed.

### Runner

`touch-targets [baseUrl]` sweeps; `touch-targets --falsify [baseUrl]` proves the
Claims. The base URL defaults to `http://127.0.0.1:3111`, and `CDP_PORT` moves
the debugging port for the browser and the instrument alike.

### The export block

The readings, helpers and constants `touch-target-claims.mjs` imports back are
exported in one block at the end, not with an `export` at each definition: the
list is the seam between the two modules, and it is the instrument's measurement
surface the claims module reads, not incidental bindings. The cycle it makes is
deliberate; the claims module's header records why it is safe.
