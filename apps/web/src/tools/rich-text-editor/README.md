# Rich Text Editor

A place to write on this site: one document at a time, edited in the browser.
The canonical document is ProseMirror JSON, and its title is the document's own
first line rather than a second input beside the canvas. The draft lives in this
browser's IndexedDB, and the toolbar says what happened to it. A picture you
insert is the one thing the page sends anywhere: it is uploaded to this site's
own store, and both exports write the picture's absolute URL. The decision is in
`docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`.

This slice (#209) adds the local draft, and #210 adds the two exports. Typing
schedules a write 800ms after the last change, and hiding the page writes
immediately instead of waiting; the toolbar's right end
reports 未保存, 保存中, 已保存到本机, or 保存失败 with a retry. A returning
visit opens the stored document silently, with no prompt, and 清空 in the file
menu empties the canvas and removes the stored record. Text has no size limit: a
browser refusal to write is the only failure. Images carry their own admission
rules (#216), below.

This slice (#216) adds images. 插入图片 in the row above the canvas opens a file
picker, and a file can also be dropped on the canvas or pasted from the
clipboard; all three paths go through one admission and one insert. An image is
kept as a `data:` URL in the document itself — there is no upload service and
the CSP draws nothing from another origin — so it survives a reload with the
draft; #272 gives a stored picture its own spelling, below. JPEG, PNG and WebP
up to 5 MB, GIF up to 2 MB, and at most ten images per document; a file outside
those rules is refused with the sentence for the rule it broke. The node carries
the file's name as its alt text and a percentage width, so the picture fills the
720px measure without leaving it. The slash menu lists 图片 and inserts through
the same path.

This slice (#218) adds the panel an image gets while it is selected. Pressing a
picture selects the node, and a bar appears above it (below it when there is no
room above, and never on it) with four things: 替换, which reads a file through
the same admission and leaves the picture exactly as it was if the file is
refused; 替代文本, a one-field popover that sets the alt text; 删除, which takes
the node out and is undone like any other change; and the width presets 25 / 50
/ 75 / 100 %. The alt and the width are the node's own attributes, so the draft
keeps them, a reload brings them back, and both exports carry them: the HTML
file keeps the width, and the Markdown file inlines the picture and drops only
the width (#219).

This slice (#229) makes a block something a visitor can act on. A
44×44 块手柄 appears beside the block holding the caret — and beside the block
under the pointer — and opens 块操作: 上移, 下移, 删除, a hairline, then the
rows that open a submenu —转换为, the row #235 turns into the block-type menu
(正文 and, since #234, 标题 1–6, from the same command table), and, since
#249, 对齐, whose three rows the second submenu draws beside the menu — and the
rows a node type carries. #236 adds the block's own actions. 上移 on the first
block and 下移 on the last are disabled and say which end it is. The same handle
is the drag activator: dragging it reorders the document, dims the block being
moved, and draws a 2px ink line where it will land; the move is one transaction,
so one 撤销 puts the block back, and Escape during the drag changes nothing. The
handle sits in the page's gutter where there is room for it and inside the
canvas's own 100px inset below a 952px viewport, so it never covers a glyph;
below that width the text measure narrows instead.

This slice (#230) adds the sixth inline mark and block alignment. 高亮 is one
mark with no attributes: toggled from the selection toolbar (since #251 the only
resting surface that renders the marks), written as `<mark>` in both exports and
read back by both imports. It says a run is highlighted and leaves the fill to
the site — two measured tokens per colour scheme — so the document carries no
colour and the two files cannot disagree about one. 对齐 is an attribute of
paragraphs and headings. Its entrance is the block handle since #249: 块操作's
second submenu, whose three rows say which value the block the handle names
carries, with left as the absence of the attribute. The HTML file writes it as
`style="text-align: center"` and the sanitiser reads it back; the Markdown file
keeps the words and drops the layout, which is that format's second documented
degradation after the image's width. Six marks and the link are 375px of
controls at the 44px floor, and since #286 the leading 转换为 adds about 61px;
the row keeps 8px from either edge, so a 360px or 375px viewport cannot hold it:
at those widths the selection row scrolls sideways inside its own box rather
than shrinking a control, wrapping, or growing past the viewport's edge.

This slice (#234) names the last three heading levels. 标题 4, 标题 5 and 标题 6
join the command table's block group, so the slash menu and the block's
own 转换为 offer 正文 and 标题 1–6 from that one table, and a heading the
visitor typed as `####` is named rather than reported as 正文. The schema is not
narrowed: `Heading` keeps StarterKit's six levels, because its `levels` option
renders an out-of-range level as an `<h1>` and a JSON path (a hand-edited draft,
the Markdown reader's own output) never passes through the parser the option
governs. Alignment's scope widens with the names, through the one constant both
HTML paths already read: paragraphs and every heading, so an aligned H4–H6 is
painted, exported as `style="text-align: …"` and read back on import, and the
degradation that used to record it is gone. Markdown still keeps the words and
drops the layout at every level. Levels 4–6 add no key binding of their own:
StarterKit's heading keymap derives one shortcut per level, so
`Control+Alt+4`–`6` behave exactly as they did before this slice, and the menus
are the new way to name those levels.

This slice (#235) makes 转换为 the block menu's second menu. The row is a menu
item with `aria-haspopup="menu"` and the `aria-expanded` that follows it, and
the menu it opens holds every construct a block can become: 正文, 标题 1–6, the
three lists, 引用 and 代码块 — twelve rows in the command table's order, derived
from one boolean on that table rather than from a second list. A block that no
conversion command can replace in place — an image, a table, a rule — carries
no 转换为 row. Laying the block types flat beside the six actions would make the
root menu thirteen rows tall; the conversion list is a second named menu
so 块操作 stays at most eight rows at every width. Escape closes the submenu
back into 转换为 and leaves 块操作 open; the second Escape closes 块操作 to the
handle. Applying a row is a commit: both menus close, the named block is
converted, and the caret comes back to the canvas. No executor was added — a
conversion is the command table's own chain.

This slice (#236) makes 块操作 the block's complete control and gives the rail a
second button. 复制块 inserts a copy of the named node directly after itself in
one transaction, so one 撤销 removes it; 拷贝文字 writes the block's own words
through the clipboard, and a browser that refuses the write paints the copy
layer's sentence on the line an image refusal already uses, while a block with
no words disables the row and says why; 清除格式 runs `clearNodes` plus
`unsetAllMarks` across the block in one transaction, so one 撤销 restores the
node type and the marks together. The node's own row joins the menu on the node
it belongs to: 下载图片 on an image, which writes the node's own `data:` bytes
through the same blob-and-anchor the two exports use, and 清空表格内容 on a
table, which empties every cell in one transaction and keeps the frame — it is
not 删除表格. All of them act on the block the handle names, not on the
caret's. 在上方插入 is a second 44×44 button directly to the left of the handle
in the same rail, so the grip stays the control nearest the text: it opens the
same 插入内容 menu `/` opens — the same component and the same command table,
always with all fifteen rows under the same 转换为 and 插入 headings (the `/`
menu narrows its rows to the caret's block since #299), the same arrow keys and
Enter — and a chosen construct lands above the named block. That menu is opened
by the page rather than by the suggestion plugin, so dismissing it writes
nothing at all: no stray `/`, no empty paragraph. 图片 is the one row whose
construct arrives in two steps — the row, then a file — so it writes nothing
either: it hands the named block's position to the picker and the image is
inserted there when the file arrives, which is why dismissing that picker
changes nothing at all (#242). The placement function clamps the pair inside the
viewport; the pair is one row, so a second control no longer spends vertical
space — and it does spend horizontal space, which is exactly why the crossing
moved to 952px and the canvas's inset to 100px.

This slice (#237) gives a code block's language an entry in the interface. The
document has carried `language` since the exports landed, and both readers and
both writers already handled it, but a block typed on the canvas could never
gain one. With the handle on a code block, 块操作 carries `代码语言：<当前>` —
`代码语言：无` when there is none — and pressing it opens one label, one input
prefilled from the node's own attribute, and 应用. The value is trimmed, and the
empty field clears the attribute: the Markdown fence carries no info string and
the HTML `code` carries no `class`, rather than an empty one. It is document
content, so the draft keeps it, a reload brings it back, and both exports carry
it in the form they already had — the fence's info string and
`class="language-…"`. There is no list of languages, no language detector and no
highlighting: GFM's fence info string is free text, the canvas draws code as
plain text, and one rule in `core/code-language.ts` is what the row, the node's
attribute and both writers read. The format of neither file changed.

This pass (#239) adds no feature; it proves one the handle already had. The
block the handle names is the top-level node, so a caret inside a table cell
names the table, a caret inside a code block names the code block, and a caret
in an item two levels deep names the whole outer list rather than the item. The
gate now asserts each reading: the menu carries the named node's own row
(清空表格内容 on the table, 代码语言：无 on the code block) and no other node
type's, 上移 / 下移 move a table as one block, and 删除 takes a table, a code
fence or the whole list away in one transaction that one 撤销 restores.
`rules.md` records the answer.

This slice (#250) makes 表格 a control that exists only inside a table. With the
caret in a table cell the row shows 表格, and pressing it opens the seven-row
contextual menu — insert row above or below, insert column before or after,
delete row, delete column, delete table — in the order and with the effects it
had. With the caret anywhere else there is no 表格 control at all: it is absent
rather than disabled, because a disabled control with no reason is the dead end
this Tool has a rule against (重试 is the precedent for a control that exists in
one state), and it sits in the flexing middle region, so its appearance and
disappearance never move the save status or the file trigger. A writer who wants
a table types `/表格`: the slash menu's row inserts the documented 3 × 3 with a
header row, as it always did. The 10 × 10 grid picker is gone — its cells, its
hover readout, its second `aria-haspopup` state and its two-step gesture — and
the 1–10 × 1–10 choice is recorded as a degradation of the Tool rather than kept
alive as a surface for one number.

This slice (#251) shrinks the row above the canvas to the four controls a writer
needs without leaving the keyboard: 撤销, 重做 and 插入图片 in the middle, the
save status and 文件 at the right end — plus 表格 only while the caret is inside
a table (#250). Everything that left it already has a home: the six inline marks
and the link are in the toolbar that follows a selection (the `Mod-K` request
moved there with the link control), headings, the three
lists, 引用, 代码块 and 分隔线 are in the slash menu, and block types and
alignment are in the block handle's 转换为 and 对齐. The row is no longer a
renderer of the command table — a command added to the table does not appear
here by default; its surface is decided by what it acts on. The middle region's
retirement was narrowed by #253's review: it is a plain horizontal scroller
again, with no anchor and no resurrected claim, because the premise it was
retired on ("four controls always fit") is true of the resting row and false of
the two states the spec did not enumerate — 表格 present, and the failure
sentence with 重试. At rest the row was 328px wide at 360px then — 324px since
#255 — and its contents took 310px, so it did not scroll and the page does not
scroll sideways at any of the five measured widths; the two wider states stay
reachable by a swipe. The row is exactly 60px tall — the same box the
pre-hydration placeholder reserves — which it had stopped being on `main`, where
the middle region's 4px vertical padding made the card 62px against a 60px
placeholder; the padding is 3px now, and the placeholder and the row agree. Its
accessible name is 编辑器工具栏, because it is a row of page-level actions
rather than a format toolbar. The ValueMenu trigger half, the alignment control,
the toolbar's toggle set and its block-type state were deleted with their last
consumers; the list half of the value menu and its keyboard walk remain, drawn
by 转换为 and 对齐. The hit-area Instrument's declared list shrank to the
shell's two, the row's four and the rail's two, and its `slash` hook now types
`/`, opens the menu, measures all fifteen rows at the 44px floor (scrolling each
into view first, because the menu is 726px tall) and takes the trigger back out.

This slice (#252) pins that row to the viewport's top. It is still the card it
was, inside an opaque wrapper painted in the page background (so nothing shows
through the card's rounded corners), and the wrapper adds no box: the card's
position and 60px height are unchanged (its width became its content's in #255),
the pre-hydration placeholder still matches, and the reading measure does not
move. The wrapper sits below the floating layer the Tool already shares
(`PINNED_ROW_Z_INDEX` 30 under `FLOATING_LAYER_Z_INDEX` 40), and the popovers
the row opens are the registry's `z-50`, so a menu opened from the row is never
behind it. The three fixed surfaces treat the wrapper's bottom edge as the
usable top of the viewport: `placeBlockHandle`, `placeImagePanel` and
`placeSelectionToolbar` all take that band as an input, the rail's pair is
clamped below it, and the two selection surfaces prefer their own 8px from the
words or the picture, sit flush against the row when that gap does not fit, and
flip below when the row leaves no room above. Their three clearance claims now
require "below the row" beside "not covering the words" and "inside the
viewport", and each is proved red by an `!important` injection that lands the
surface in the band. The caret's line is kept below the row by
`scroll-padding-top` on the document, set to the row's measured height plus 8px:
Chrome 158 honours it for the browser's own caret scroll (measured on the
production build: without the padding the caret lands at 0, with it at the
padding), so the named fallback was not needed; the method and the readings are
in `apps/web/docs/design/log.md`. A new Instrument claim, `pinned-toolbar-row`,
reads the pinning, the unchanged measure and the caret's line; a new gate case
presses 文件 at its pinned coordinates after the page has scrolled, which is a
behaviour (does the press still reach the control) rather than a geometry. The
fingerprint was captured before and after the change at all five widths in both
schemes with no anchor gained or lost, and the comparison is `ALL IDENTICAL`.
The one layer the ticket warned about is the slash menu the suggestion plugin
positions: the plugin does not choose a `z-index`, and the newly layered row
would have painted over a menu that flips above a low caret (measured with
`elementFromPoint`), so the menu's own root joins the popover layer
(`relative z-50`) without touching the plugin's positioning.

This slice (#255) makes that row hug its content and centre over the canvas. The
card's width is now its own content's — 撤销, 重做, 插入图片, the save status
and the 文件 menu, plus its padding and hairlines: 324px at every one of the
five measured widths — with automatic horizontal margins and a cap at the
content column's width. A phone keeps the same cap, though not quite the same
box: at 360 / 375 / 390 the resting row is 324px against columns of 328 / 343 /
358, so it is a few pixels narrower and centred rather than flush, which
decision 4 of the spec accepts. The two wider states (表格 present, the failure
sentence with 重试) are still reached by a sideways swipe: capped, the middle is
the only region that can shrink, so it shrinks and `overflow-x-auto` engages
rather than children being drawn over each other. Nothing else about the row's
layout moved — same padding, same hairlines, same 60px height, same `data-slot`
anchor, same `role="toolbar"` and name. The pre-hydration placeholder is a
centred box of the same measured 324px, capped the same way, in both of its
branches (the draft-loading one and the editor-null one); the number is a
reading taken on the built page rather than arithmetic on the 60px, and it is
deterministic because the save status's minimum width
covers 未保存, 保存中 and 已保存到本机 alike. The opaque wrapper that pins the
row stays the column's width even though the card is narrower: it is the shield
that hides the canvas scrolling under the row, at wide widths the canvas is
wider than the card, and the three floating surfaces clamp to its bottom edge.
The rule that the row is the content column's width was amended rather than
deleted — its premise was sixteen controls at the 44px floor, which died in #251
— and the Instrument's pinning claim gained a reading: the row's box is
symmetric about the canvas's centre line and no wider than the column's content
box, proved red by injecting a viewport-wide row. The fingerprint's "before" is
`main`'s tree — the 928×60 row, not this branch's tip: a change cannot be its
own baseline, or the row's own box would compare equal to itself and the
intended move would read as none. The comparison at all five widths in both
schemes shows 21 differences, all on this page, all the row's own box (928×60 at
+41 → 324×60 at +343 at 1024) and its automatic margin; every anchor still
matched, and the capture taken on this branch's tip is the "before" for the next
comparison. The two wider states' reading keeps only `left` out of the box
comparison — with a content-width row the right end moves with the row, so the
claim reads 文件's right edge against the row's right content edge while its
width, height and top stay compared to rest — and the same 400px injection still
reddens it. No gate case and no pure-core change: the controls, their names,
their order, the disabled reasons, the conditional 表格, the save status and the
file menu are untouched.

This slice (#208) adds the three ways to write without leaving the keyboard.
Typing `/` at a line start or immediately after whitespace opens a menu of the
block commands; typing after the slash filters it, the arrow keys move the
choice, Enter or Tab applies it, and Escape closes it. Since #299 the same
gesture works in a paragraph or a heading at any depth — a body heading, a list
item's first paragraph, a quote's paragraph or a table cell's paragraph — while
the document title and a code block keep their slashes as text, and the rows are
narrowed to the commands that can act at that caret. A heading does not offer
the list rows: that one is a decision rather than a `can()` answer (#298) — a
dispatched list command would clear the heading to a paragraph first, which is
not the conversion the row names — while a list item does not offer the
heading, 引用 or 代码块 rows, and a row that cannot act is absent rather than
disabled. The Markdown input rules turn `#`/`##`/`###`, `-`, `1.`, `>`, a
backtick pair, ` ``` `, `---`, `**`, `*` and `~~` into their blocks and marks as
they are typed, and a paragraph that begins with the same characters but makes
no rule stays text. Selecting text shows a toolbar next to the selection with
the inline marks and the link action, placed above it (or below it when there is
no room above) so that it never covers the words.

This slice (#211) adds the import. The file menu's 导入 row opens a hidden file
input that accepts `.md` and `.html`; the file is read as text, parsed, and put
back into the editor through TipTap's own `setContent`. Markdown is parsed to
ProseMirror JSON by the Tool's pure reader (`core/markdown-import.ts`); HTML is
sanitised by `core/html-import.ts` and then parsed by TipTap, so the final
document is the editor's schema in both cases. When the draft already says
something, an alert dialog asks before it is replaced, and cancelling leaves the
draft untouched. The same HTML sanitiser runs on the editor's paste path, so
pasted markup loses its scripts, styles and head material by the same rule. The
confirmed import is a document change like any other, so the draft saves it.

This slice (#220) makes the import read back what the two exports write. The
Markdown reader learns GFM pipe tables and `![alt](data:…)` images; the HTML
sanitiser learns `<table>` with its rows and cells and `data:` images while
keeping the same whitelist, so a remote source or an event handler is dropped by
the rule that already dropped them. An imported `data:` image meets the same
admission an inserted file does — the same limits, the same sentence, and its
alt text where a refused picture would have been — so a file with a tenth
picture too many is cut to ten rather than imported whole. Both parsers and both
writers now disagree about nothing but the image's width, which is the one thing
Markdown cannot carry.

This slice (#272) gives a picture's `src` one meaning in three spellings. The
document stores the same-origin path `/api/images/<pathname>`; the two exports
write the absolute public URL `https://<host>/<pathname>`; and the two imports
accept both, so a file exported from this Tool imports back as the same picture.
`core/image.ts` owns the three conversions as pure functions, and
`core/blob-host.ts` is the one module that reads the public host — when it is
unset, an export writes the same-origin path rather than `https://undefined/…`.
A `data:` source keeps working in both directions, which is what every picture
in an existing draft is, and a picture from another host still imports as its
alt text.

This slice (#273) adds the block a picture is uploaded through, as a node rather
than a view. Choosing a file inserts an atom block named `imageUpload` before
anything is read or sent, so a refusal has somewhere to be shown and the visitor
sees the picture's place before bytes move. The node carries one attribute, a
random identity written when the block is inserted; the live stage (reading,
normalising, uploading) and a refusal live in a React map outside the document,
and one pure function in `core/upload-block.ts` turns what the map holds into
what the block says. A block with no entry is 未完成: that is a reload, and it
is also an undo past a finished upload, and the tool does not guess between
them. Its words — the three stage words, the two controls, the unfinished
sentence and the four shared refusals — are `core/copy.ts`'s. The block counts
as one reservation against the ten-image ceiling, is stored in the draft, is
dropped by both exports, and parses from no HTML, so a paste cannot bring one
back. What inserts it, what reads the file and what sends it are later tickets:
this slice builds the node, the view and the live map, and mounts neither.

This slice (#286) puts 转换为 at the leading edge of the selection row. The row
a writer already has beside their words could change how the words look and
could not change what the line is; the block handle's 转换为 was three presses
and a pointer trip away, and on a phone a small target beside the text. The one
44px icon-only control opens the same twelve rows in the command table's order,
marks the selection's own construct with `aria-current`, and converts every
block the selection touches — a selection spanning a heading and a paragraph
marks nothing, which is the library's own active test answering rather than a
rule of ours. The menu is a registry popover opened below the trigger and capped
at the height the popper measured, scrolling inside itself; the shared value
list draws the rows, and the surface passes only the cap. A commit closes the
menu and leaves the canvas focused, Escape returns the focus to the trigger, and
an outside press leaves it where the visitor pressed. The word 转换为 moved into
`core/copy.ts`, because three surfaces now draw it. The row's content grows by
about 61px: above 768 it still fits its column, and at 360 / 375 / 390 the row
was already at or past its cap. The control does not push only the link behind
the swipe: 高亮 is the sixth mark and its right edge lands at about x 378, so at
360 and 375 (row boxes 344 and 359px, whose scroll windows end at 351 and 366)
it is now partly outside the row's own scroll window, where it used to be fully
visible; at 390 (374px, window ending at 381) the six marks still fit and only
the link follows the control behind the same swipe that already reached it. That
is the recorded exchange, not a defect: leading with the control is what makes
it reachable at all, and trailing it would have kept the old seven controls in
place while shipping the new one invisible on every phone.

The row above the canvas (#207, re-cut in #251) is what a writer reaches without
leaving the keyboard: 撤销, 重做 and 插入图片 at rest, with the save status and
the 文件 menu at the right end and 表格 appearing only while the caret is inside
a table. Everything else the document can do lives on the surface it acts on:
the toolbar that follows a selection for 转换为, the six marks and the link, the
slash menu for the constructs a line can become or receive, and the block
handle's 转换为 and 对齐 for a block's type and alignment. The row reads the
editor's state only for the two history buttons and the conditional table
control, so a mark that is on says so in the row that renders it, and the save
status is the one thing on this row that changes without a press.

The exports landed in #210. The file menu offers 导出 Markdown and 导出 HTML,
and each one writes the document's current bytes to a download: GitHub Flavored
Markdown with underline and highlight as the two inline HTML constructs, or a
complete standalone HTML document with a doctype, a charset, the document's
title and an embedded stylesheet whose `mark` rule carries the highlight's fill.
The file is named from the sanitised title and today's date, falling back
to 文档-YYYY-MM-DD when the document has no title. There is no filename field:
the document names itself. Since #219 both formats also carry an image and a
table: Markdown writes `![alt](…)` and a GFM pipe table, HTML writes
`<img src="…">` with the width and a semantic `<table>`, and the image's width
and a block's alignment are the two things only Markdown has to drop. Since #272
a stored picture's destination is its absolute public URL, so the downloaded
file still shows it away from this site; a `data:` picture is still written as
itself, and with no public host configured the destination is the same-origin
path.

Everything the five surfaces can do comes from one table in the Tool's pure core
(`core/commands.ts`): the slash menu offers its block rows; the floating toolbar
its marks plus the link; since #286 the floating toolbar's own 转换为 menu
holds 正文, 标题 1–6, the three lists, 引用 and 代码块 from the `convertsBlock`
predicate; the block menu's 转换为 reads that same predicate and its 对齐 reads
the `align` group. The row above the canvas is not one of the five: it takes its
two history buttons and the 插入图片 command by name rather than rendering the
table, which is why a command added to the table does not appear there on its
own. What each command _does_ is one executor in `editor/execute.ts`, and that
map is typed `Record<Exclude<CommandId, "link" | "image" | "table">, …>`, so a
command in the table with no handler is a `tsc` error rather than a dead
button. 链接, 图片 and 表格 are the three commands that are an interface rather
than a chain: the floating toolbar opens `link-control/link-control.tsx` (and
`Mod-K` asks it to), 插入图片 opens the file input beside it, and 表格 opens the
contextual row/column menu while the caret is inside a table — outside one there
is no 表格 control at all, and inserting a table is the slash menu's `/表格` row
(#250). The file menu is the one surface **not** rendered from that table and
has no rows in it: 导入, the two exports and 清空 are file I/O around the
document rather than editor commands, and `file-menu/file-menu.tsx` is their one
home.

The Markdown input rules add no extension at all, and that is a checked
conclusion rather than an omission: every rule #208 names ships with StarterKit,
which the Tool already loads. The gate proves each rule and each of its
near-misses, because a rule nobody exercised is a rule nobody has.

What is deliberately **not here yet**, and lands in its own ticket: nothing in
this slice. The Tool's cover landed in #212 and is the homepage card's
illustration; it does not change this page. The page is known to both
instruments and to the browser gate, so none of this is unmeasured.

The Tool's own design rules, the command table's contract, the keyboard
shortcuts, the toolbar's groups and hit areas, the save-state machine and its
sentences, the two menus' placement and keys, the input rules StarterKit
supplies, the import and paste rules, the export and filename rules, the two
placeholders and why the canvas is not a `.touch-target`, are in
[`rules.md`](./rules.md).

## Layout

```
RichTextEditor.tsx                       the writing surface: the draft gate, TipTap, the extensions, the canvas typography, the paste sanitiser
toolbar/toolbar.tsx                      the row above the canvas: 撤销, 重做 and 插入图片 in the middle, the conditional 表格, the save status and 文件 at the right end
file-menu/file-menu.tsx                  the file menu: 导入, the two exports and 清空, with its hidden input and its confirmation
slash-menu/slash-menu-extension.ts       `/` at a line start or after whitespace in a paragraph or heading at any depth, the rows filtered to the commands that can act at the caret (with the list rows withheld on a heading by decision, #298), and the plugin that follows the caret and takes the menu down when the query matches nothing
slash-menu/slash-menu.tsx                the menu itself: its two labelled groups, rows, arrow keys, Enter and — on the `/` path only — Tab, also drawn by 在上方插入
slash-menu/apply-slash-command.ts        what applying one 插入内容 row does, shared by the slash menu and the insert button
pinned-row/pinned-row.tsx                the wrapper that pins the row: `sticky top: 0`, the page background behind the card's corners, the layer under the floating surfaces, the band the three fixed surfaces read, and the caret's scroll padding
selection-toolbar/selection-toolbar.tsx  the row that follows a selection: 转换为 at the leading edge, the marks and the link, drawn where `core/selection-toolbar.ts` places it; it receives the `Mod-K` request (#251) and mounts in its link-only state when that request arrives at a caret (#253)
convert-control/convert-control.tsx      the row's 转换为: one 44px trigger opening the table's twelve conversion rows in a registry popover, with the selection's own construct marked and the shared value list drawing the rows (#286)
command-toggle/command-toggle.tsx        one command as a toggle, the pressed state's one appearance and hit area
link-control/link-control.tsx            the link action's trigger, field, 应用 and 移除
image-insert/image-insert.tsx            插入图片: the button, the hidden file input it opens, and where a menu's file belongs (above a named block, or at the caret)
image-panel/image-panel.tsx              the panel an image gets while selected: 替换, 替代文本, 删除, and the four width presets
image-upload/image-upload-block.tsx      the upload block's node view: the three states, the stage word, and its two controls
image-upload/upload-state.tsx            the React context that carries the live uploads outside the document: the map keyed by identity, the abort handle and the "another file" callback (the entry type and its transitions are `core/upload-entries.ts`'s)
table-control/table-control.tsx          the conditional 表格 control: the contextual row/column menu, drawn only while the caret is inside a table
block-handle/block-handle.tsx            the rail: 在上方插入 and 块手柄, the 块操作 menu with its actions, its 转换为 and 对齐 columns and 代码语言's form, the insert menu, the handle's placement and hover, and the drop line's div
value-menu/value-menu.tsx                the "current value" menu's list: the rows with `aria-current` and the arrow-key walk, the one close rule; drawn by 转换为 and 对齐 in 块操作's second column (the popover trigger half retired with 块类型 in #251)
value-menu/menu-focus.ts                 the enabled-row walk and the first-enabled-row open focus: the value menus and 块操作 take both, 插入内容 only the open focus because its arrows index a filtered list
editor/execute.ts                        what each command does: one executor for all five surfaces, whether each one can act at the caret, the table's seven, the block's eight transactional operations, 代码语言's setBlockLanguage, and the selection's active-construct test
editor/download.ts                       the one blob-and-anchor download: the two exports and 下载图片's own bytes
editor/align-extension.ts                TextAlign configured for the two node types and three values, with its four key bindings removed
editor/block-drag.ts                     the decoration that dims the block a drag is moving
editor/image-extension.ts                the image node: base64 allowed, width as a percentage, clamped to the measure
editor/image-upload-extension.ts         the upload block's node: an atom with one identity, no content, no HTML parse rule, and the React node view
editor/insert-image.ts                   the one insert the toolbar, a drop, a paste and 在上方插入's row share, and the one replacement 替换 uses
editor/migrate-draft.ts                  the pass that uploads a legacy draft's data: pictures when it opens: which pictures, which file, one at a time, and the transaction that rewrites a source without entering the history
hooks/use-block-drag/use-block-drag.ts   the drag gesture on 块手柄: the press, the 4px threshold, pointer capture, Escape, the dimmed source and the drop line's view
hooks/use-editor-command-state/…         the state at the cursor, read through TipTap's selector
hooks/use-selected-image/…               the image the selection is on, as the panel needs it
hooks/use-viewport-reposition/…          the one-per-frame redraw a fixed-position row needs on scroll and resize
core/commands.ts                         the one command table, its filters, the slash menu's subset and the conversion predicate
core/slash-trigger.ts                    the slash menu's prefix rule: a line start or Unicode whitespace, and why the byte-order mark is not one
core/slash-scope.ts                      the slash menu's vertical scope: a paragraph or a heading at any depth, except the document title and a code block
core/align.ts                            alignment's model: the two node types, the three values, and the one canonical HTML form both directions share
core/block.ts                            the block handle's rules: its words, the row plan with the six operations and the node rows (下载图片, 清空表格内容, 代码语言), the rail's height, the 44px and 4px constants, the two homes' placement under the pinned row's band, and the drop arithmetic
core/selection-toolbar.ts                where the selection toolbar goes: above the words, below them when the pinned row leaves no room, never inside the row's band, and inside the viewport at either edge
core/code-language.ts                    a code block's language: the field's one rule, the row's words and the value both writers read
core/table.ts                            the table's rules: the one default size and the seven actions' words
core/image-panel.ts                      the panel's rules: the four presets, the four controls' words, and where the bar sits under the pinned row's band
core/admission.ts                        what an image may be: the sniffed type, the two per-file limits, the count, and what a replacement is measured against
core/blob-host.ts                        the one reader of the public store host: the export's absolute URL, the import's document spelling, and the same-origin fallback
core/upload-block.ts                     the upload block's vocabulary: the node's name, the three stages, a fresh identity, the one reading of an identity, and the one state derivation
core/upload-entries.ts                   the live map's entry type and its six transitions: inserted, staged, stored, refused, unfinished, cancelled
core/document.ts                         what an empty document is, whether it says anything, where its title comes from, and the two readers both writers share (code text and heading level)
core/draft.ts                            the stored record's shape, its schema version and the guard that reads it back
core/save.ts                             the save-state machine: the 800ms debounce, the flush, the retry and old-revision rejection
core/copy.ts                             the save-state sentences, the retry label, the disabled history and block reasons, the clipboard refusal, the menus' sentences, the import confirmation's and the three image refusals
core/markdown.ts                         ProseMirror JSON to GFM
core/markdown-import.ts                  GFM to ProseMirror JSON
core/html.ts                             ProseMirror JSON to a complete standalone HTML document
core/html-import.ts                      sanitised HTML for the import and paste paths
core/import.ts                           which format a chosen file is, and the picker's accept value
core/naming.ts                           the filename rules: the export title, the image's alt text, the date and the extension
draft/draft-store.ts                     the hand-written IndexedDB store: open, read, write, remove
hooks/use-draft/use-draft.ts             the timer, the store and React: silent restore, debounce, flush, retry, clear
core/__tests__/commands.test.ts          the table's contract in Vitest
core/__tests__/slash-trigger.test.ts     the slash trigger's prefix truth table in Vitest
core/__tests__/slash-scope.test.ts       the slash menu's vertical truth table in Vitest: every block that opens it and the two that keep the slash
core/__tests__/align.test.ts             alignment's model: its two node types, three values, and the canonical form
core/__tests__/admission.test.ts         the image rules: each sniff, each limit, and the document's count
core/__tests__/image.test.ts             the image rules: the width clamp, the refused alt text, and the three spellings of a stored picture
core/__tests__/upload-block.test.ts      the upload block's state table: no entry, each stage, each refusal, and the identity
core/__tests__/upload-entries.test.ts    the live map's six transitions, as data
core/__tests__/blob-host.test.ts         the host reader, its same-origin fallback and both directions, with the environment set inside the test
core/__tests__/table.test.ts             the table's rules: the default size and the seven actions
core/__tests__/image-panel.test.ts       the panel's rules: the four presets, its words, and where the bar goes under the band
core/__tests__/selection-toolbar.test.ts the selection row's placement: the words' side, the band, and the viewport's edges
core/__tests__/block.test.ts             the block handle's rules: the menu's words, the row plan per node type, the rail's placement, the drop boundary and move
core/__tests__/code-language.test.ts     the language field's rule, the row's words, and the form both writers read
core/__tests__/save.test.ts              the state machine's transitions in Vitest
core/__tests__/copy.test.ts              the save status's wording, the menus' and the disabled reasons' words, and the punctuation in Vitest
core/__tests__/draft.test.ts             the stored record's guard in Vitest
core/__tests__/document.test.ts          the title, and the emptiness the import asks about
core/__tests__/markdown.test.ts          the Markdown writer, in GFM's terms
core/__tests__/markdown-import.test.ts   the Markdown reader, in the writer's terms
core/__tests__/html.test.ts              the standalone document and its escaping
core/__tests__/html-import.test.ts       the sanitiser: kept blocks, dropped scripts, importable task lists
core/__tests__/import.test.ts            the format rule, by name and then by content
core/__tests__/naming.test.ts            the filename rule, including the empty-title fallback
meta.ts                                  the Tool Registry entry
qa-checklist.md                          the manual QA checklist: what the gate asserts and what a person still checks
rules.md                                 this Tool's own rules, linked from this file
README.md                                this file: what it does, its files, a run, and the contract
```

```
apps/web/e2e/
  rich-text-editor-page.ts   the gate's page actions: open, type, select, press a control at its coordinates, read the store
  rich-text-editor.spec.ts   what the gate asserts on every pull request
```

The spec's `test.describe` names are its sections, and a dispatch names one of
them rather than a line.

The page entry the instruments carry is not a file: one line in
`apps/web/scripts/touch-targets.mjs` names this page — its eight resting
controls (the shell's two, the row's four and the rail's two), the row's own
card as the band the clearance claims and the pinning claim read — and the five
states its claims reach (a selected run of text, an image selected with the
panel drawn, the caret inside a table so 表格 exists, the slash menu open with
its rows read, and a long document with the caret on its first line and the page
at the end); one line in `apps/web/scripts/ui-fingerprint.mjs` declares its
anchors, including `rich-text-save-status`. The pinning claim
(`pinned-toolbar-row`) is the first one that types and scrolls the page to the
state it measures, which the ticket allows: no other gesture puts the caret's
line back under the row without the browser's own scroll. The fingerprint's
baseline is a local file, not a repository one.

## How a run works

1. **Open.** The route renders the shared `ToolPage` shell, a toolbar-shaped
   placeholder and an empty canvas. The editor is created in an effect after
   hydration (`immediatelyRender: false`), and only once the draft store has
   answered, so the server never renders a contenteditable and a late restore
   never lands on a cursor that is already typing. The placeholder is the
   toolbar's own height, so the canvas does not jump when the editor arrives.
2. **Restore.** One IndexedDB record is read before the editor exists: a schema
   version, the ProseMirror JSON document and its timestamp. A valid record
   becomes the editor's initial content, silently and with no prompt. No record,
   or one this build cannot read, is simply the empty document; a failed read is
   an empty canvas rather than a failure the visitor has to answer.
3. **Start.** The empty document is a `doc` with two empty text blocks: a
   `heading` at level 1 and a `paragraph`. The Placeholder extension
   paints 无标题 on the empty title heading and 开始写吧，输入 `/` 插入内容 on
   the document's first body block. An empty line the visitor makes with Enter
   paints nothing: that sentence is about an empty document, not about every
   empty line.
4. **Type.** A click puts the caret in a block and a real keyboard writes into
   it. The first keystroke in the paragraph makes it non-empty, so its
   placeholder disappears; the title's sentence stays until the title itself is
   typed.
5. **Save.** Each change moves the status to 未保存 and starts an 800ms window.
   When it closes the status is 保存中 while the record is written,
   then 已保存到本机. A change during a write starts its own window and makes
   the older completion stale, so a slow write cannot report "saved" over text
   it never saw. Hiding the page writes at once instead of waiting; if the
   browser refuses the write, the status says 保存失败，草稿还在页面上。 and
   a 重试 control re-attempts exactly the operation that failed.
6. **Format.** The row above the canvas holds 撤销, 重做 and 插入图片 in the
   middle, the save status and 文件 at the right end, and 表格 while the caret
   is in a table. Every control is a real `<button>` with its own 44px box; the
   two history buttons say why they are disabled when they are
   (没有可撤销的步骤。 / 没有可重做的步骤。). The document's formatting commands
   live where they act: a selection of text shows the selection toolbar, whose
   leading 转换为 opens the twelve constructs the line can become with the one
   in force marked, whose six marks toggle with `aria-pressed` and whose link
   field sets, edits or removes a link, and typing `/` opens the menu of the
   constructs a line can become or receive. A selected node — a picture, an
   upload block — holds no words, so that row is not drawn for it: the picture
   draws its own 图片操作 panel and the block its own 换一个文件, and nothing
   else (#284). 高亮 is the sixth mark, and its `<mark>` carries no colour — the
   fill is the site's token. Undo and redo work from the row and from the
   keyboard, because they are the editor's own history.
7. **Handle a block.** The rail's second button, 在上方插入, and its
   44×44 块手柄 are always in the document and in the tab order. The handle is
   drawn beside the block holding the caret, moves to the block under the
   pointer, and the pair sits in the page's gutter or in the canvas's 100px
   inset so that neither covers a glyph. Pressing the handle at its coordinates
   opens the 块操作 menu: 上移 / 下移 / 删除, 复制块 / 拷贝文字 / 清除格式, a
   hairline, 转换为 — a second menu holding the constructs a block can become
   (正文, 标题 1–6, the three lists, 引用, 代码块), from the command table's own
   predicate and in its order — and, where the node adds one, 下载图片 on an
   image, 清空表格内容 on a table, or 代码语言 on a code block. 代码语言 names
   the language in force (代码语言：无 when there is none) and opens one field
   prefilled from the node's attribute; 应用 writes the trimmed value and an
   empty field clears it. The actions run the block's own executor map on the
   block the handle names, and the conversion rows run the table's block
   commands there. 复制块 puts an identical copy after the original and
   one 撤销 removes it; 拷贝文字 writes the block's words to the clipboard, says
   so on the refusal line if the browser refuses, and is disabled with its
   reason on a block with no words; 清除格式 leaves a plain paragraph with
   unmarked text and one 撤销 restores the type and the
   marks; 下载图片 downloads the image node's own bytes; 清空表格内容 empties
   every cell and keeps the frame. 上移 on the first block, 下移 on the last
   and 拷贝文字 on an empty block are disabled, and each row carries the
   sentence that says why for the pointer and for a screen reader. 转换为 is a
   menu item with `aria-haspopup="menu"`; its `aria-expanded` follows the menu,
   the arrow keys reach and open it, and Escape closes the submenu back
   into 转换为 before a second Escape closes 块操作 to the handle. A block that
   cannot become another — an image, a table, a rule — carries no 转换为 row.
   Applying a row closes the menu and leaves the caret in the
   canvas. 在上方插入 opens the same 插入内容 menu `/` does, with the
   same 转换为 and 插入 headings, and a chosen construct lands above the block
   the rail names; dismissing it changes nothing, because the page opens that
   menu itself and writes the paragraph above only when a row is
   applied. 图片 is the row that writes nothing even then: the image is inserted
   at the named block's own position once the picker returns a file, so
   dismissing that picker leaves the document and the draft exactly as they
   were, and the position it remembered is spent by the dismissal too. A press
   on the handle that moves less than 4px is still a press; crossing that
   distance starts a drag, which dims the block, draws a 2px ink line at the
   drop boundary, and on release reorders the document in one transaction —
   one 撤销 puts it back, and Escape mid-drag changes nothing. There is no
   auto-scroll and no ghost following the pointer.
8. **Write without the mouse.** Typing `/` at a line start or immediately after
   whitespace opens the slash menu at the caret, in a paragraph or a heading at
   any depth — a body heading, a list item's first paragraph, a quote's
   paragraph or a table cell's paragraph — while the document title and a code
   block keep the slash as text. What follows filters it (`标题` leaves the six
   headings), the arrow keys move the highlight, Enter or Tab deletes the typed
   `/query` and applies the command — Tab neither moves the focus out of the
   editor nor inserts a tab — and Escape closes the menu and leaves the slash as
   text. A space ends the match, so `/标题 ` is text rather than a command
   nobody can see. A query that matches no row closes the menu at once rather
   than drawing an empty box, and the suggestion session stays open, so one
   backspace back to a matching query brings the menu back; a query whose
   matches the caret's block cannot take is the same empty match and closes the
   same way. The rows are the table's block commands, drawn under two labelled
   groups: 转换为 holds the twelve that replace the line's construct
   (正文, 标题 1–6, the three lists, 引用, 代码块) and 插入 the three that put a
   new node there (分隔线, 图片, 表格). A top-level paragraph keeps all fifteen;
   a body heading keeps 正文, the six headings, 引用, 代码块 and the three
   inserts and loses the list rows by the #298 decision rather than by `can()`;
   a list item's first paragraph keeps 正文, the three lists and the three
   inserts and loses the six headings, 引用 and 代码块. The partition is the
   command table's own `convertsBlock` predicate, a heading appears only while
   its group has a matching row, and the arrow keys still walk the flat list —
   the filtered rows in the table's order — so neither Enter nor Tab can land on
   a heading.
9. **Type Markdown.** `#`/`##`/`###`, `-`, `1.`, `>`, a backtick pair, a fenced
   backtick block, `---`, `**`, `*` and `~~` become their block or mark as they
   are typed. Each rule needs its complete construct, so `#没有空格`,
   `-没有空格`, `` `未闭合 `` and `**未闭合` stay text — the gate holds both
   ends.
10. **Select and format.** A selection of text shows the floating toolbar just
    above the words (below them when there is no room above), with 转换为 at its
    leading edge, the six inline marks and the link action; pressing one applies
    it to the document selection the editor holds, and `Mod-K` opens the link
    field in the same row. 转换为 opens the table's twelve conversion rows in a
    menu below the trigger, marks the construct the selection already is with
    `aria-current` and converts every block the selection touches — a selection
    spanning two constructs marks none — and its menu closes on a commit, on
    Escape (back to the trigger) or on an outside press, while the row stays on
    screen so the marks are one press away (#286). A selected node is not a
    selection of words, so that row is not drawn for it: a picture draws only
    its 图片操作 panel, and `Mod-K` there opens nothing, because a link is a
    mark on text (#284). With a caret and no selection the row is absent too,
    except for `Mod-K`: the request mounts it in a link-only state anchored at
    the caret, so the field opens at a caret too — prefilled with the address
    when the caret is inside an existing link (#253).
11. **清空.** The file menu's 清空 replaces the canvas with `EMPTY_DOCUMENT`
    without emitting an editor update, and removes the stored record rather than
    writing an empty one. A reload therefore finds no draft to restore. A write
    that was already in flight is made stale by the revision bump, and IndexedDB
    runs the removal after it.
12. **Export.** The file menu's 导出 Markdown and 导出 HTML ask the editor for
    its JSON and hand it to the pure writer for that format. The writer returns
    a string; the toolbar wraps it in a blob, mints a temporary object URL,
    clicks an anchor named by `core/naming.ts`, and revokes the URL on the next
    task. The browser saves the file, so the gate can read the bytes back. The
    name is the sanitised title and today's local date with the format's
    extension, capped at 40 title characters, or 文档 with the date when the
    document has no title. An empty document exports as an empty Markdown file
    and an HTML file whose article is empty; both are still complete files.
13. **Import.** The file menu's 导入 row opens the hidden file input. The chosen
    file is read as text and its format is decided by `core/import.ts` from the
    extension (falling back to the content when the name says nothing). Markdown
    goes through `importMarkdown` to JSON — the reader for the writer, tables
    and images included (#220) — and its images then meet the same admission an
    inserted file does; HTML goes through `importHtml` and then through TipTap's
    `setContent`, whose DOMParser is the final word on the document either way.
    An image that breaks a rule is replaced by its alt text and the first rule's
    sentence is painted above the canvas, where a refused insert says the same
    thing. If the draft says anything (`isEmptyDocument`), an alert dialog asks
    first: cancelling closes it and changes nothing, confirming replaces the
    document. The confirmed replacement is a `setContent` that emits an update,
    so #209 saves it like any other change. The input's value is cleared after
    every choice, so importing the same file twice works. A file that sanitises
    to nothing leaves the empty document, and a paste of HTML takes the same
    sanitiser through `transformPastedHTML` before ProseMirror sees it.
14. **Read back.** The text is the editor's own document: the gate reads it from
    the contenteditable after typing, and the blocks are not re-seeded from the
    initial content when the page renders again. The same document comes back
    after a reload, marks included, because ProseMirror JSON is what the store
    holds.

The extension set is the minimum the slices after this one need: `StarterKit`
(with Link configured `openOnClick: false`), `TaskList` and `TaskItem` from
`@tiptap/extension-list`, `Placeholder` from `@tiptap/extensions`, and #208's
`SlashMenuExtension`, which is `@tiptap/suggestion` wrapped in an `Extension` so
the plugin gets the editor it needs. #230 adds `@tiptap/extension-highlight`
(one mark, no attributes) and `@tiptap/extension-text-align`, the latter through
`editor/align-extension.ts` so its four built-in key bindings are removed: the
Tool's keyboard surface is StarterKit's keymap plus the command table, and a
package that quietly adds a second list of keys is what that rule forbids. The
menus' sentences, the three disabled block reasons, the clipboard refusal and
the import confirmation's live in `core/copy.ts`. No third-party asset and no
new dependency came with any of it; the TipTap tree arrived in
`chore(web): the TipTap tree at V1's minimum` and is the dependency expansion
the Tool's spec records. The draft store is hand-written against IndexedDB, so
#209 added no dependency at all. #211 added none either: both import parsers are
the Tool's own code, and the confirmation's `alert-dialog.tsx` is generated from
the `radix-ui` package the component layer already uses.
`@tiptap/extension-floating-menu` was declared by the spec and imported nowhere;
it was **removed** in the review pass (#207), and `selection-toolbar.tsx` says
why the row is a plain fixed-position `div` rather than that plugin's element.
#229 added no dependency either: the drag is the Tool's own pointer handling,
the dimmed source is a `Plugin` from `@tiptap/pm` (already a dependency), and
`@tiptap/extension-drag-handle` was **rejected** by the spec because it would
put a collaboration stack into an editor that has none. #230 adds the two TipTap
packages above, at the tree's `^3.35.0` line, and nothing else. #237 adds no
dependency either: the language is one node attribute the extension already had,
and the field is the component layer's own `Input` and `Label`; neither writer's
format nor either reader changed.

## What CI covers, and what is still yours

CI runs `fmt:check`, the docs checks, `lint`, `typecheck`, `test`, `build`,
`pnpm e2e`, and the hit-area instrument (`touch-targets`, with `--falsify`). The
gate (`apps/web/e2e/rich-text-editor.spec.ts`) drives the production build in a
real browser and covers the items marked **▣**:

- ▣ A fresh page shows both placeholders; they are read off the `::before` that
  paints them, because they are decoration rather than document content.
- ▣ The first keystroke in the body replaces the body's placeholder, leaves the
  title's, and the typed text reads back out of the contenteditable.
- ▣ Text typed into a paragraph survives a page-wide change and the document
  rendering again around a second block.
- ▣ Each of the five inline marks is pressed **at its coordinates** in the
  selection toolbar, applies to the selection, shows `aria-pressed="true"`, and
  removes itself on the second press; 高亮's own case does the same and proves
  the reload keeps the mark.
- ▣ 转换为 names the block the handle points at and turns a paragraph
  into 标题 1, 标题 2, 标题 3, 标题 4, 标题 5 and 标题 6 and back to 正文, with
  the row in force carrying `aria-current`.
- ▣ A bulleted list nests with Tab, and a task item's checkbox checks the item
  (`data-checked` flips, the input is checked).
- ▣ 引用, 代码块 and 分隔线 are applied through the slash menu's own rows, at
  their coordinates, and the file menu's 清空 empties the document and brings
  the body placeholder back.
- ▣ 表格 exists only inside a table: it is absent outside one, `/表格` inserts
  the documented 3 × 3 with a header row, typing in a cell edits it, and inside
  the table the control appears under the same name with `aria-haspopup="menu"`
  and its seven-row menu adds and removes the rows and columns it
  names; 删除表格 takes the table away, leaves one empty paragraph to type in,
  and the control disappears with it.
- ▣ After 清空, a press at the empty body paragraph's own coordinates leaves the
  caret in the body (its block is read before the key), and one character typed
  there lands in the body while the title stays empty.
- ▣ The link action sets a link on selected text, reopens with its address
  prefilled, edits it, and removes it.
- ▣ `/` opens the slash menu with the fifteen block commands in the table's
  order, under the two labelled groups — 转换为 with the twelve
  conversions, 插入 with the three inserts; `标题` filters it to the six
  headings and leaves no 插入 heading, while `分隔线` leaves 插入 alone. The
  arrow keys move the highlight, Enter or Tab applies 标题 2, leaves no `/标题`
  in the document and closes the menu.
- ▣ Escape closes the slash menu and leaves the slash it opened on as text.
- ▣ A query that matches no row closes the menu rather than drawing an empty
  box, and one backspace back into a matching query brings it back without the
  slash being retyped.
- ▣ `/` in a body heading, a list item's first paragraph, a quote's paragraph
  and a table cell's paragraph opens the same menu with the rows that block can
  take — all fifteen in a quote and in a cell; 正文, the six
  headings, 引用, 代码块 and the three inserts in a heading (no list
  rows); 正文, the three lists and the three inserts in a list item (no
  heading, 引用 or 代码块 rows). A row the block cannot take is absent rather
  than disabled, and one of the context's own rows is applied in
  each: 正文 turns the heading back into a paragraph, 编号列表 converts the
  list, 标题 2 converts the quoted line and the cell's line.
- ▣ A query whose matches the caret's block cannot take closes the menu as an
  empty match, and one backspace back into a match brings it back; the document
  title and a code block keep the slash as text.
- ▣ Each Markdown block rule makes its block
  (`#`/`##`/`###`/`####`/`#####`/`######`, `-`, `1.`, `>`, a fenced backtick
  block, `---`), and each mark rule marks its words (`**`, `*`, `~~`, a backtick
  pair).
- ▣ A paragraph that begins with the same characters but makes no rule stays
  text (`#没有空格`, `>没有空格`, `-没有空格`, `1.没有空格`, an unclosed
  backtick, an unclosed `**`), and a slash glued to a character inside a
  sentence is a slash.
- ▣ The selection toolbar shows the six marks and the link on a selection, each
  mark toggling at its own coordinates, and the link action sets a link on
  selected text, reopens with its address prefilled, edits it, and removes it;
  `Control+K` opens the same field. The row is gone when the selection becomes a
  caret, and gone when a picture or an upload block is selected, whose own panel
  or 换一个文件 is that selection's surface (#284). Its placement (outside the
  selected words, below the pinned row, inside the viewport) is the hit-area
  instrument's `selection-toolbar-clearance`, not this file's: it is geometry,
  and the site's tier rule puts that in `apps/web/scripts/`.
- ▣ 转换为 is the row's leading control: pressing it at its coordinates opens
  one menu of twelve rows in the command table's order, with `aria-current`
  on 正文 for a body paragraph; 标题 2 turns the selected paragraph into an h2
  while the row stays on screen and reopening the menu marks 标题 2; 正文 turns
  it back; 项目符号列表 wraps the selection in a `ul` and the row survives it;
  Escape closes the menu and leaves the DOM focus on the trigger; a caret in
  another block takes the menu and the row away. The menu's own box is the
  hit-area instrument's `convert-menu-box`.
- ▣ Undo and redo work from the keyboard (`Control+z`, `Control+Shift+z`) and
  from the toolbar's own buttons.
- ▣ The keyboard shortcuts reach a mark (`Control+B`), the link (`Control+K`
  opens the field and 应用 writes the `a`), a heading (`Control+Alt+1`) and a
  list (`Control+Shift+8`).
- ▣ 块手柄 opens 块操作 at its coordinates, with the six
  actions 上移 / 下移 / 删除 / 复制块 / 拷贝文字 / 清除格式 and one 转换为 row
  carrying `aria-haspopup="menu"` and a following `aria-expanded`; the three end
  rows (上移, 下移 and 拷贝文字 on a block with no words) are disabled and say
  why, and the rows act on the block the handle names rather than on the
  caret's.
- ▣ 复制块 puts an identical copy (same text, marks and node type) directly
  after the named block, and one 撤销 removes it; 清除格式 leaves a plain
  paragraph with unmarked text and one 撤销 restores the type and the
  marks; 拷贝文字 puts the block's words on the clipboard, and a refused write
  paints 浏览器拒绝了剪贴板写入，请手动选中文字复制。 on the line an image
  refusal uses while the document stays untouched.
- ▣ 下载图片 is there only for an image and its downloaded file's bytes are the
  node's own `data:` source; 清空表格内容 is there only for a table, empties
  every cell while the frame and the row/column count stay, and
  one 撤销 restores the contents. Neither row appears on a paragraph.
- ▣ 在上方插入 is a 44×44 real button carrying `.touch-target`; it opens the
  same 插入内容 menu `/` opens with all fifteen block commands in the
  same 转换为 and 插入 groups (this surface never filters them; the `/` menu
  does, since #299), and pressing 标题 2 lands an H2 above the block the handle
  names (the draft's outline reads h1, h2, paragraph, paragraph). The arrow keys
  move the highlight and Enter applies it, as they do in the slash menu; Tab is
  the `/` menu's alone (#298). Escape closes it, the focus returns to the
  button, and the document's blocks, types and words are exactly what they were
  — no `/`, no empty paragraph. Its 图片 row opens the picker and writes
  nothing, so dismissing that picker leaves the blocks, their types, their words
  and the stored record exactly as they were (the draft's own timestamp
  included, so the claim is "not written" rather than "not written yet"), with
  the focus back in the canvas; a file chosen there puts the image above the
  named block (the draft's outline reads h1, image, paragraph, paragraph) with
  the node's own `src` and width. After a dismissal the next image
  from 插入图片 lands at the caret, but that half proves the button's own reset
  rather than the dismissal: `image-insert.tsx` clears the destination when the
  toolbar's own button is pressed. The case that proves the dismissal spent the
  position is the input reopened on its own — a keyboard activates the hidden
  input directly, no request of ours runs, and the image still lands at the
  caret; take the `cancel` listener away and that case reddens with the picture
  above the block the dismissed row named.
- ▣ 代码语言 appears only when the handle names a code block: the row reads the
  node's own attribute (代码语言：无 when there is none, 代码语言：ts after the
  field), opens one label, one input prefilled from that value and one 应用, and
  the trimmed value survives a reload with the draft and is carried by both
  exports — the Markdown fence's info string and the HTML `class="language-ts"`;
  the HTML file imports back with the language on the same block. An empty field
  clears it, so the fence has no info string and the `code` no class. A
  paragraph and an image carry no 代码语言 row.
- ▣ 转换为 opens a second `role="menu"` named 转换为 with the twelve conversion
  commands in the table's order (正文, 标题 1–6, the three lists, 引用, 代码块);
  each row is pressed at its coordinates and the block the handle names becomes
  that construct (the caret stays in another block throughout), the menus close
  and the caret is back in the canvas. The arrow keys reach and open 转换为 and
  move through its rows; Escape closes the submenu back into 转换为 and
  leaves 块操作 open, and a second Escape closes 块操作 to the handle. At
  390×844 both menus are open, every row of both is scrolled into view and
  measured inside the viewport, the bottom row is pressed at its coordinates,
  and the page gains no horizontal scrollbar.
- ▣ A pointer drag from 块手柄 reorders the document, one 撤销 restores the
  order, the source block is marked while the drag lasts, the drop line is drawn
  at the boundary and follows the document when the page scrolls under a still
  pointer, and Escape mid-drag changes nothing. A press that moves less than 4px
  opens the menu instead of dragging.
- ▣ A real Tab walk reaches 块手柄, Enter and Space each open the menu with its
  first enabled row focused, and Escape closes it. The rail's geometry — both
  buttons 44×44, clear of the block's text, inside the viewport — is the
  hit-area instrument's `block-handle-clearance`.
- ▣ 高亮 toggles from the selection toolbar at its coordinates, reads back as
  `aria-pressed`, draws a `<mark>` in the canvas, and a reload brings the mark
  back from the draft.
- ▣ 对齐's submenu — opened from 块操作's row at its coordinates, since #249 —
  marks the value the named block carries with `aria-current` on that row and
  only it, each value sets the block's computed alignment, choosing 左 leaves no
  style, one 撤销 takes the alignment back without the words, and headings 1–6
  take the attribute too.
- ▣ The two submenus carry the row counts their rule claims — three
  in 对齐 and 转换为's twelve counted where that submenu opens — the first
  enabled row takes the focus on open, the arrows walk the rows, and each close
  puts the focus where the rule says: a commit in the canvas, an outside press
  where the visitor pressed, Escape back on the surface that was closed. 对齐's
  case runs through the handle, because that is where it lives.
- ▣ 对齐's three rows are measured at the floor by the same reading that
  measures转换为's twelve, and the two submenus draw into one column — the
  hit-area instrument's `block-submenus`.
- ▣ A heading typed as `####`, and a paragraph converted through 转换为, have
  their level marked by `aria-current` on the conversion row in force (#251
  retired the 块类型 trigger that used to name it).
- ▣ An aligned H4, H5 and H6 export as `<h4 style="text-align: center">` and
  their own level, Markdown keeps the six markers and drops the layout, and
  importing the HTML file back draws the alignment at every level.
- ▣ Alignment is offered by neither the slash menu (a body paragraph's fifteen
  block commands) nor 转换为 (the twelve conversion rows).
- ▣ The Markdown export writes `<mark>` and drops the alignment; the HTML export
  writes `<mark>`, the stylesheet's `mark` rule and
  `style="text-align: center"`, and importing that file back draws both.
- ▣ At 390px the file menu still opens and every row in it is there. The row
  fits its column without sideways scrolling (the page's overflow is the
  hit-area instrument's `horizontal-overflow` claim), and the middle scroll
  region with its `toolbar-scroll-end` claim retired in #251.
- ▣ Typing and pausing writes the one record and reports 已保存到本机; the
  record carries schema version 1, a numeric timestamp and the typed document.
- ▣ A reload in the same browser context restores the title, the body and the
  bold run exactly, with no dialog asking whether to open the draft.
- ▣ Hiding the page before the 800ms window closes writes immediately: the
  status read in the same step is 未保存, and 已保存到本机 follows from the
  flush.
- ▣ 清空 empties the canvas, removes the record (not an empty one), and a reload
  finds both the canvas and the store empty.
- ▣ A refused write shows 保存失败，草稿还在页面上。, the 重试 control is
  visible, and pressing it at its coordinates writes the document that failed.
- ▣ The file menu downloads both formats: the Markdown file is the document as
  GFM, the HTML file is a complete document with its title in `<title>` and an
  embedded stylesheet, and each file's name is the sanitised title, today's date
  and the format's extension.
- ▣ A document with no title exports as `文档-YYYY-MM-DD.md` and
  `文档-YYYY-MM-DD.html`, and the HTML file's `<title>` is 无标题.
- ▣ 导入 a Markdown file through the file menu produces the fixture's headings,
  paragraph and its marks, nested bulleted and ordered lists, checked and
  unchecked task items, quote, fenced code with its language, link and rule; the
  imported document is editable, and exporting it again carries the added words.
- ▣ 导入 an HTML file produces the same blocks, and its `<head>`, stylesheet and
  script do not survive: the script's global is undefined, and the canvas holds
  no `<script>`, `<style>` or `<title>`.
- ▣ A non-empty draft asks 替换当前文档？ before the import; 取消 leaves the
  title and the body exactly as typed, and 替换 replaces them.
- ▣ Pasted HTML is sanitised by the editor's own paste path: a pasted `<script>`
  does not run and does not reach the document, while the pasted words and their
  marks do.
- ▣ The Tool has a homepage card linking to its route and an entry in
  `/sitemap.xml`.
- ▣ Typing, formatting, saving, exporting both formats and importing a file
  reaches nothing off this origin, prints no console error or warning, and
  raises no uncaught error (`apps/web/e2e/no-outbound-requests.spec.ts`).

`pnpm test` covers the pure layers. The command table: ids are unique, every
command has a label and keywords, `commandsInGroup` keeps the table's order,
`filterCommands` matches by keyword and returns the table's order, an empty
query returns the whole table, and `slashCommands` offers exactly the fifteen
block commands — filtering by the same keywords and never reaching a mark, the
link, an alignment or a whole-document command. **The vertical scope (#299) is
its own suite**: a top-level paragraph, a body heading, a list item's first
paragraph, and a quote's or a cell's paragraph or heading open the menu, while
the document's title heading, a code block and every other block keep the slash
as text. The title is the first top-level heading, so it can follow a leading
paragraph; the gate pins that non-zero-index state. The three heading rows 4–6
are pinned by id, group and order, by `commandsInGroup("block")` returning
seven, by `slashCommands("")` returning fifteen and by the level-to-row mapping
the trigger and the block menu share. **The table's data is all a unit test can
hold**: applying a command is a TipTap chain, and TipTap needs a DOM the Node
tier does not have, so "the command in force produces this document" is the
gate's claim (see `rules.md`). The conversion predicate: `convertsBlock` is true
on exactly the twelve rows the ticket names and `conversionCommands()` returns
them in the table's order, while the marks, the link, the image, the table, the
rule, the three alignments and the two history commands are all refused;
`commandsInGroup("block")` still returns the seven block rows and the slash menu
still fifteen. Alignment's model: the two node types, the three values, the one
canonical HTML form — left and anything outside the model answer no style, and
both writers read it from there — and the scope constant admitting all six
heading levels. The save machine: dirty → saving → saved, failure and retry, the
hidden-page flush, a change during a write, a completion for an older revision,
a debounce with no window to close, 清空 as a newer operation, and the 800ms
constant. The copy: the four save sentences, the retry label, the two disabled
history reasons, the three disabled block reasons, the clipboard refusal, the
menus' sentences and the banned punctuation. The block handle: the menu's six
operations, its three names (块手柄, 块操作, 转换为) and its fourth (对齐), the
row plan for a paragraph, an image, a table, a rule and a code block — six
operations, the hairline, then the submenu rows (转换为 wherever the block can
become another, 对齐for the two types that carry the attribute, before the
node's own rows), the node row each type carries (including 代码语言's
value-in-force words), and the three end rows' disabled state
(上移, 下移 and 拷贝文字 with no words) — 对齐's three rows with the value in
force marked, the 4px drag threshold, the 44px control and the 92px rail (two
controls and their 4px gap), the drop boundary at each block's midpoint (first,
last, between, and an empty document), the move's index after the source is
taken out (including the case where removing it shifts the target), the block
under a pointer, the drop line's y, the two homes and their 952px crossing, and
the placement at 390, 768, 856 and 1440px, the pair clamped together at either
viewport edge, and the text measure it must not reach. The code block's
language: the submitted field's one rule — a trimmed value, and the empty or
non-string value clearing the attribute — the row's words (代码语言：<当前>
and 代码语言：无), the node attribute both writers read, and that both writers
carry the trimmed value and write neither an info string nor a `class` once it
is cleared. The record: the schema version, the timestamp and the ProseMirror
document, with malformed values refused. The Markdown writer: headings, both
kinds of list and their nesting, task items and their checked state, quotes,
fenced code with its language and backtick growth, rules, every mark with
underline and highlight as inline HTML, links, hard breaks, escaping, an image
as `![alt](data:…)` with its width dropped, a GFM pipe table with its header row
and its pipe-escaping, a highlight inside a bold run and inside a cell, an
alignment dropped with its block kept, and the empty document's empty string.
The standalone-HTML writer: doctype, charset, title, embedded stylesheet, every
block and mark, a `mark` rule in both schemes, an alignment as a style with left
as the absence of one, that style written on a heading 4–6 as well, escaping,
both fallbacks, and an image that carries its width and a semantic table. The
filename rule: title, date padding, invalid characters, the 40-character cap and
the empty-title fallback, and the image's own name: its alt text (or 图片), the
day, and the extension the `data:` URL's type names. The document's title and
emptiness: the first heading wins, and the import's question counts text and a
rule but not empty blocks or whitespace. The import format rule: the two
extensions, the extension beating the content, the content sniff and the
Markdown fallback. The Markdown reader: the writer's constructs read back,
nested lists and task items, hard and soft breaks, the export's `<u>` underline
and `<mark>` highlight, an alignment read as its absence, escapes, unknown
syntax kept as text, and no throw on malformed input. The HTML sanitiser: kept
blocks, head and scripts dropped, unsafe links unwrapped, the export's task list
read back into the editor's markup, a kept `<mark>`, a `text-align` read from a
p or an h1–h6 and re-emitted in its one canonical form, entity round-tripping,
and no throw on malformed markup. The one structural claim a unit test cannot
make, that every id has an executor, is the typed executor map in
`editor/execute.ts`: `tsc` is what holds it.

Still by hand: opening the page in both colour schemes and reading the row and
the floating row, the pressed state, the highlight's fill and the ink on
it, 对齐's row in force, the save status in all four states, the slash menu, the
import confirmation, the canvas and its placeholders against the palette; typing
Chinese through a real IME, which a Playwright keyboard does not simulate (the
gate types characters, not composition events) — both into a paragraph and after
a `/`; whether the slash menu follows the caret when the page scrolls while it
is open, and whether it opens where a person expects on a phone keyboard;
whether a screen reader announces the two placeholders, the row's name
(编辑器工具栏), each control's state, the save status's changes, the slash
menu's role and highlighted row, the import confirmation's title and buttons,
and the second toolbar as 选中文本的格式 rather than as a duplicate of the
first; focus order through the row, the popovers and the confirmation; the
canvas's line becoming ink while the editing surface holds the focus; the draft
surviving a real tab close rather than a Playwright reload; a browser that
refuses the write for quota rather than the gate's injected refusal; and the
whole page at 360, 375, 390, 768 and 1024 px still reading as a page whose
canvas keeps its measure (the overflow, the row's width and the slash menu's
rows, the hit areas, the selection row's clearance, the image panel's clearance
and the pinned row's position and caret line are printed by the hit-area
instrument, which a person reads rather than re-measures); and the pinned row
with a real phone's momentum scrolling and a real IME's caret, where the browser
rather than a CDP input event is what decides where the caret's line lands.

The manual QA checklist — every item the gate asserts and every item a person
still checks — is in [`qa-checklist.md`](./qa-checklist.md).
