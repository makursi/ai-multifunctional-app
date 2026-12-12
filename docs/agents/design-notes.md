# Design notes

The design tree a session settled, written down so the next session does not
re-derive it. One section per tree: the question, the branches that are settled,
the branches still open, and the branches that were rejected with the reason
they were rejected. A note is a record of a decision, not a spec — the spec is
the GitHub issue the tree produced.

Conventions: dates are absolute. "Rejected" branches are the ones a future
reader would otherwise propose again.

## Index

The interface areas by their own terms, and the tree that settled each. Grep the
area here, then read the tree it names from its heading below. Every tree is
named once; a row that names two trees is an area both settled.

| 界面区域                                                   | 定下它的树                                       |
| ---------------------------------------------------------- | ------------------------------------------------ |
| 选中工具栏 / 浮动工具栏（「转换为」、节点选区与量具读数）  | `V7`, `a node selection's only surface`          |
| 编辑器工具栏 / 吸顶行 / 浮动层（斜杠菜单的两组）           | `V5`                                             |
| 命令表 / 草稿与保存                                        | `Rich Text Editor`                               |
| 块手柄与块菜单 / 高亮 / 对齐（含选中工具栏的横向滚动）     | `V3`                                             |
| 块操作与转换为（六个动作、标题级别、代码语言）             | `V4`                                             |
| 斜杠菜单（cap、滚动与量具的 `slash-menu-box`）/ 块手柄横排 | `V6`, `V8`                                       |
| 菜单面与 registry 组件                                     | `The editor's menus against the shadcn registry` |
| 图片、表格与图片面板                                       | `V2`                                             |
| 图像上传 / 上传块（读取路由）                              | `Image upload`                                   |
| 封面与图片资源                                             | `Image assets`, `Asset processing`               |
| 图片转 PDF / 页面尺寸行（原始尺寸与结果行）                | `Image to PDF`                                   |
| 量具的知识（注释、skill 与清单）                           | `The instruments' knowledge`                     |
| 注释的规则（一句机制、知识的归处、指针可解析）             | `One mechanism per comment`                      |

---

# Image to PDF — is the toolbox gaining a third Tool, and in what shape (2026-11-14)

## The question

The owner wants an `image-to-pdf` Tool. The input was a product document
(outside the repo, `2026-11-14 产品文档.md`) proposing a four-region single page
— upload, image list, PDF settings, result — with page size (A4 / A3 / Letter /
original), orientation, margins, fit-to-page vs fill-page as P0, custom filename
as P0, rotation as P1, and compression / HEIC / GIF / long-image pagination as
P2, against limits of 20 images, 20 MB each, 100 MB total.

The tree settled over four rounds the same day. The spec it produced is issue
**#191**; the decisions below are what that spec has to satisfy.

## Settled branches

1. **The Tool exists, and its output surface is one axis.** Page size only: A4
   (default), Letter, or 原始尺寸. No orientation control, no margin control, no
   fill-page. Orientation follows each page's own image, so a mixed document is
   legal and nobody is asked a question the image already answers.
2. **原始尺寸 is 96 dpi** (1 px = 0.75 pt), the conversion that makes "the size
   of the image" mean what a visitor expects on screen. A control-line explains
   the two words, because "original size" reads as paper to some and pixels to
   others.
3. **One page holds one image.** N images produce N pages; page order equals
   list order. Imposition (several images on one page) is a different
   capability, not a switch.
4. **The list row is a page, not a thumbnail.** Its box is drawn from the same
   pure geometry function the PDF writer uses, so the preview cannot disagree
   with the download, and the geometry is unit-testable instead of
   pixel-compared in the gate.
5. **Five regions, and the action row is pinned.** ToolPage header, input region
   (a full drop zone while empty, one "continue adding" line once files exist),
   the page list, the page-size row, the result row. The result row stays on
   screen while the list scrolls.
6. **The page-size row is a single-select** built on the vendored toggle group,
   each item carrying the hit-area class itself; selected state is expressed
   without colour, because the site's only colour semantics is error.
7. **The PDF is written by this repository.** No runtime PDF dependency: PDF
   1.7, classic xref table, no object streams, a binary comment line, exact
   `/Length` per stream. About 280 lines plus its structural tests, in the same
   tradition as the hand-written BMP encoder.
8. **JPEG goes through unchanged.** Original bytes as a `DCTDecode` stream; all
   eight EXIF orientations are expressed as a content-stream matrix, so a phone
   photo neither lies down nor loses a generation.
9. **Progressive (SOF2) and CMYK/YCCK JPEGs leave the passthrough path** and are
   decoded by the browser, then written as raw samples — never re-encoded as
   JPEG, which would be a loss on top of a loss.
10. **PNG and WebP are decoded by the browser and flattened onto white**,
    written as raw RGB through `FlateDecode`. The PNG-predictor passthrough that
    would keep the original bytes is deliberately not used (see rejected
    branches).
11. **One dedicated Worker builds the whole PDF.** One message in, one PDF out,
    one progress message per finished page; cancel terminates the Worker and
    replaces it. Progress and cancel are load-bearing, not decoration: a page of
    non-JPEG images costs a browser decode plus a deflate each.
12. **Ordering is drag with a keyboard path** (drag-and-drop toolkit, pointer
    and keyboard sensors). Each row's handle is a real button, carries the
    hit-area class itself, and uses one accessible name across rows so the
    instrument can declare it once.
13. **Limits: 20 images, 20 MB each, 100 MB total, 40 M pixels each.** The image
    count is also a page count, which is what makes it meaningful here; the
    total matches the existing tool's single number; the pixel cap bounds one
    decode, which bytes alone cannot.
14. **Three formats, one refusal sentence.** JPEG, PNG and WebP are accepted by
    byte sniffing (no `accept` attribute); everything else — AVIF, BMP, HEIC,
    GIF — is refused with the same sentence, because a list of refused formats
    expires.
15. **The file names itself** `图片-YYYY-MM-DD.pdf`. No filename input.
16. **Any change invalidates the result.** Changing the page size or touching
    the list clears the download and re-arms the button: downloading a file that
    does not match the preview is the worst failure this page can produce.
17. **Nothing is extracted into a Package.** The new Tool writes its own pure
    core and its own thumbnail hook; the second consumer is a signal that a
    Package is worth having, and it is its own pull request, made once the
    second shape is known rather than guessed.
18. **The gate parses the download with a library the site does not ship** — the
    PDF library goes in as a dev dependency, so production bytes stay ours and
    the gate checks us against a second implementation.
19. **The vendored toggle group's radio roles were enough for a single choice.**
    It renders `role="radiogroup"` with `role="radio"` items carrying
    `aria-checked`; the gate asserts that the arrow keys change the choice and
    the checked state. The hand-rolled radiogroup was the fallback if
    pressed-state wording did not read as one choice, and it was not needed. A
    real screen reader remains a manual checklist item, not an open design
    question.
20. **The pinned-row claim's injected style is written, not deferred.** The
    falsification run injects `position: static` on `[data-slot="pdf-result"]`
    at 390×900, and the claim has been watched go red.
21. **The cover arrived after the Tool did.** The spec's out-of-scope list said
    no cover shipped and none was invented; on 2026-11-14 the owner supplied an
    illustration of the site's mark character, cropped here to 4:3 at 1440×1080.
    It joins the recorded exception class: it keeps its own colour, is not
    desaturated, and is not re-licensed by the repository
    (`apps/web/docs/design/assets.md`).

## Open branches

- **The 40 M pixel number** is reasoned, not measured. It becomes a real number
  the first time someone feeds a 40 MP image through the page on a phone.
- **The iOS canvas area ceiling** (roughly 16.7 M pixels) is a known risk
  recorded in the Tool's own rules, not defended by a cap, because capping to it
  would refuse images that desktop handles fine. If a mobile blank page shows
  up, this is the first suspect.

## Rejected branches, and why

- **The full settings panel from the product document** (size + orientation +
  margin + fit/fill). It is the shape the site's one tool-scoped ADR on output
  surfaces already got away from, and only one of its four axes answers a
  question the image does not already answer.
- **Fill-the-page as a second layout.** Cropping pixels is destructive and
  invisible in the result; a visitor whose photo lost an edge would not know
  why.
- **A4 as one of four paper sizes including A3.** A3 nearly doubles the pixel
  need per page for a use this site has no evidence of; it returns when someone
  asks.
- **Imposition / several images per page.** A different capability; it would
  muddy the three words ordering already has to keep apart.
- **Paste from clipboard.** Desktop-only path for a photo tool, deferred with a
  reason rather than dropped silently.
- **A custom filename input.** The cheapest control to add later, and the most
  expensive row to keep on 390px now.
- **`pdf-lib` as a runtime dependency.** Frozen upstream since 2021, 177 KB gzip
  of which most is font metrics never used, a known bundler fault through its
  pako dependency, and it still would not handle EXIF or WebP — leaving us
  owning the two hard parts anyway.
- **The maintained fork of that library.** Same embedders, same two gaps,
  twenty-six megabytes unpacked.
- **`pdfkit`**, the one library that rotates JPEGs by EXIF itself.
  Node-flavoured entry, ten megabytes unpacked, and a streaming API to contort
  around a one-image-per-page document.
- **PNG predictor passthrough** (reusing the PNG's own compressed stream as the
  image stream). Legal per the PDF specification and proven in one open-source
  reader, but the support in the browser's own PDF engine and in the desktop
  viewer on this machine could not be verified; unverified correctness is not
  worth a few hundred kilobytes.
- **A Worker pool**, like the image converter's. The document is one output
  stream, so the work is sequential; parallelising the deflate buys a few
  seconds for a protocol nobody reads.
- **Main-thread generation with a spinner.** Half a minute of frozen page,
  cancel included.
- **Unique accessible names per drag handle** ("page 3 handle"). The instrument
  declares controls by name and would have nothing to declare.
- **A main action whose name changes with state** ("choose images" vs "add
  more"). Whichever name the instrument declared, the other state would fail.
- **A hand-rolled radiogroup for a three-way choice** while the component layer
  already has one that does it.
- **Accepting whatever the browser can decode** (AVIF, the first frame of a
  GIF). It turns "what this site supports" into a fact about the visitor's
  decoder.
- **A sticky-row threshold without a claim.** A threshold nobody runs is not a
  check; the alternative was dropping the pinned row entirely, and the row earns
  its 64 pixels.
- **Reopening the "no output settings" ADR.** It binds one tool and says so;
  this Tool's larger surface is its own decision, recorded in its own rules
  file, not an exception carved into someone else's.

---

# Image assets — which ones are unused, and where a source of record lives (2026-11-14)

## The question

The owner asked for the site's images to be "处理": first delete the ones
nothing uses, then move or create directories so the rest are managed. Stated
that way the tree was assumed to be untidy; the inventory said otherwise. Three
of that day's facts decided the rest:

- **Every tracked image is wired.** `SiteHeader` reads `/brand/makursi.png`; the
  Next icon convention reads `icon1.png`, `icon2.png` and `apple-icon.png` out
  of `src/app`; each of the three `meta.cover` fields names its cover;
  `apps/web/assets/brand/makursi.png` is the master the exports come from.
  Nothing under `public/`, `src/app/` or `assets/brand/` is dead.
- **The only unused files were in `assets/inbox/`, which is gitignored**
  (`.gitignore`, "a drop box, only its README is tracked"), so deleting them
  there is irreversible. Measured by SHA-256 and size: `cover-anime.jpg` is
  byte-identical to both `微信图片_20260917102852_91_6.jpg` and the shipped
  `public/tools/image-converter/cover.jpg` (`415c740f78a4…`);
  `cover-anime-warm.jpg` is the 660×495 desaturated variant the design rules
  rejected; `cover-from-tool.jpg` is a 2640×1980 screenshot of the Image
  Converter page, never wired, and superseded by that Tool's illustration cover.
- **One inbox file is the only copy of something shipped.** `image-to-pdf.webp`
  (1920×1080) is the source the 1440×1080 cover was cropped from; the export
  cannot be un-cropped.

## Settled branches

1. **"Unused" means no wiring anywhere _and_ not the source of record for
   something wired.** Under that definition the deletion set is three files, all
   inside the drop box. `.next/cache/images/` is build output, not an asset.
2. **The three are deleted**: the byte-identical copy, the rejected tonal
   variant, and the unused screenshot. `cover-from-tool.jpg` is the only
   judgement call; it is unused and the Tool it depicts already has a cover, and
   the drop box is not an archive.
3. **Sources of record enter git**, at
   `apps/web/assets/tools/<slug>/cover.<ext>`. The two are
   `image-converter/cover.jpg` (byte-identical to the export — the cover was
   never re-encoded) and `image-to-pdf/cover.webp` (the export is the 4:3 crop
   of it).
4. **Order is data safety, not style**: commit the sources before deleting
   anything. Deletions of gitignored files leave no diff, which is exactly why a
   deletion must never be the step that makes something unrecoverable.
5. **`assets/` mirrors `public/` by the ownership rule.**
   `assets/brand/makursi.png` ↔ `public/brand/makursi.png` already held;
   `assets/tools/<slug>/` completes the shape. The master does not move, so no
   citation changes.
6. **A source is named after its export, keeping its own extension**:
   `cover.webp` beside `cover.jpg` says "converted", and two identical names say
   "not". The WeChat timestamp filename is gone; provenance is a row in
   `apps/web/docs/design/assets.md`.
7. **`assets/inbox/` stays the drop box** and stays gitignored, emptied to its
   README once the sources moved. It is a staging area; it was never the record.
8. **`ToolMeta.cover` stays a `public/` path string.** The ownership rule does
   not reach the covers yet.
9. **The icons stay in `src/app`.** The file convention is Next's interface;
   `icon2.png`'s byte-identical twin in `public/brand/` is the doubled export it
   requires.
10. **Two assertions are added**, in
    `apps/web/src/lib/__tests__/public-assets.test.ts`: every file under
    `public/` appears as a URL somewhere the App is described, and every
    declared `cover` resolves to a file that exists (until now only the path's
    _shape_ was checked, so a typo would render an empty frame and pass).
11. **Documentation counts as a reference.** `assets.md`'s table is where these
    files are registered; the assertion's job is to catch the file nothing
    mentions at all.
12. **No ADR and no spec issue.** The change touches no contract and adds no new
    decision worth re-litigating; the two commits are a cleanup plus its check.

## Open branches

- **`cover-generator` has no source of record.** Its shipped cover is a
  1920×1080 16:9 frame whose 4:3 1320×990 replacement is still described as
  better in `meta.ts`; nothing was ever kept on disk. If that source arrives it
  lands at `assets/tools/cover-generator/cover.<ext>`.
- **How far the "referenced" assertion reaches** — today `public/`, later
  possibly `src/app`'s icons and a growing `assets/`.
- **Whether the image-to-pdf cover should be re-cropped** from the committed
  source. Nothing asks for it yet.

## Rejected branches, and why

- **Deleting the inbox wholesale, sources included.** It is the one place a
  deletion cannot be undone; the site would lose the only 1920×1080 copy of a
  cover in use.
- **Moving covers into `src/tools/<slug>/` as static imports.** It would make
  the ownership rule cover artwork too, but it changes `ToolMeta.cover`'s type
  and the registry test's contract for a prettier path — an ADR-level change,
  and its own pull request.
- **Dropping the Next icon convention for `metadata.icons`** so every image
  lives in one tree. Hand-written `sizes`/`rel` against the convention's
  automatic `<head>`, bought for tidiness.
- **`assets/sources/<slug>.<ext>`, flat.** Fewer directories, but the source
  stops corresponding to its export by position; the mirror costs one level and
  answers "does this have a source?" in one hop.
- **Keeping the original filenames** (`微信图片_20260917102852_91_6.jpg`). The
  name would record where a file came from and nothing about what it is.
- **Scanning only `src/` for references** and treating docs as non-references.
  `assets.md` is the register; a file mentioned nowhere at all is the orphan
  worth failing on.
- **A generated manifest** listing each asset and its wiring. A second place to
  update, and one that goes stale silently.

---

# Rich Text Editor — does the toolbox gain a writing Tool, and in what shape (2026-11-27)

## The question

The owner wants a new Tool whose product document
(`nuxt-editor-product-spec-simplified.md`, outside the repo) describes a modular
rich-text editor written against the Nuxt Editor Template, with no AI features.
This site is Next.js + React, has no server, no accounts and a CSP that forbids
any request after load, so the document's host responsibilities (identity,
permissions, persistence, image storage) have no host here. The tree settled the
same day over four rounds. Its spec is #205; the slices it produced are
#206–#212.

## Settled branches

1. **It is a Tool, bounded like one.** One local draft at a time, no document
   list, no accounts, no host API; the draft lives in this browser and the
   deliverable is an exported file. The editor is a self-contained component by
   design (props in, events out), but it is not extracted to a package: the page
   is the only consumer.
2. **React + TipTap in this repo.** The product document's Nuxt 4 / Vue 3 / Nuxt
   UI table describes the reference product, not this site. The site's own layer
   carries the UI; TipTap carries the document model.
3. **The slug is `rich-text-editor`, the title 「富文本编辑器」.** The reference
   product's name is not usable: it names its framework.
4. **V1 is the writing core**, plus links, autosave and import/export. Images,
   tables, the emoji picker and the block drag menu are V1.1; Mention is never
   built, because the product document's own clause drops it when no host
   supplies data.
5. **The page keeps the shared Tool shell**, and the editor adds one pinned
   toolbar row: undo/redo, a block-type menu, the inline marks, the lists, the
   insert actions, and at the right end the save status and a file menu. The
   document title is the canvas's first line; there is no second title input.
6. **ProseMirror JSON is the canonical document.** Markdown and HTML are derived
   on export and parsed back on import; the draft is private to the editor and
   need not be portable.
7. **The draft lives in IndexedDB**, one record under one key. Save is debounced
   800ms and flushed when the page becomes hidden; the states
   are 未保存, 保存中, 已保存到本机 and 保存失败 with a retry, and the product
   document's 正在编辑 is a resting state rather than a status.
8. **Restore is silent**; 清空 sits in the file menu.
9. **Markdown export is GFM**, with underline written as inline HTML (the one
   construct GFM has no form for), task lists as `- [ ]`, and fenced code
   carrying its language. HTML export is a complete document with an embedded
   stylesheet.
10. **The filename is derived, never asked for**: the sanitised title plus
    today's date, falling back to `文档-YYYY-MM-DD`. The title part is capped at
    **40 characters** — a settled number from the session, not a value the
    implementation was left to choose: long enough for a real title, short
    enough that the name stays one a filesystem accepts. The cap is on the
    title, so the date and the extension are never the part that gets cut.
11. **Import replaces the draft after a confirmation** when the draft is not
    empty; pasted HTML goes through the editor's own sanitising paste.
12. **One command table feeds both the toolbar and the slash menu**, so the two
    cannot disagree.
13. **The component's surface is `initialContent` and `onChange` only.** The
    product document's ten host configuration items wait for a real host; the
    repo's rule against fields for later applies.
14. **The TipTap tree is the one dependency expansion**, at V1's minimum, with
    literal versions rather than the catalog.
15. **No document size limit.** The browser's quota is the only boundary, and
    its refusal is the failure state.
16. **No new test seam.** The pure core carries the logic in Vitest, the page
    carries behaviour in the gate, and the instruments carry the two drawing
    claims.

## Open branches

- **The instruments' reach into the file menu.** Its items exist only while the
  menu is open; the hit-area instrument may need a small hook beside `convert`,
  or the menu items stay the gate's. The ticket that lands the menu decides.
- **The 720px reading measure** is a design number chosen from the product
  document's "suitable for long-form reading", not measured against this site's
  960px column yet.
- **The TipTap extension set** is V1's minimum; V1.1's images and tables will
  add extensions, and that is when the dependency list is revisited.

## Rejected branches, and why

- **A separate Nuxt app (or a second deployable).** ADR-0001 settles one site;
  the product document's stack is a fact about its reference product.
- **The full PRD V1.0 in one slice.** Images have no upload service here, tables
  need their own insert and row/column surfaces, and an emoji picker needs a
  self-hosted dataset. Each is its own decision, not a checkbox.
- **Mention.** No host supplies the data, and the product document says not to
  enable it without one.
- **localStorage for the draft.** It makes 保存中 a lie and cannot hold V1.1's
  images.
- **HTML or Markdown as the canonical document.** HTML makes every load a
  re-parse of user HTML; Markdown cannot express underline or task state.
- **A full top operation bar** (title, save, undo/redo, import/export, more)
  above the toolbar. On 390px it is two or three rows of chrome over the writing
  surface.
- **A second title input** beside the canvas. The title is content; one place to
  type it means one answer to "what is the exported title".
- **A host configuration object now.** It would be an API for a consumer that
  does not exist.
- **Extracting the editor to a package now.** The second-consumer threshold is
  the repo's rule, and the page is the first consumer.
- **A document size cap.** A number picked without evidence would refuse
  ordinary long documents; the quota refusal is the real boundary.

---

# Rich Text Editor V2 — images and tables (2026-11-27)

## The question

V1 landed (#205, slices #206–#212, merged to main), and #214 lists what the
product document still lacks. The owner asked for V2. Three rounds settled the
scope and the mechanics: images and tables are this slice, Emoji is cut, and the
block menu waits for V3.

## Settled branches

1. **V2 is images and tables.** They share one acceptance line ("the document
   can hold something that is not text"), and both change the two writers and
   the two parsers, so splitting them would edit the same code twice.
2. **Emoji is cut** (owner decision, 2026-11-27). The OS/IME emoji panel already
   inserts characters into the document; an in-app dataset and picker buys only
   "searchable", and the dataset must be self-hosted.
3. **The block menu is V3**, and then only the handle and moving, not "block
   settings". The slash menu already converts block types.
4. **An image is a data URL inside the document JSON.** The draft record is the
   image store: one truth, synchronous export, undo/redo works, and 清空 deletes
   one record. The cost is that every debounced save clones the bytes again,
   which the limits in 5 bound.
5. **Admission is a rule set, not a progress bar.** JPEG/PNG/WebP up to 5 MB
   each, GIF up to 2 MB (the owner's addition), at most 10 images and 40 MB
   total per document; the type is sniffed, the size is read before the file,
   and four refusals live in the pure copy layer.
6. **Tables are `@tiptap/extension-table` plus two UI surfaces**: a grid picker
   (1–10 × 1–10) in the insert group, and, while the caret is inside a table,
   the same trigger becomes a 表格 menu with add row above/below, add column
   before/after, delete row, delete column, delete table. No merged cells, no
   formulas, no column widths, no cell styling.
7. **Images arrive three ways** — the insert-group button (a file input), drag
   onto the canvas, paste from the clipboard — and all three go through the same
   admission. Selecting an image shows 替换 / 替代文本 / 删除 and width presets
   25/50/75/100 %.
8. **No free drag-to-resize.** Pointer math plus a touch fallback is the control
   class this repo's instrument has already caught shrinking below its hit area;
   presets are the accessible, testable equivalent.
9. **Export inlines.** Markdown writes `![alt](data:…)` and GFM pipe tables with
   the first row as the header; HTML writes `<img src="data:…">` and `<table>`.
   Dropping images from Markdown was rejected: it is silent loss, and "some
   renderers strip data URIs" is the renderer's call.
10. **Import accepts data: images only.** GFM pipe tables and HTML tables are
    learned; a remote image is dropped and its alt text remains as text, because
    the CSP cannot draw it and a broken image is not content.
11. **The draft record keeps `version: 1`.** The record's shape does not change;
    only the node types inside the JSON grow, and that is the TipTap schema's
    concern. A bump is for a shape change — a new field, or JSON plus blobs —
    which 4 removed.
12. **Two new packages, no new seam.** `@tiptap/extension-image` and
    `@tiptap/extension-table` at 3.35; the pure core carries admission, both
    writers and both parsers, the gate carries behaviour, the instruments carry
    hit areas and anchors.

## Open branches

- The grid picker's exact interaction (hover to size vs click each cell), and
  where the table menu anchors.
- Where the refusal sentence is shown on the page (an inline line under the
  toolbar vs beside the canvas), and whether it needs a dismiss.
- The image and table fixtures in the gate: images built in a separate page (the
  Gotchas rule), and a fixture that really exceeds a limit for each refusal.
- Whether the image panel needs "open in a new tab" for inspecting a large
  image.

## Rejected branches, and why

- **Blob in IndexedDB plus an id on the node.** It buys write performance with
  an ownership problem: deleted or replaced images leave orphan blobs, and a GC
  that could collect one an undo resurrects is exactly the state this Tool
  refuses elsewhere.
- **Image-by-URL only.** The CSP's `img-src 'self'` blocks every off-origin
  image, so a URL can only be a data URL anyway.
- **An in-app Emoji picker.** The OS/IME panel covers insertion; the dataset
  would be a self-hosted megabyte for a capability the platform already has.
- **Free drag-to-resize.** See 8.
- **Dropping images from the Markdown export.** Silent loss; the PRD asks for
  format fidelity with a documented degradation, not deletion.
- **Bumping the draft version for new node types.** The record's shape is
  unchanged; the version guards the record, not the schema.
- **Accepting remote images on import.** They cannot render, and keeping them is
  keeping a broken image.
- **Merged cells, formulas, column widths.** The product document's own "basic
  tables only".
- **A second store, a second record type, or a documents list.** One draft
  remains the model.

---

# Asset processing — should cover work be scripted, and how is the frame proven (2026-11-28)

## The question

The Rich Text Editor's cover was cropped with a one-off PowerShell + GDI+
command whose crop box was computed by hand, on one platform, and then lost; the
rules that make a cover a cover were prose, and no check could tell a correct
cover from a 100×100 thumbnail. The owner asked for the processing to become a
reusable script and for the workflow to absorb it. One round of five questions
settled the shape. The spec is #222; the slices are #223 and #224.

## Settled branches

1. **A repository-level Python + Pillow script, invoked bare**
   (`python scripts/assets.py`); no package-manifest entry, no `pnpm` wrapper,
   no CI job.
2. **The `cover` contract**: slug, input, ratio (default 4:3), width (default
   1440, never upscaling), quality (default 88), a dry run, and a move flag.
3. **Geometry**: EXIF orientation applied, alpha flattened onto white, the
   largest centred box, refused if that box is under 1320×990.
4. **Two files**: the source of record at the mirror path, the served cover in
   `public/`; copy by default, `--move` consumes the drop box so the inbox has
   an executor.
5. **The rule lives in the assets register; the Tool contract's cover row names
   the command**; the agent instructions get no third copy, because the routing
   table already points at the register.
6. **The frame is a test**: every declared cover, cropped to a centred 4:3 box,
   is at least 1320×990, read from the file's own header by a hand-written
   JPEG/PNG/WebP reader. The claim is "covers the box", not "is 4:3", so the
   16:9 Cover Generator cover — a recorded choice the card crops — passes.
7. **Icons are not scripted yet.** The rule is "asset transformations are
   scripted, one subcommand per operation"; `icons` waits for a brand change.

## Open branches

- Whether the 16:9 Cover Generator cover should eventually be recropped to 4:3
  rather than cropped by the card.
- The `icons` subcommand's shape, once a brand change makes it real.
- Whether the script should ever gain a "rebuild every cover and compare" mode.

## Rejected branches, and why

- **A `pnpm` wrapper.** A second invocation surface for a local command that
  never runs in CI.
- **A Python test runner.** A second test seam for one command; the Node
  assertion reads what the command produced.
- **Hand-computed crop boxes.** The arithmetic error class the script deletes.
- **GDI+ (the previous method).** Windows-only, and no EXIF handling.
- **`sharp` or `image-size` as a dependency.** The script already has Pillow,
  and the reader is 80 lines of header parsing.
- **An `icons` subcommand now.** An API for a brand change that has not
  happened.

---

# Rich Text Editor V3 — the block menu, highlight and alignment (2026-11-28)

## The question

V2 landed (#215, PR #221), and #214's checklist still lists three unbuilt items:
the block-level operation menu (§4.4), text colour or highlight (§4.2 and §4.5,
both marked optional in the document), and alignment (§4.2, which the document
itself defers to a later version). The owner asked to continue with the
checklist. One round of six questions settled the shape; the spec is #228, the
slices are #229 (block handle, block menu, drag) and #230 (highlight,
alignment).

## Settled branches

1. **Two slices, not one.** A is the block handle, its menu and drag-to-reorder;
   B is highlight and alignment. They touch the same two files (`toolbar.tsx`,
   `core/commands.ts`) but in different regions, and each is a complete path
   through the layers on its own.
2. **The block menu is a handle with four abilities.**
   上移, 下移, 删除 and 转换为 — the last rendering the command table's existing
   `block` group rather than a second list of block types. The two PRD
   directions left out are deliberate: 添加新内容块 is what Enter already does,
   and 块设置 has nothing to set, because an image's width and alt text are its
   own panel's.
3. **Free drag-to-reorder — the owner's choice, asked directly.** The question
   offered up/down-only (which is what the repo's "presets instead of free
   resize" precedent would suggest) and the owner took the drag. The
   menu's 上移/下移 stay as the keyboard path rather than as an alternative to
   the gesture.
4. **The drag is ours.** A pointer drag on the handle with a 4px click/drag
   threshold, a pure drop-boundary function over the blocks' vertical midpoints,
   and one transaction so one 撤销 undoes the move. No new package in slice A.
5. **The handle is one element, always in the DOM, never over text.** It sits in
   the page gutter beside the canvas when the gutter holds it (52px: the control
   plus 8px of clearance, reached at an 856px viewport), and inside a 52px left
   inset of the canvas below that — the text measure narrows rather than the
   handle covering a glyph. One pure placement function, two homes; on 390px the
   reserved strip does not shrink the handle into a 36px control.
6. **The block operations are a second executor map**, keyed by their own union
   and living in a pure module — the shape the table's seven operations already
   established — not rows of the command table, because they act on the block
   the handle names.
7. **Highlight is one mark, not a colour.** The mark means _highlighted_; the
   fill is a site token per scheme, so the document carries no colour, both
   exports cannot disagree about one, and Markdown's `<mark>` needs no
   attribute. A palette would have made the colour a document value and turned
   Markdown into a second, lossier degradation.
8. **Alignment is an attribute of paragraphs and headings 1–3**, left being its
   absence, chosen from one toolbar trigger that shows the value in force. Three
   44px buttons were rejected: the toolbar is already at its column's width, and
   a secondary formatting action does not get 132px of it.
9. **Markdown writes `<mark>`; Markdown drops alignment.** `<mark>` is
   underline's sibling, not a new precedent — the writer already owns exactly
   one inline-HTML construct for a mark GFM cannot express. Alignment is dropped
   the way the image width is dropped: a degradation of the format, recorded,
   with the words intact. The HTML export carries both, and both parsers learn
   both.
10. **Two new packages**, `@tiptap/extension-highlight` and
    `@tiptap/extension-text-align`, at the tree's 3.35 line.
11. **The highlight fill is a measured pair**, declared in the token module and
    walked by the token test in both schemes, so an unmeasured colour fails a
    test instead of shipping.
12. **No new test seam.** The pure core carries the writers, the parsers, the
    block arithmetic, the copy and the tokens; the gesture, the menu and the
    presses are the gate; the handle's geometry is the hit-area instrument.
13. **The selection toolbar scrolls at 360 and 375px — an amendment, not
    something the spec asked for.** The sixth mark made the row six marks plus
    the link: 375px of 44px controls, and the rule that the row stays inside the
    viewport with 8px on either side wants 391px, which neither 360 nor 375 can
    give. The row was not shrunk (44px is the site's floor), not wrapped (it
    would cover the words), and not allowed past the viewport's edge (that is
    the claim `selection-toolbar-clearance` reads). Instead its box is capped at
    `calc(100vw - 16px)` and scrolls sideways, the gesture the toolbar's middle
    already has. Measured in both widths on the #230 build: at 360px the box is
    `8..352`, at 390px `8..382`. A phone with the sixth control is therefore a
    row that scrolls, which is a layout decision this slice made; nothing in
    #228 or #230 asked for it. **This answers the open question the slice
    started with** — whether 高亮 belongs in the selection toolbar at 390px — in
    favour of keeping it there and giving the row the scroll container the
    toolbar's middle already had.

## Open branches

- Whether the handle should also appear on a block that a touch user has tapped,
  or whether the caret-block rule is enough on a phone. The spec takes the
  caret-block rule; a real device check may ask for more.
- Whether the drag should gain auto-scroll once long documents are real in this
  Tool; the slice deliberately stops at the blocks on screen.
- How the handle behaves on a table row or a code block — the block it names is
  the top-level node, which is the answer the slice assumes and the gate does
  not yet probe.
- **The "current value" popover is written three times**
  — 块类型 (正文 / 标题 1–3), 对齐 (左 / 居中 / 右) and the block menu's four
  block-type rows. They share a shape rather than a module: a trigger whose
  accessible name carries the value in force, rows from `commandsInGroup`, and
  `aria-current` on the one in force. Deferred rather than done in the review
  pass: the three read different groups and different state (the caret's block,
  the caret's alignment, the block the handle names), so a shared component
  needs an owner and an API decided first — and a review pass that also
  restructures three surfaces would be one change with two reasons, which is how
  a fix list stops being reviewable.
- **`block-handle.tsx` is one 670-line component** carrying placement, hover,
  the menu, the drag and the drag's decoration. `hooks/use-viewport-reposition`
  is the shape a gesture hook would take — a small module with one job and its
  own tests — and the drag is the piece that would move first. Deferred for the
  same reason, plus a sharper one: the drag's behaviour is held by the gate and
  its geometry by the instrument, so a cut made before those seams are re-read
  is a refactor nobody could prove. It is recorded here so the size is a known
  branch rather than an accident of the slice. **Closed by #238**: the drag
  moved to `hooks/use-block-drag/use-block-drag.ts` (325 non-empty lines) and
  the component came down to 992, and the three "current value" popovers above
  became one `value-menu` component in the same version; the remaining size is
  placement, hover and the menu, which is what the component is.

## Rejected branches, and why

- **`@tiptap/extension-drag-handle` plus its React binding.** The obvious buy,
  and its required peers would pull `@tiptap/extension-node-range` and the
  collaboration pair (`@tiptap/extension-collaboration`, `@tiptap/y-tiptap`)
  into an editor with no collaboration. The layer it replaces is a rectangle and
  some arithmetic.
- **Up/down only, with no drag.** The owner chose the gesture; it is recorded
  here so a later session does not re-open it as an oversight.
- **Auto-scroll during the drag.** A control class of its own — edge cases,
  timers, and a second way to move a block.
- **Three alignment buttons in the toolbar.** 132px of a bar that is already
  full, for a state the popover already shows.
- **A multi-colour highlight, or text colour.** The product document offers
  "colour _or_ highlight"; one mark is the complete version of the feature, and
  a colour stored in the document is a second degradation in Markdown and a
  palette to measure twice.
- **A block settings panel.** Nothing on a paragraph or a heading is
  configurable; an image's settings live in the panel that already exists.
- **Adding a block from the menu.** Enter at the end of a block is the same
  action with no menu.
- **Folding slice B's alignment into the existing `block` command group.** It
  would have put 左/居中/右 into the 块类型 popover and into the slash menu,
  which the group's own predicate decides.

---

# Rich Text Editor V4 — what the template does not decide, and what the document still cannot reach (2026-11-29)

## The question

The owner asked for a status check against `nuxt-ui-templates/editor` — the
reference template this Tool was written against — and for the gap to be
grilled. The question the session actually had to answer was narrower than it
looked: **what does "unfinished" mean when the thing being compared to is a
different product?**

The template is a Nuxt UI showcase: a Nuxt server, a Vercel AI Gateway key, a
blob store, a PartyKit room, a single page whose document is a `ref` when no
room is set. This site has no server (ADR-0001), no accounts, and a CSP that
forbids any request after load (ADR-0005). Four of the template's eleven README
features therefore cannot exist here at all, and its Mention menu means three
hard-coded GitHub users whose avatars are fetched from
`avatars.githubusercontent.com` — an origin this site cannot draw. Its own
README overstates it too: the "Fixed Toolbars — common actions" row ships undo,
redo and one insert.

The tree settled over three rounds. The spec is #233; the slices are #234–#237;
two issues sit beside it (#238, #239). The V1.0 ledger (#214) is corrected in
the same session.

## Settled branches

1. **The template is a menu, not a completion bar.** The completion bar stays
   the product document's V1.0 list (#214) plus this Tool's own recorded
   branches. The template is useful for one question only: is there a capability
   that is neither built here nor written down as rejected? Under that question
   the gap was three items, not seven — and one of the four "impossible" ones is
   not impossible, merely rejected (see 9).
2. **Internal debt counts as unfinished, and lands in its own issue.** The
   design notes' open branches mix three things that had been read as one:
   branches that are **decided but unbuilt** (debt), branches that are **not
   decided** (product questions), and claims that are **decided but unproven**
   (the gate's gaps). Only the first is debt; #238 takes four rows of it, one
   pull request each, never folded into a feature slice.
3. **Name every heading level; do not normalise the schema.** `Heading`'s
   `levels` option is not a validator: it decides which tags `parseHTML` accepts
   and what `renderHTML` emits, and a level outside it is rendered as
   `levels[0]` — `<h1>`. A JSON path (a hand-edited draft, the Markdown reader's
   own output) never passes through `parseHTML` at all. Restricting to 1–3 would
   paint an H4 as an H1, a worse failure than the unnamed H4 that #232 is about,
   and the fix would have to be written in three entry points. Three rows in the
   command table name the levels instead.
4. **Alignment's scope follows the names.** The constant goes from headings 1–3
   to 1–6, and `rules.md`'s "the only degradation" paragraph — an aligned H4
   painted on the canvas and unwritten in the file — goes with it. This was the
   one place where a value lived on the canvas and not in the export, which is
   the class the Tool keeps out of its format rules.
5. **The code block's `language` gets one field, not a list.** Both writers and
   both readers already carry it; only a surface was missing. GFM's fence info
   string is free text, so a fixed list would be a second vocabulary maintained
   against nothing. No highlighting.
6. **Syntax highlighting is not built.** It was the only template capability
   that was missing, visible and feasible without a network. Two reasons it
   stays out: the canvas would need a highlighter the site does not ship, and
   putting token markup in the HTML export would be the third recorded
   degradation — after the image's width and a block's alignment — and a
   self-defeating one, because our own sanitiser strips the spans on the way
   back in.
7. **All six template actions hang on the block handle.**
   复制块, 拷贝文字, 清除格式, `+`, 下载图片, 清空表格内容. The recommendation
   was to take only 清除格式 and reject the rest on the rule the repo already
   used for emoji — "the platform already does it". The owner took all six, and
   the argument that makes them defensible is the one that also keeps the emoji
   precedent: **a phone has no right-click and no Ctrl**, and the handle already
   names the block, so these are one press from a pointer the visitor has
   already placed. Emoji was an input method inserting at the caret with no
   pointer work to save; these are actions on a block already pointed at.
8. **转换为 is a submenu, and its rows are one more predicate over the same
   command table.** Twelve rows cannot be a flat tail of a menu that already
   carries actions, and a menu taller than a 390px viewport is unusable. The set
   is the template's kinds at this Tool's levels — 正文, 标题 1–6, three
   lists, 引用, 代码块 — because stopping at level 4 would reintroduce #232 one
   level down. This also decided the shape 7 left open: the six actions are the
   handle's, but the image's and the table's own surfaces keep every control
   they have. **The count is twelve, not thirteen**: this note, the spec and
   #235 all said thirteen while listing twelve rows, and #235's implementer
   delivered the twelve it could name, which is why the correction is recorded
   here rather than quietly dropped.
9. **Mention is dropped, not deferred.** The recorded reason — "no host supplies
   the data" — was proved false by the template, which satisfies the same clause
   with three hard-coded names. The reason that survives is a product fact: the
   site has no accounts, so there is nobody to mention. A static list built to
   give the button something to point at would be a demonstration wearing a
   capability's label.
10. **Text colour stays rejected.** The comparison produced no new argument; one
    mark with one token per scheme remains the complete version, and #214 now
    records the rejection instead of calling it unplanned.
11. **Four slices, sequenced by the file each one owns.** The command table
    (#234) before the conversion predicate that edits it (#235) before the menu
    that grows rows (#236) before the row a code block adds (#237). The repo's
    rule is one owner per file per round, and the menu is one file: it lands
    three times, in three rounds.
12. **`+` opens the menu `/` opens, and its fallback is written into the
    slice.** If the suggestion plugin cannot be opened at a position, the slice
    inserts an empty paragraph above the block and opens the menu there — stated
    in the ticket so the answer is not left to whoever hits it.

## Open branches

All five were answered by the slices that followed, and the answers are kept
here beside the questions so the next session does not reopen them:

- **Whether the suggestion plugin can be opened at a position at all.** — **Not
  needed.** Slice 3 renders the same `SlashMenu` component in a page-owned
  popover instead of opening the suggestion, and inserts above the block only
  when a row is applied, so Escape or an outside press leaves no `/` and no
  empty paragraph. That is a deviation from the spec's literal "the same code
  path typing `/` takes", and it was chosen because the spec's own fallback
  (insert an empty paragraph, then open the menu there) would have written to
  the document on dismissal. One residue is recorded rather than fixed:
  choosing 图片 and then cancelling the picker leaves the paragraph the image
  needed as its home, which is #242. Recorded in `rules.md`.
- **The rail's look once `+` sits above the handle.** — **It still reads as this
  block's controls.** The handle keeps the block's own top line, `在上方插入`
  sits directly above it, same 44px square and surface, 4px apart. A horizontal
  pair was rejected because it would move the 856px crossing. `rules.md` records
  it; the instrument reads the pair against the block at five widths, and the
  source falsification still turns it red.
- **Where a clipboard refusal is painted.** — **On the existing refusal line**,
  the one an image refusal already uses. `RichTextEditor` now holds a sentence
  rather than an image rule id, and clears the clipboard sentence only when it
  is the one showing.
- **What the handle names on a nested list item.** — **The whole top-level list,
  not the item.** #239 turned the assumption into a claim by hovering the handle
  over a list with the caret two levels deep: 删除 removes the nested item and
  its top-level sibling together, and one 撤销 restores both. The answer is now
  a sentence in `rules.md`, and the probe was watched red by breaking the
  position comparison in `blockPositionAt`.
- **Whether the submenu needs its own close rule.** — **Yes, and it has one
  exit: back into the parent.** Escape or ArrowLeft closes 转换为 and returns
  the focus to its row while 块操作 stays open; the second Escape is the root's
  own close. `rules.md` records it beside the root's three-way rule.

**What the two-axis review changed after the slices landed** (recorded because
the review found one real standards breach and several claims that the code did
not support):

- The gate had taken over a geometry claim — it read
  `documentElement.scrollWidth - clientWidth` — which the tier rule gives to the
  instrument. The reading moved into `touch-targets`' `horizontal-overflow`,
  which now also opens 块操作 and 转换为 before measuring, and `rules.md` says
  one thing about who owns page width.
- `languageCommitted` was a write-only ref that `rules.md` called load-bearing;
  it was deleted and the real close mechanism named.
- `code-language.ts` claimed one rule while both writers normalised differently
  (`c sharp` → `csharp` in HTML, `c` in Markdown). The canonical value is now
  the first whitespace token, and the class-name filter moved into the same
  module — the claim became true instead of being softened.
- The instrument identified its block by "nearest top", which the rail's own
  clamp could defeat; it now puts the caret in the block and climbs from the DOM
  selection, with the old rule kept only as a no-selection fallback.

## Rejected branches, and why

- **Parity with the template as the completion bar.** Its README mixes
  capabilities that need a server, app-level surfaces, and one claim its own
  code contradicts. Four of the eleven cannot exist on this site without
  reopening ADR-0001 and ADR-0005, and three of those are already recorded as
  cut.
- **Opening the "AI, collaboration, upload, accounts" branch.** Each is a
  server, an identity or an outbound request; none is a gap this repository can
  decide quietly.
- **Restricting `Heading.levels` to 1–3.** It renders an out-of-range level as
  `<h1>`, and the JSON paths never parse. Recorded with its evidence so the next
  session does not "simplify" it back.
- **An import-time normalisation of H4–H6 instead.** It is lossy in three places
  (typed, imported, hand-edited) and turns a level the author chose into a
  different one silently.
- **The template's literal ten conversions, at four heading levels.** The
  template's own three surfaces disagree about headings (four in its conversion
  menu, three in its slash menu, six in its schema) — the exact defect #232
  describes.
- **The six actions in their own homes** (下载图片 as a fifth control of the
  image panel, 清空表格内容 as an eighth row of 表格操作). Rejected: it is a
  second entrance born at the same moment as the first, and the handle is where
  the visitor already is. The two surfaces keep their controls as a second way
  in.
- **"The platform already does it" as the reason to cut all six.** True on a
  desktop with a keyboard and a mouse, false on a phone — which is the device
  the site measures at five widths.
- **A static mention list.** Three names to @ on a site with no accounts.
- **Syntax highlighting, in the canvas and in the export.** The canvas would
  need a highlighter the site does not ship; the export would carry token markup
  our own sanitiser strips, making the round trip lossy in a way the format
  never asked for.
- **A fixed language list, or a language detector.** A second vocabulary against
  Markdown's free-text fence info string.
- **Folding the debt into V4.** One change, two reasons — the thing the V3
  review passed on and this session keeps out of feature slices.
- **Widening the block menu to a flat tail of twelve rows.** A 390px viewport
  cannot hold it, and a menu that scrolls is a menu that hides.

---

# Rich Text Editor V5 — the row becomes four controls, and the slash menu gains two groups (2026-11-30)

## The question

The owner reported that the row is too long to use: nineteen controls on one
line, a middle that scrolls sideways on a phone, and a row that leaves the
viewport in a long document, so a writer either swipes the bar or scrolls back
to it. The proposal was to pin the row, cut it to undo/redo, insert-image, the
save status and the file menu, and split the slash commands into "style" and
"insert".

The session's real question was narrower: **which of the nineteen controls have
another home, and what does pinning cost?** Three of its answers were facts
about the repository rather than preferences. Alignment had no second home at
all: the slash menu excludes it by predicate, 转换为 excludes it because it
changes an attribute rather than a construct, and its own four key bindings are
deliberately disabled. The slash menu's trigger opens only at depth 1 in a plain
paragraph, so no surface reachable from inside a table cell could ever grow the
seven table operations. And the row's non-stickiness was not an oversight: it
was a recorded rule with its reason written beside it ("a command row that
scrolls away does not cover the words being written").

The tree settled over three rounds the same day. Its spec is #247, and it
produced five tickets (#248–#252): the spec's first slice was split into two
when the slices were sized, because the alignment work and the table work each
fill a context window on their own.

## Settled branches

1. **The row sticks, and the rule that forbade it is answered rather than
   forgotten.** The recorded reason is that a row which scrolls away does not
   cover the words being written; the answer is to pin the row _and_ keep the
   caret's line below it, with a Claim that reads it. The amendment lives beside
   the old sentence.
2. **The row keeps four things**: undo, redo and 插入图片 in the flexing middle,
   the save status and the 文件 trigger at the right end, which stays a
   `shrink-0` sibling outside the middle so the file menu cannot move.
   **Narrowed 2026-12-01 (#255):** the card now hugs its content, so it grows
   with the row until the column caps it and the trigger's _left_ edge moves
   with it — the file menu can move, and does. What the `shrink-0` sibling still
   protects is that 文件 is the row's last control, never pushed out of the
   content box, with its right edge on the row's right content edge; the
   Instrument reads that edge plus the width, height and top the trigger keeps
   from the resting state.
3. **The row stays the card it is**, inside an opaque wrapper painted in the
   page background so nothing shows through the corners. The card's box, anchor
   and 60px height are unchanged, so the pre-hydration placeholder and the
   reading measure stay correct. **Narrowed 2026-12-01 (#255):** the card's
   _width_ is no longer unchanged — it is its content's (324px at rest at all
   five measured widths, against columns of 328 / 343 / 358 / 721 / 928),
   centred in the wrapper and capped at the column. The anchor, the 60px height,
   the wrapper's column width and the reading measure are unchanged, and the
   placeholder was re-cut to the measured width in both branches, so the first
   paint still matches.
4. **The middle scroll region retires with its anchor**, and nothing replaces
   it: a row too wide for 360px widens the page, which the page-overflow Claim
   already reads. The row's own fit is an arithmetical estimate (~308px of the
   ~328px a 360px viewport leaves) to be read on the built page, not trusted.
   **Narrowed 2026-11-30 (#253's review of the branch):** the premise held for
   the resting row and failed for two states the spec did not enumerate
   — 表格 present, and the failure sentence with 重试 — so the region is a plain
   horizontal scroller again, with no anchor and no resurrected claim;
   `apps/web/src/tools/rich-text-editor/rules.md` records why.
5. **The save status keeps all four states**, its minimum width and the
   conditional retry. `已保存到本机` stays 本机: it names IndexedDB on this
   device, which 本地 does not.
6. **The 文件 menu is unchanged**, four rows behind the same
   trigger: 导入 and 清空 have no other home.
7. **The region's name becomes 编辑器工具栏.** A row with no formatting command
   left in it cannot go on being called a format toolbar.
8. **The slash groups are derived from `convertsBlock`** — not from `group`, and
   not from a new field: 转换为 is the twelve rows that replace the line's
   construct, 插入 is the three that put a new node there. The partition needed
   no new axis because that predicate already means exactly what the first group
   says.
9. **The labels are 转换为 and 插入, and the internal names are `convert` and
   `insert`.** The labels live in the Tool's pure copy layer with the menu's
   other sentences.
10. **The menu's rendering rule is one comparison.** The table's order already
    lists the twelve converts before the three inserts, so a heading is drawn
    when `convertsBlock` flips, and the arrow-key index stays one index over one
    flat list.
11. **A pure assertion pins that contiguity**, so a table edit that interleaves
    the two kinds fails in Vitest instead of drawing a second heading in a
    browser.
12. **Alignment moves to the block handle as a second submenu**, reading and
    setting the named block's attribute — not the caret's — with its rows from
    the table's `align` group and `aria-current` on the value in force. That is
    the principle 转换为 already follows.
13. **It uses the card's second column, and the 176px shared popover width
    retires.** After this change that width has no reader on the page.
14. **The value-menu trigger half and the alignment control component are
    deleted**, with the toolbar's block-type state, rather than kept as an API
    for a consumer that does not exist. The row-list primitive and its keyboard
    walk stay.
15. **The 块类型 trigger is removed and no resting surface names the caret's
    block type.** The handle's 转换为 marks it one press away, and a heading's
    size and a list's bullet already name themselves while typing.
16. **表格 keeps its seven-row contextual menu and becomes a control that
    renders only while the caret is inside a table** — same name,
    `aria-haspopup` now unconditional because it has one state, and inside the
    flexing region so nothing at the right end moves. It is absent rather than
    disabled, on the rule against a disabled control with no reason; 重试 is the
    precedent for a control that exists in one state only.
17. **The grid picker is cut.** The slash row keeps the documented 3 × 3
    default, and the 10 × 10 choice is recorded as a degradation rather than
    kept alive as a surface for one number.
18. **The row sits below the floating layer, and the three floating surfaces
    treat its bottom edge as the usable top of the viewport.** Without that, a
    selection near the top puts the floating toolbar inside the row, an image
    panel can be drawn behind it, and the rail's two buttons can be
    half-covered.
19. **The three clearance Claims gain "below the row"** to their predicates,
    because a predicate that does not mention it would pass while two rows of
    controls overlap.
20. **A new Claim reads the pinning itself**, in the Instrument's tier: the row
    does not move while the page scrolls, it does not narrow the measure, and
    the caret's line is below it.
21. **The caret defence is a scroll padding, verified before it is claimed.**
    Whether this browser honours one for its own caret scrolling is measured on
    the built page first; if it does not, the fallback is the reposition hook
    the fixed surfaces already use (recompute, never animate).
22. **The toolbar-scroll Claim retires with its subject**, along with its
    declaration and its falsification injection: its predicate requires the
    region to overflow, so a four-control row would redden it by construction
    rather than pass.
23. **The shared-popover-width Claim retires for this page**, and the
    Instrument's declared list shrinks to eight names — the shell's two, the
    row's four, the handle's two. The fourteen that moved behind menus are not
    declared, because the list's meaning is "present when the page loads".
24. **The Instrument gains state-reaching hooks, not seams**: one types the
    trigger to open the slash menu and measures its rows (the file-menu hook is
    both the precedent and the argument — a control behind a menu is still a
    44px control), and one puts the caret inside a table so the conditional
    control and its seven rows can be measured. The existing block hook extends
    to the new submenu.
25. **The Gate keeps one path per behaviour.** A behaviour already asserted on
    another surface loses the duplicate (the marks' pinned half duplicates the
    floating toolbar's), and a behaviour that moved is re-asserted through its
    new surface. The outbound-request Gate keeps its subject by pressing the
    mark through the floating toolbar.
26. **The fingerprint's anchors do not change** — the wrapper adds no box, so a
    move of the row still reads as a move of the row.
27. **No ADR**, and one sentence in the site-level components doc. The decision
    is Tool-scoped, so the routing rule sends it to the Tool's own rule file;
    the sentence exists because the next reader will find a pinned row beside a
    rule that appears to forbid it.
28. **Five tickets, sequenced.** The slash menu's two groups first (#248),
    because it is the one ticket with no behavioural dependency and it shares
    the Gate's spec and the rule file with everything after it; then alignment
    onto the handle (#249); then the table control with the grid picker's
    removal (#250); then the row's shrink with the Gate and Instrument
    migrations (#251); then the stickiness (#252). The alignment ticket precedes
    the shrink because the row must not lose the trigger before the handle has
    it, or `main` spends a merge window with alignment alive in the schema, in
    both exports and in the unit tests but unreachable from the page.

## Open branches

- **Whether this browser honours a scroll padding for its own caret scrolling**
  is measured in the slice that pins the row, not assumed. The fallback is named
  and unused until then. **Measured 2026-11-30 (#252)**: Chrome 158 honours
  `scroll-padding-top` for its own caret scrolling — the same long document and
  caret landed at 0 without the padding and at 80 with `80px` — so the page
  reserves the row's height plus 8px (68px), the fallback was not written, and
  the readings are in `apps/web/docs/design/log.md`.
- **The row's exact width at 360px** is arithmetic until someone reads it on the
  built page at all five widths. If it does not fit, the answer is a shorter
  status sentence or a shorter trigger label, not the scroll region coming back.
  **Read 2026-11-30 (#251)**: 328 / 343 / 358 / 721 / 928 at the five widths,
  310px of content in a 318px inner width at 360. The resting row fits; the two
  states the spec did not enumerate do not, which is the fifth branch below.
- **Whether a phone user notices the conditional 表格 control** — it appears as
  the caret enters a table and vanishes as it leaves. The state-only pattern has
  one precedent (重试) and no real-device evidence for this one.

Three branches the slices produced:

- **Alignment on a paragraph nested inside a list or a quote is unreachable by
  pointer.** The handle names the top-level block, which cannot carry
  `textAlign`, so the 对齐 submenu draws no row there — where the retired
  toolbar trigger, reading the caret's block, could align it. Two ways out: a
  "nearest alignable node inside the named block" rule, or a keyboard path for
  alignment (the extension's four bindings are deliberately off). Recorded in
  the Tool's rules as this move's cost.
- **The slash menu is 726px tall.** Fifteen 44px rows and two headings do not
  fit a short viewport, so no phone shows the whole list at once; the Instrument
  scrolls each row into view to measure it. A max-height with its own scroll, or
  a shorter first group, is the answer if this becomes a real complaint.
  **Closed by #258**: the surface that places the menu caps it at
  `min(22rem, 100dvh - 7rem)` and the menu scrolls its own box, with the
  highlighted row kept in view; the `slash-menu-box` claim reads the box at the
  five widths.
- **The two wide row states are reached by a swipe.** With 表格 present and with
  the failed-save sentence showing, the middle scrolls sideways at 360/375/390.
  No real-device swipe has been verified; it is a manual QA item, not a measured
  Claim.

## Rejected branches, and why

- **「样式」 as the first group's name.** In this repository 样式 already means
  the canvas's CSS, and in Chinese interface language it reads as appearance —
  colour, weight, decoration — while the twelve rows are the block's
  construct. 转换为 is the verb the block menu already uses for the identical
  predicate, and one concept keeps one word.
- **Deriving the groups from `group`.** Routing menu rows by group was rejected
  once already because group membership leaks into every surface that reads it;
  reusing it here would file 引用 and 代码块 under 插入 even though they convert
  the line in place.
- **A new `slashGroup` field, or nested rows in the menu's props.** The first is
  the rejected group routing under a new name; the second turns the arrow-key
  index into a two-part index and changes the props of both entrances to the
  same menu.
- **Keeping the grid picker reachable from the slash row.** It would need an
  anchor at the caret and a second entrance to a surface whose only subject is a
  table size the documented default already answers.
- **Keeping 表格 in the row at rest, as a fifth control or as a disabled one.**
  The first contradicts the brief; the second is the dead end this Tool has a
  rule against.
- **Three alignment buttons in the row, or dropping alignment.** The first is
  what this Tool already rejected as 132px of a full bar; the second would
  delete a capability the schema, both writers, both parsers and their tests
  would go on answering for with no way to reach it.
- **Keeping 块类型 in the row.** The row's purpose is that nothing at rest needs
  a menu, and the handle already says what the block is.
- **A full-bleed bar whose corners appear once it sticks.** A control that
  changes its shape as the page scrolls — and its box is what the fingerprint
  reads.
- **Accepting the caret-under-the-row cost with no Claim.** The old rule was
  about exactly this, so answering it in prose after the fact would leave the
  reversal unguarded.
- **The row above the floating layer.** The handle and the floating toolbar
  would disappear under it as their blocks scroll into the band.
- **Rewriting the toolbar-scroll Claim to tolerate zero travel** instead of
  retiring it. A threshold edited until it cannot fail is the class the
  instruments doc calls out.
- **Renaming `已保存到本机` to `本地`.** 本机 names IndexedDB on this
  device; 本地 also reads as a local file.
- **One pull request.** 3756 lines of Gate, two instruments and three documents
  in one diff is a review carrying several reasons at once, which is the thing
  this repository keeps out of a single change. **Superseded 2026-11-30**: the
  five slices landed as five commits on one integration branch and one pull
  request, because the spec closes through a single merge; the review reads it
  commit by commit, which is what this bullet was protecting.

**What the two-axis review changed** (recorded because it found five standards
breaches, four spec findings and five judgement calls in work whose every check
was already green):

- **Two documents pointed at things that no longer existed.** The Tool's rules
  said the old no-stick reason "stays in the bullet above" after the bullet was
  deleted; the instruments doc still said four menus' rows were the Gate's. Both
  now say what is true.
- **A claim shipped with code and a summary line but no entry in the file that
  owns claims** — the shape of "a threshold nobody reads". It has its reading,
  its predicate and its falsification now, and the exit-code list names it.
- **`Mod-K` had lost its caret path.** The request was consumed by a surface
  that is not in the document while the selection is empty, so the shortcut did
  nothing with a caret — including inside an existing link, whose address the
  field would have prefilled. The row now mounts in a link-only state at the
  caret for that press.
- **Alignment's "reads the named block" was unproven.** No test had the caret in
  one block and the handle on another. It has one now, and the value moved into
  the pure core so it can be asserted there too.
- **The row could draw its children over each other at 360px**, in the two
  states the spec had not enumerated: the conditional 表格 (+54px) and the
  failed-save sentence with 重试 (+134px). Nothing measured it, because the
  overflow stays inside the card and the page-level claim cannot see it. The
  middle is a plain scroller again — the retirement was narrowed, not reversed:
  the resting row still fits without scrolling, and the two wide states are
  reached by a swipe. A reading in the pinning claim now reads both states and
  the file trigger's box.
- **The card had been 62px at narrow widths and 72px at wide ones**, against a
  60px placeholder: 2px of padding arithmetic plus the 10px classic scrollbar
  the always-overflowing region took with it. #251 made it 60 everywhere, which
  fixed a 12px jump on hydration nobody had recorded, and the fingerprint
  baseline had been taken one commit too late to show it. Both are recorded now.
- **Five judgement calls became code changes**: the table rule lives once with a
  pointer from the site-level doc, the block-selection move is extracted, the
  two floating placements share one cascade module, two exports with no reader
  went, and 表格 is written as the conditional control it is.

# The editor's menus against the shadcn registry (2026-12-01)

## The question

The owner asked whether any of the editor's hand-drawn menu surfaces should have
been built from the component layer's registry instead — naming "menu rows",
"groups" and "value menus" — and asked for the judgement to come from the
registry's own guidance rather than from taste.

The tree's real question was narrower than "is custom markup bad": **which
behaviours does a registry component own, and which of these surfaces have
either reimplemented those behaviours correctly or failed to have them at all?**
The three nouns answered differently. Menu rows and groups are a defect on two
surfaces and a correct decision on four; the value menu is a correct decision
whose marker is deliberately not the registry's radio marker. The answer to
"should have used a registry component" is therefore not a list of violations
but four counts: two missing behaviours, two re-drawn recipes, and four
deviations with reasons.

The tree settled over three rounds the same day. Its spec is #259; no ADR (the
routing rule sends a Tool's decision to the Tool, and one sentence is the only
site-level part).

## Settled branches

1. **The standard is behaviour ownership, not markup.** A surface "should have
   used" a registry component when the behaviour the registry owns — open and
   close, focus in and out, Escape, outside press, typeahead, the portal layer,
   the aria wiring — is missing or wrong there. Replacing tags while keeping
   hand-written behaviour is not a conversion; it is the same code with a new
   dependency.
2. **The registry's guidance is the shape default; this repository's records are
   the constraints.** Where they meet, the record wins and the deviation is
   written down with its cost (ADR-0014, ADR-0016, ADR-0018).
3. **Only the official ui primitives count.** Blocks are not primitives.
   `Item`/`ItemGroup` applies only where a row is content rather than a menu
   item, and no surface here qualifies.
4. **The 文件 menu converts.** It is the one surface with no menu behaviour at
   all — no role, no popup attribute, no arrow handling, no focus into the list
   — verified by grep before anything was claimed. Four rows, three groups, and
   a hidden file input that stays outside the menu's portal.
5. **The 表格 menu converts.** It carries the roles but not the behaviour: no
   focus on open, no arrows, and one hand-written flag to suppress the focus
   hand-back after a commit. Flat, because its seven actions have no group to be
   in.
6. **Seven hairlines become the registry's separator**, including the toolbar's
   local component that is named after it and draws a `span`. Decorative by
   default, so no announcement is added where there was none.
7. **The four image width presets become a single-choice group**, matching the
   paper row's existing precedent for the identical "four widths, one chosen"
   shape.
8. **The value rows keep their current-row marker; the registry's radio marker
   is rejected.** 对齐 is a single choice and 转换为 is a verb filtered from the
   command table; the one marker both share is the attribute they have, and the
   visual _is_ that attribute.
9. **Four surfaces stay hand-drawn, with their reasons recorded**: the block
   menu (its submenu is a second column inside one card; its disabled reasons
   sit outside the menu role; its focus walk depends on real disabled buttons),
   the slash menu (mounted outside the page's React tree by the editor's
   suggestion plugin, must never take focus, one flat index over a filtered
   list), the value-menu list (a column inside another surface's card, so no
   menu root can own it), and the selection toolbar (positioned by the site's
   own arithmetic, whose floating-menu alternative was already rejected).
10. **A primitive is installed with its first consumer, not in advance** — the
    site's recorded rule against a generated primitive nobody adopts, already
    applied three times.
11. **The site-level components doc gains one site-wide rule** (a menu row and
    its group belong to the registry menu; two to seven choices belong to the
    single-choice group; every separator belongs to the separator), carrying one
    named exception: a surface whose rows live inside another surface's card,
    outside the page's React tree, or must not take focus is the owning Tool's
    decision, recorded in its rule file.
12. **No new test seam.** The gate keeps the behaviour assertions and the
    hit-area instrument keeps its state hooks; both are re-pointed, neither is
    rebuilt.

## Open branches

None. Every branch this tree opened is settled above or rejected below; the only
deferred work is the four slices in #259, and their shape is an implementation
question the tickets answer, not a design question this tree left silent.

## Rejected branches, and why

- **Converting the block menu to the registry's menu.** Its submenu is a second
  column painted inside the same card — a structure the registry's nested
  submenu cannot produce — and its three disabled rows carry their reasons
  outside the menu role on purpose, because a menu holds only menu items.
- **Converting the slash menu to the registry's command list.** The command
  primitive is vendored and already used elsewhere, which makes this look free;
  but that component is input-driven, while this menu must never take focus, is
  mounted outside React by the editor plugin, and is read by the gate as one
  flat index with a current-row marker.
- **Converting the value list to radio items.** It renders in another surface's
  card, so no menu root owns it; and the radio marker would change the marker,
  the visual and the gate's assertion for a shape that is a verb as often as a
  choice.
- **The single-choice group for the selection toolbar.** The registry's group
  takes focus with a roving tab index, while this row is a plain Tab stop today
  by rule.
- **`Item`/`ItemGroup` as a substitute for menu rows.** A content row and a menu
  item are different roles; the swap deletes the keyboard contract to gain
  markup.
- **Rewriting the vendored command list's own separator** to use the new
  separator component. Editing a generated primitive to swap one of its own
  parts is exactly the hand-editing the generator's ownership forbids.
- **Deleting a gate assertion so a conversion can pass.** A threshold edited
  until it cannot fail is the class the instruments doc names.

---

# Rich Text Editor V6 — the slash menu scrolls, and the rail becomes a horizontal pair (2026-12-01)

## The question

The owner used the built page and reported two things: the `/` command menu has
no scrollbar, and the block menu's and the select handle's buttons are too
large; the two buttons should sit on one horizontal line, as in
`nuxt-ui-templates/editor`.

The two complaints landed on two different kinds of branch, which is what made
the session's real question narrow. **The menu's height was already an open
branch**: V5 wrote "the slash menu is 726px tall … a max-height with its own
scroll, or a shorter first group, is the answer if this becomes a real
complaint". **The horizontal pair was already rejected**: V4 recorded that a
horizontal pair would move the 856px crossing, and V5 restated that both
controls being 44px wide is what keeps the geometry still. So the tree had to
answer two things, not one: what a reversal of that rejection costs, and **who
owns the height of a menu that two surfaces draw**.

The reference project was read at the source, not from memory, because "like the
template" is the kind of claim that is true of a screenshot and false of the
code. Its handle is **two 24×28 buttons in a row, 0px apart, 8px left of the
block**, vertically centred on blocks shorter than 40px, and the whole handle is
`hidden sm:flex` — **below 640px it is not drawn at all**. Its slash menu is
`max-h-96` (384px) over an inner `overflow-y-auto` viewport, 32px rows,
192–240px wide, and its highlighted row scrolls itself into view with
`scrollIntoView({ block: 'nearest' })`. All of it is `@nuxt/ui` v4.13.1
defaults; the template's own contribution is the item lists plus a slot
override.

The tree settled over three rounds the same day. Its spec is **#265**, and the
slices are **#258** (the menu's cap and scroll) and **#266** (the rail's
rotation) — in that order, because they share `rules.md` and the gate's spec,
and the tracker's one-owner-per-file-per-round rule lands a shared file in
sequence rather than in parallel.

## Settled branches

1. **Only the rail's two buttons were "too big".** The block menu's rows are not
   a subject: 44px rows cannot be drawn shorter, because a 40px row loses its
   lower reach to its neighbour's overlay and the Instrument reads 35 — that is
   the injection already in the falsification list, not a preference.
2. **The pair is horizontal in both homes, one shape.** `+` on the left, `⠿` on
   the right, grip nearest the text, as the reference. `BLOCK_RAIL_GAP` (4)
   rotates with the pair rather than disappearing, so the rail is **92×44**: two
   44px targets 4px apart, their centres 48px apart, which the walk reads at 47.
3. **The crossing moves 856 → 952, and the inset 52 → 100.** The predicate reads
   the rail's _width_ now, not one control's size: `gutter >= 92 + 8`.
   `BLOCK_HANDLE_INSET` becomes the rail's width plus the clearance. The gutter
   home's measure is unchanged (678 at 1024 and 1440); the inset home loses
   **48px**: 768 → 598, 390 → 236, 360 → 206.
4. **The pair is ghost.** No border, no background at rest, a hover surface, an
   18px glyph in a 44px box. The page's every other 44px control is already
   ghost, and the reference's two are ghost; the bordered slab was the whole of
   "too big", because the glyph itself was 14px. `rules.md`'s argument that the
   pair reads as one block's controls ("same size, same border, same surface,
   4px apart") is replaced by "adjacent, same weight, 4px apart".
5. **Vertical placement copies the reference.** When the block is shorter than
   the pair, the pair is centred on it; otherwise the top edges align. The
   recorded sentence "the handle's top edge aligns with the block's top edge" is
   amended, not deleted: it is still true of every block taller than 44px.
6. **The insert menu opens `side="bottom"`.** `side="right"` meant "toward the
   text" while the `+` sat at the top of a column; in a row the same value puts
   the menu over its own sibling. The block menu keeps its anchoring — it
   already hangs below the grip.
7. **The 44px floor, the two declared names and `block-handle-clearance` survive
   unchanged.** The claim reads boxes, not arrangement: both controls on one
   side of the block, inside the viewport, below the band. **Corrected
   2026-12-01 (the V6 review):** #266's acceptance line names 390 / 768 / 856 /
   1024 / 1440 for this claim, but the claim only ever runs at the Instrument's
   five widths — 360 / 375 / 390 / 768 / 1024. 856 and 1440 are pinned by
   `core/__tests__/block.test.ts` instead, which is where the crossing's two
   sides are held: 856 is an inset case and 1440 a gutter one. The ticket
   carries the correction as a comment; the claim itself is unchanged.
8. **The slash menu is capped and scrolls.** Root gains
   `max-h-[min(22rem,calc(100dvh-7rem))] overflow-y-auto overscroll-contain` and
   `scroll-py-1`. 22rem is 352px, about seven of our 44px rows; the reference's
   384px would hold exactly eight, and we take the smaller number because our
   rows are 37% taller. The viewport guard is what keeps a 352px cap from being
   taller than a 400px window.
9. **The cap belongs to the surface that places the menu, not to the shared
   component.** The suggestion path passes it; the 在上方插入 popover keeps
   Radix's `--radix-popper-available-height`, which it already scrolls. One menu
   with two placement owners means two heights, and a component that hard-codes
   one would put a second scroller inside the popover.
10. **The highlighted row is always scrolled into view.** Without it the arrow
    keys move a highlight nobody can see — and the reference does the same
    thing, for the same reason.
11. **The scrollbar is visible and thin** (`scrollbar-width: thin`, site
    tokens). The menu is 224px wide and a classic 15px bar takes 7% of it; a
    hidden bar is the complaint itself, because nobody knows 插入 is below the
    fold.
12. **插入 being below the fold at rest is accepted.** The menu opens
    on 转换为's first rows, typing narrows the list, and the reference's third
    group is below its own fold for the same arithmetic.
13. **A new claim reads the menu's box against the viewport** — top below the
    band, bottom inside the viewport, height within the cap — at the five
    widths, with a falsification injection of `max-height: none`, which reddens
    at 375×667 where a 726px menu cannot fit. This one was settled by rule
    rather than by the owner's answer: a cap nobody reads is the class of
    threshold this repository calls not-a-check, and V5's review reddened `main`
    for exactly that omission.
14. **The Instrument's slash hook lands rows on whole pixels inside the new
    scroller** — it sets `scrollTop` to integers rather than letting
    `scrollIntoView` leave a fraction, because a 44px row landed on a fraction
    reads 41 (#91's class, seen on the cover generator's tab row).
15. **The menu's width, its two groups and its flat arrow-key index are
    unchanged.** 224px sits inside the reference's 192–240; the index is the
    component's contract at both entrances.

## Open branches

- **18px is a first pick, not a measurement.** It and the `-bold` icon weight
  are read on the built page; the reference's glyph is 16px regular, so if 18px
  bold reads heavy the weight drops before the size does. — **Read 2026-12-01
  (#266)**: the glyph renders at **18×18** with `-bold` and does not read heavy
  beside the page's 14px icons, so the size stays and the weight was not the
  thing to drop. The box is ghost on the built page — `border-top-width: 0px`
  and a transparent background at rest — and the Button's own ghost hover paints
  the surface (an `accent` wash) when the pointer is on it. The reading is the
  computed style plus the two screenshots of a one-line block; it is a
  judgement, but it is a judgement made on the page.
- **The 952 crossing and the 100px inset are arithmetic until the built page is
  read at five widths.** The readings replace these numbers the way
  `layout.md`'s 254/269/284 replaced the ones before them. — **Read 2026-12-01
  (#266)**: the five measures are **206 / 221 / 236 / 598 / 678** at 360 / 375 /
  390 / 768 / 1024, with 678 at 1440 and 598 at 856, and the crossing itself was
  read at its two sides on the same build — 951px puts the rail on the card's
  own left edge with a 100px inset and a 598px measure, 952px hands the rail to
  the gutter and the measure returns to 678. The rail's box is **92×44** at
  every width: in the inset home 在上方插入 is 16..60 and 块手柄 64..108 at 360
  / 375 / 390, and 17..61 / 65..109 at 768, where the card's left edge lands on
  17; in the gutter home the pair ends 8px left of the card — 45..89 / 93..137
  at 1024 and 253..297 / 301..345 at 1440. All of it is in
  `apps/web/docs/design/layout.md`.
- **Whether the pair reads as "this block's controls" on a one-line block once
  it is centred** is a visual judgement, not a claim. — **Read 2026-12-01
  (#266)**: it does. On a 27px paragraph the pair sits 8px above and 8px below
  the line's own box, two glyphs of one weight 4px apart, with the grip nearest
  the text; it reads as that line's controls rather than as two loose buttons —
  the answer the vertical pair gave in V4, reached now without a frame around
  either control. The cost is the one this tree accepted: the pair is 92px wide,
  so the inset home gives up 48px of measure, and a block shorter than the pair
  no longer has the handle's top edge on its own.
- **Whether a phone user notices the measure** — 206px at 360 is about thirteen
  characters — is a real-device reading this tree does not have. — **Read
  2026-12-01 (#266)**: the number is **206px** at 360×900, the narrowest this
  page has had (254 before), and the pair sits in the card's own inset with its
  8px clearance rather than over the text. Whether that reads as cramped on a
  real device is still not measured; the number is read, and it replaces the
  arithmetic.
- **The drag's drop line beside a horizontal pair** has not been looked at; the
  drag hook reads the rail's placement but draws its own line, and the pair is
  now 48px wider.

## Rejected branches, and why

- **Copying the reference's compactness** (24×28 buttons, 0 gap, 8px between
  icons). Two 44px targets cannot sit closer than 44px centre-to-centre: at 28px
  the walk reads 11 and a thumb lands on the wrong button. What is copyable is
  the arrangement and the surface, not the density.
- **Copying the reference's `hidden sm:flex`** — no handle at all below 640px.
  V3 settled the opposite: one element, always in the DOM, never over text, with
  two homes. The reference's answer to "no room" is "no affordance".
- **Keeping the vertical rail.** V4's rejection and V5's restatement are
  reversed here on the owner's instruction; the cost is the crossing moving 856
  → 952 and 48px of the phone's measure, and that cost is the reason those
  sentences existed.
- **Smaller chips in the same column.** It answers "too big" and not "one
  horizontal line", which was the request.
- **Shrinking the menu's rows below 44px.** The floor is measured, and a 40px
  row reads 35 off its neighbour's overlay.
- **Two columns for the slash menu** (转换为 | 插入). It turns the flat
  arrow-key index into a two-part index and changes the props of both entrances
  to the same menu.
- **A shorter first group, or 转换为 as a submenu.** It answers the height by
  changing what the menu is; the recorded answer to "too tall" was a cap and a
  scroll.
- **Hiding the scrollbar**, on the pinned row's precedent. There a visible bar
  took 4px from a 44px content height; here hiding it is the defect being
  reported.
- **A fixed pixel cap with no viewport guard.** 352px does not fit a 400px-tall
  window.
- **Letting `SlashMenu` hard-code its own cap.** The 在上方插入 popover already
  owns its height through Radix, so a fixed cap in the shared component would
  nest a second scroller inside the first.
- **Treating the block menu's card as a subject.** Its rows are at the floor,
  its card already caps at the available height, and the owner's answer to the
  scope question excluded it.

---

# Image upload — Vercel Blob, one placeholder block and one read route (2026-12-02)

## The question

The owner wants the rich-text editor's images "optimised", following
`nuxt-ui-templates/editor`: Vercel Blob, a custom TipTap node, one Next.js route
handler and one proxy route, with the App's **first server-side code** written
against the installed Next.js documentation. The spec it produced is **#270**.

Four facts framed the tree, and every branch below hangs off one of them:

- Today a picture **is** a base64 `data:` URL in the document JSON: the draft
  record in IndexedDB holds it, both exporters write it out, and the ten-image /
  40 MB ceilings exist to keep the browser's storage from filling.
- The footer promises 文件只在这台设备上处理，不上传，也不需要账号, and
  `docs/adr/0005-no-outbound-requests.md` says a Tool that genuinely needs a
  server call **reopens the decision** rather than adding an exception to the
  header.
- The policy is `img-src 'self' blob: data:` with `connect-src 'self'`, and
  `e2e/no-outbound-requests.spec.ts` asserts the editor reaches nothing off this
  origin.
- The reference project is Nuxt + NuxtHub and has **no page-level CSP at all**;
  on Vercel it stores the blob URL and its `/images/[...pathname]` route is only
  the fallback for drivers with no public URL. What was asked for here — a
  public store read _through_ this origin — is not something the reference does.

## Settled branches

1. **The objective is the export, not the draft.** Success is "the exported
   Markdown carries short URLs and the document JSON carries no base64".
   Shareable documents, a document list and accounts are a different tree.
2. **The promise is reopened by a decision record, scoped to this Tool**
   (`ADR 0021`): what the site promises, what the header still enforces, and
   what the store's public access costs. The footer sentence and the README
   change with it; the no-outbound gate keeps its absolute claim for every other
   Tool and narrows this one to "same-origin only".
3. **The policy header does not move.** No third-party host is named; the read
   route is the exception, and it is an exception with an edge (one file, one
   path prefix).
4. **Trust model: the server re-decides.** The client's sniff is a hint. The
   endpoint re-checks the magic bytes, the per-file ceiling and the content
   type, refuses a foreign `Origin`, and stores under a random suffix. Residual
   risk (a public bucket usable as an image host) is accepted and written down;
   the platform's own quota is the backstop.
5. **The document stays local; the pictures do not.** Drafts stay in IndexedDB,
   images become remote objects, and the asymmetry is said out loud in the
   interface rather than papered over. Signed URLs are rejected: expiry would
   turn a saved draft into broken pictures.
6. **The store is public, and that is irreversible.** Private was rejected
   because the exports must stay portable — a private object can only be read
   through a function, so every exported picture would work only while this site
   serves it — and because every render would then cost a function call.
7. **The browser talks only to this origin.** Upload is `POST` to our route,
   which calls the store server-side. Client-direct upload was rejected on three
   counts: it needs `connect-src https://vercel.com`, it needs a long-lived
   static token (`handleUpload` does not accept OIDC), and `onUploadCompleted`
   needs a publicly reachable callback.
8. **The document holds a path, not a location**: `src` becomes
   `/api/images/<pathname>`. One module owns the three spellings — document
   path, absolute export URL, and the import that accepts both — because the
   copy-and-paste round trip goes through `getHTML()`, and a second spelling in
   the JSON would need a second mapping in the parser.
9. **Normalisation happens in the browser, before the upload**: long edge ≤
   1600px, re-encoded to WebP, the original kept when the re-encode is not
   smaller, GIF untouched. It is what makes the request fit the platform's 4.5
   MB body limit, and it is why the admitted ceiling stays at 5 MB instead of
   dropping to 4 MB — the wire carries the normalised bytes.
10. **The block comes first** (the reference's shape): a placeholder atom is
    inserted the moment a file is chosen, dropped or pasted, before admission
    and before normalisation, so a refusal has a place in the document to be
    shown, with the rule's own sentence and a way to choose again.
11. **The placeholder is persisted.** It is part of the document JSON, so the
    draft writer stores it, the draft validator accepts it, both writers drop it
    (they recurse into children; an atom has none), and it parses from no HTML
    so a paste cannot resurrect a dead one.
12. **The live state lives outside the document**: a map keyed by the block's
    identity holds the stage and the abort controller. A block with no entry is
    the fourth state — 未完成 — which is what a reload shows and what an undo
    past a finished upload shows. The word is chosen to be honest in both cases.
13. **The block is composed from the Primitive layer**, never hand-drawn:
    `Spinner` is added through the generator, `Button` already carries the
    hit-area class, and icons stay literal Phosphor class names compiled at
    build time (no `lucide-react`).
14. **One read route**: streams the object,
    `Cache-Control: public, max-age=31536000, immutable` (pathnames are random
    and never rewritten), image content types only, `nosniff` and
    `default-src 'none'` on the response because it is user content served from
    our origin, 404 for a missing object or a non-image pathname.
15. **One write route**: multipart with one part named `file`; 403 foreign
    origin, 400 no file, 415 not an image, 413 too large; answers with the
    pathname and the same-origin path.
16. **A server layer is the only thing that reads the environment or the
    store.** The installed Next.js guide's three rules are the acceptance line —
    server-only, minimal data returned, authorisation stated — plus "only the
    Data Access Layer should access `process.env`". Route handlers are thin
    wrappers. `server-only` becomes a declared dependency, and the unit-test
    runner aliases it to an empty module the way the framework does.
17. **One seam, for the store**: a single module chooses the real store or an
    in-process fake by one flag, and the fake implements reads as well as writes
    so the gate drives the read route too.
18. **The task graph gains one passthrough**: the store id and the flag are
    runtime-only, so they are `globalPassThroughEnv` entries and not hash
    inputs; the public store host is inlined at build time and is already hashed
    by framework inference.
19. **The byte total retires; the count stays.** The 40 MB total existed to
    bound the document and the document no longer holds bytes; the ten-image
    ceiling remains and now counts placeholder blocks as reservations, so two
    fast drops cannot walk past it.
20. **Nothing is deleted from the store.** The editor has undo, and a document
    lives only in the visitor's browser, so a delete-on-removal would point a
    document at bytes that are gone while the server could not know which
    objects are still referenced. Orphans accrue slowly; a sweep is an open
    branch.
21. **Legacy base64 stays readable.** `allowBase64` remains true and nothing
    creates a `data:` URL. Migrating a saved draft's pictures on open is a
    separate decision.

## Open branches

- **Undo past a finished upload brings the block back** reading 未完成, and the
  bytes it came from are already stored. Accepted because the alternative — a
  block outside the history — was rejected in favour of the reference shape. If
  it annoys in use, the rework is to keep the finished upload's entry so the
  block can say "already uploaded".
- **The real store is covered by one manual pass, not by the gate.** With the
  substitution seam, the gate proves the path up to the seam. That sentence
  belongs in the decision record, or "the gate is green" will be read as
  "uploading works".
- **An orphan sweep needs the document to be known server-side**, which is
  exactly the asymmetry branch 5 accepted.
- **Migrating existing base64 drafts on open** — a background upload queue
  triggered by opening someone else's saved draft, with its own failure, quota
  and half-finished states.
- **A progress percentage** (needs XHR for the browser's leg only; `fetch` has
  no upload progress).
- **Whether the free tier's 1 GB is the right ceiling long-term** — about 300
  full documents after normalisation, and nothing recycles.

## Rejected branches, and why

- **Widening `img-src` to the store's host and pointing `<img>` at the blob
  URL.** The simplest possible design, and the most honest about where the bytes
  come from. Rejected because it makes the policy header name a third-party host
  — the one sentence the site's promise is enforced by — and because the owner
  asked for the read route.
- **A private store with the read route as the only way in.** Cleanest for
  privacy, but every exported picture becomes a URL that works only while this
  site serves it: worse portability than the base64 it replaces, which at least
  worked everywhere.
- **Signed URLs with an expiry** for private objects. A draft saved yesterday
  would show broken pictures today.
- **Client-direct uploads** (`upload()` + `handleUpload`): three page-level CSP
  allowances, a static read-write token, and a public callback URL that cannot
  exist in local development.
- **`putImage()` / the platform's write-time optimisation as the normaliser.**
  It cannot solve the problem it appears to solve: the original still has to
  arrive before the optimisation runs, and the request-body limit is what
  rejects the original. Keeping it would mean a ~4 MB admitted ceiling (a
  visible regression) and a transformation spent on every upload against a
  monthly quota.
- **The delivery-time optimiser (`/_next/image`) as the read path.** It is a
  request-driven transform of an already-hosted image; it would duplicate the
  read route, add transformation billing for pictures that are already
  display-sized, and needs a URL the framework generates rather than one we
  construct.
- **No placeholder block** (document unchanged until the bytes are stored,
  progress in the status line). Rejected by the owner for the reference's shape;
  the price is the persisted block, the validator entry and the undo wart above.
- **The placeholder outside the history** (`addToHistory: false`) or stripped
  from the draft. Rejected by the owner; these are the two repairs if the undo
  wart turns out to matter.
- **Delete on removal or on replacement.** Undo restores the node after the
  bytes are gone.
- **Keeping the 40 MB total** and charging it against stored bytes. Nothing in
  the document measures those bytes any more, and the number would then describe
  something the visitor cannot see.
- **A second normaliser on the server** (client for big files, `putImage` for
  the rest). Two answers to "what does the stored picture look like".
- **`export { POST } from …` as the route file.** Next finds handlers by module
  export; the wrapper is the shape the installed docs show, and the clever
  version buys nothing.
- **Hand-drawn block markup, or `lucide-react` for its icons.**
  `docs/adr/0018-one-component-layer.md` names the Primitive layer, and
  `docs/adr/0009-phosphor-icons-through-iconify.md` names the icon path.

---

# Rich Text Editor — a node selection's only surface (2026-12-02)

## The question

The owner used the built page and reported one state: pressing a picture draws
two floating bars around it — the picture's own 图片操作 panel and
the 选中文本的格式 row — one above and one below when the picture sits near the
top of the viewport, on top of each other lower down. The row had no subject
there, and on a phone the two bars competed for the same thumb.

The session's real question was narrower than "remove a bar": **when a selection
is a node rather than words, which surface owns it — and what was the sentence
already in `core/layers.ts` supposed to mean?** That file had recorded that the
page's two selection surfaces never appear for the same selection; #218 made the
sentence false and nothing re-read it. The tree settled over one round of four
questions the same day; its spec is #284, and the change is one branch and one
pull request.

## Settled branches

1. **The predicate is the selection's kind, not the picture's.** A
   `NodeSelection` draws no format row: that is a picture, an upload block, and
   — only inside the block handle's commands, for one transaction — a rule or a
   table. Inline marks live on text, so the row has no subject for a node
   selection; and one condition on the model's own fact covers the next atom the
   schema grows, where "not an image" would have to be extended every time. The
   image panel is that selection's surface, and neither component learns about
   the other.
2. **`Ctrl/⌘+K` on a node selection opens nothing.** The request is still
   recorded (the counter is unchanged) but the link-only state is caret-only by
   construction, and a link is a mark on text: the address field this press used
   to open could not have written anything to an atom. A dead control is the
   class this Tool keeps out, so the press is silent and the rule file says why.
3. **The Gate is the proof, at both ways into the state, and once on another
   atom.** The existing image-panel case already reaches a selected picture
   twice — the insert leaves the node selected, and a press selects it later —
   and both ends now assert the panel is drawn and the row is not in the
   document at all. A second case puts a file the rules refuse into the
   document, which leaves the upload block selected, reads the block's
   `ProseMirror-selectednode` class first and only then the row's absence — so
   what is proved is the predicate itself (the node selection's, not the
   picture's). No new seam, and no pure function: the condition's inputs are two
   booleans, matching the row's existing derived link-only state, which has no
   unit test either.
4. **The instrument's workaround retired with its cause.** The upload hook used
   to send a real right-arrow before reading an upload block's 换一个文件,
   because the row sat exactly on that button at 375×667 and the walk read 1×1
   (measured in #270's round). With the row no longer drawn for a node
   selection, the press and its helper are gone: leaving them would mask a
   regression of this rule instead of exposing it, which is the one thing a
   workaround must not do.
5. **The layer sentence was amended, not deleted.** `core/layers.ts` says the
   two selection surfaces never co-occur; the note now records that between #218
   and #284 they did, and that this change makes the old sentence true of them
   again. The handle remains the surface that legitimately shares the page with
   the row.
6. **Nothing geometric moved.** The same placement functions, the same band, the
   same eight-pixel gap and the same layer: the overlap disappeared because one
   of the two surfaces is no longer drawn, not because either was re-placed. The
   two clearance Claims keep their predicates, and their readings are unchanged.
7. **One commit, one reason.** The rule file, the README (three places), the QA
   checklist, the layer comment, the instruments document and this note land
   with the code, because a rule whose file still says "a non-empty selection"
   is a rule the next session re-derives wrongly.

## Open branches

- **The upload block is asserted; a rule or a table is not, and cannot easily
  be.** The upload block's case above is a Gate case now, and the block's
  own 换一个文件 still has its instrument reading. A rule cannot be
  node-selected by a pointer press: its box is a one-pixel border, and a press
  at its centre rounds into the gap, where ProseMirror puts a `GapCursor` —
  recorded because the first attempt at gating the general rule tried exactly
  that and the selected class never appeared. The rule's and the table's node
  selections exist only inside the block handle's commands, for one transaction,
  so they are not states a visitor dwells in and are covered by the same
  predicate rather than by their own case.
- **A link on a picture does not exist and is not asked for.** If it ever is, it
  is a node attribute and its own panel control, not this row — the marks are
  not the place a link on an atom would live.
- **`Ctrl/⌘+K` on a node is silent, and it is a person's check.** A Gate case
  would have to assert an absence straight after a keypress, and that assertion
  passes before the page has had a chance to draw anything — the wrong shape for
  the tier. The QA checklist carries it as an unmarked item, and the rule file
  says why the press cannot do anything. If a writer ever wants feedback from
  that press, the place is a sentence owned by the key's request, not a surface
  that would put a dead field back on the picture.

## Rejected branches, and why

- **Hide only for pictures.** It couples the row to the panel's own test, and
  the next atom the schema grows — an upload block joined the Tool after the
  panel did, which is exactly how this defect arrived — repeats it one release
  later.
- **Keep the row and drop the marks, leaving the link action.** That is exactly
  the state `Ctrl/⌘+K` made: a field that cannot write to an atom, dressed as
  the answer to a press.
- **Draw the row disabled for a node selection.** This Tool's rule is against a
  disabled control with no reason; 重试 and 表格 are the precedents, and both
  are absent or absent-and-one-state rather than disabled.
- **A pure "should the row be drawn" function with its own unit test.** Its
  whole input is two booleans derived from one selection; the existing link-only
  derivation has carried the same shape, untested, since #253, and the Gate
  holds the behaviour a visitor can see.
- **Coupling through `useSelectedImage`, or a `hidden` prop from the page.** The
  page would then know a surface's internals, and the row's own rule would live
  in two files instead of one.
- **An instrument Claim that the row is absent for a node selection.** Existence
  is behaviour, and the tier rule gives that to the Gate; the instrument owns
  where a surface is drawn once it exists.
- **Deleting the `core/layers.ts` sentence instead of amending it.** The
  invariant is still worth stating, and the amendment records the window in
  which it was false so the next reader does not re-litigate it.

---

# Rich Text Editor V7 — 转换为 joins the selection row (2026-12-06)

## The question

The owner reported that a writer who has just selected a sentence has no way to
change _what the line is_: the row that follows the words offers six inline
marks and the link, all of which act on the words, and the only 转换为 is the
block handle's — three presses and a pointer trip to the margin, and on a phone
a small target beside the text. The template this Tool was written against puts
the same action in the selection menu itself.

The session's real question was narrower than "add a seventh control": **which
of the Tool's existing entrances to the twelve conversions should the selection
get, and what does one more control cost a row that was already at its cap on a
phone?** Three facts shaped the answer. The twelve rows were already a single
filter over the command table, drawn by one shared list in two places, so a
third reader was a placement question rather than a data question. The row's
placement arithmetic (`core/selection-toolbar.ts`) is about the _box_ the row is
drawn in, so a control that makes the box's content longer does not move it. And
the Tool has a recorded rule against a control that cannot act: a node selection
draws no row at all (#284), which is why the trigger has no second state.

The tree settled in one round on 2026-12-06. Its spec is **#286**, and the
change is one commit on `spec/286-selection-convert`.

## Settled branches

1. **One control, at the row's leading edge.** A 44px icon-only 转换为 before
   the six marks, behind the row's own hairline, with the glyph
   `ph--arrows-left-right-bold` rather than a `text-*` mark: the row already
   carries five `text-*` marks and this must not read as a sixth. The
   widest-scope action is the first thing a writer reads, and the row's
   placement code is untouched.
2. **The twelve rows are the command table's, not a second list.**
   `conversionCommands()` — the same `convertsBlock` predicate and the same
   order the block menu's submenu and the slash menu's group draw, so a
   construct added to the table appears in all three surfaces with no second
   edit. No disabled rows: where a command cannot apply, the library's toggle
   answers false without writing a wrong document, and the row disappears
   entirely for a node selection.
3. **The shared value list renders them, inside a registry popover.**
   `ValueMenuList` draws the rows, their `aria-current`, the arrow walk and the
   open focus; the popover supplies placement, the layer and the outside press.
   There is no fourth renderer of a row. The one thing the list did not own was
   its height, so it gained the optional `className` seam `SlashMenu` already
   had (#258), and the cap lives on the list's own `role="menu"` element — the
   element the Instrument reads and the element the falsification injection
   names.
4. **The selection is the subject.** The menu runs the command table's own
   executor on every block the selection touches. A mixed selection marks
   nothing because TipTap's own active test requires the matched node ranges to
   cover the whole selection — that is the library's answer, not a rule added
   here. The row in force is derived rather than listed: the six non-heading
   rows name their node in `block`, the six heading rows need their level as
   well, and `core/commands.ts`'s `headingLevelOf` reads the level↔id mapping
   backwards from the one `headingCommand` already uses. The candidate is the
   **outermost** convertible node the selection starts in, so a paragraph inside
   a list item or a quote marks the list or the quote; the table's test still
   decides a mixed one.
5. **The word is declared once.** 转换为 moves to `core/copy.ts`; the block
   menu's row plan, `SLASH_MENU_GROUP_LABEL.convert` and the new trigger's
   accessible name all read it, and the block module's one-word alias was
   removed with it. The row keeps its own name 选中文本的格式 — a block
   construct is a format of the selected text — because renaming it would move
   two gate locators, the Instrument's declaration and three documents for no
   reader's gain.
6. **The menu opens downward and caps itself.** No `side` is set, so Radix's
   default puts it below the trigger — the one direction that cannot run into
   the pinned row's band, because the row sits under the trigger by
   construction. Collision avoidance is then turned off
   (`avoidCollisions={false}`), which the brief did not name and the built page
   demanded: with it on, the popper measures the twelve uncapped rows, finds
   528px does not fit below, and flips the menu above the trigger, where it
   covers the pinned row and the selected words (measured at 1024×900: menu at y
   3..443, the row's card ending at 342). Start-aligned, 4px offset, 8px
   collision padding, capped at the available height the popper measured for the
   chosen side and scrolling inside itself: the block card's answer to a menu
   taller than a phone. Covering the selection while it is open is accepted — it
   is transient, the link field already does it from this row, and the row
   itself still never covers the words.
7. **The close rule is 块操作's three-way rule**, minus the submenu's ArrowLeft
   because this list has no parent menu: a commit leaves the canvas focused (the
   command focused it), Escape returns the focus to the trigger, an outside
   press leaves it where the visitor put it. The open focus is the first row,
   with Radix's own container focus prevented so the list's mount focus wins the
   race.
8. **The width cost is recorded rather than solved.** The row's content grows by
   about 61px. Above 768 it still fits its column; at 360 / 375 / 390 it was
   already at or past its cap (box widths 344 / 359 / 374 against 375px of
   content). The control does not push only the link behind the swipe: 高亮 is
   the sixth mark and its right edge lands at about x 378, so at 360 and 375 its
   scroll windows end at 351 and 366 and it is now partly outside the row's own
   scroll window, where it used to be fully visible; at 390 (window ending
   at 381) the six marks still fit and only the link is behind the swipe. That
   is the exchange, not a defect: leading with the control is what makes it
   reachable at all, while trailing it would have kept the seven existing
   controls where they were and shipped the new one invisible on every phone.

## Open branches

- **Whether the row still reads as one row at a phone width** is a visual
  judgement, not a claim. The Instrument prints the row's box at all five widths
  (`selection-toolbar-clearance`) and the gate presses every control at its
  coordinates, but the feel of one control leading six marks, and of a
  twelve-row menu under a thumb, is a person's manual pass.
- **A selection inside a table cell** marks 正文: the table is no conversion
  construct, so the outermost convertible ancestor is the cell's paragraph. No
  case asserts it; if it ever matters, the question is whether the menu should
  mark anything there at all.
- **Deep nesting** — a quote inside a list, a list inside a quote — is answered
  by the outermost-convertible-node rule but no gate case walks it. The two
  surfaces that already read a block's type (`block-submenus`) read the
  top-level node instead, so the two answers could disagree for such a
  selection; the row's own preferred reading is the block the conversion would
  act on. **A selection wholly inside one container whose inner blocks differ is
  not the mixed case**: two paragraphs in the same quote, or two items of the
  same list, mark that container — the outermost convertible node is the
  container — and that is deliberate and consistent with 块操作, which names the
  top-level block. The menu marks nothing only when the selection crosses two
  different top-level constructs, as the document's title block and a body
  paragraph converted to 标题 2 do.
- **One state is reachable and accepted**, recorded so it is not re-derived as a
  bug: a text selection survives a press on the block handle (the handle is a
  popover anchor and never touches the editor's selection), so the row can be
  drawn while 块操作's 转换为 submenu is open — two menus with the same name,
  one acting on the named block and one on the selection.
- **The reference's AI group, image and table bubble menus** are outside this
  tree; nothing here makes them closer or further away.

## Rejected branches, and why

- **The reference's self-renaming trigger** (the button that says the construct
  in force). It needs the caret's block-type read the pinned row retired (#251),
  and its width would change with the block type — moving the row's measured box
  and, on a phone, which controls are visible. The menu already names the value
  in force with `aria-current`.
- **The reference's ten-row list at four heading levels.** The document and both
  exports hold six, and the Tool names all six on every surface; the reference's
  own surfaces disagree about the number, and that defect was closed here
  (#234).
- **Retiring or reordering any of the six marks.** They are the row's original
  subject and its most-used action; the conversion control leads and the row
  scrolls at phone widths, which is the answer the row already had.
- **A hand-drawn menu** (a list of buttons with its own open focus, Escape and
  outside press). The registry popover owns those, and the shared list owns the
  rows and keys; a hand-drawn fourth surface is exactly the drift the three
  existing surfaces were consolidated to prevent (#238, #259).
- **Trailing the control to keep the seven existing controls where they were.**
  It keeps the old visibility and ships the new control invisible on every
  phone.
- **A second word for the selection's conversion** ("turn this line into" as
  opposed to the block menu's 转换为). Three subjects, one action: one word is
  how one list is learned once, and the Tool already records that lesson (#248).

---

# Rich Text Editor V8 — the slash trigger leaves the start of the paragraph (2026-12-10)

## The question

The owner reported that `/` opens the command menu only at the start of a body
paragraph, while the template this Tool was written against opens it after a
space anywhere in a line. The request was to make `/` work "at any position",
with that template as the reference.

The reference's own behaviour is narrower than its README's "type `/` anywhere":
Nuxt UI passes only `char: '/'` to TipTap's Suggestion, so the library's
defaults stand — `startOfLine: false` and `allowedPrefixes: [' ']`, which is a
text-node start or an ASCII space, in any text block, with no `allow` gate. Two
axes were hiding under "any position": where in the line, and in which block.
This Tool's `allow` was answering both, and the second answer is what keeps
every menu row applicable to the line it lands on.

The tree settled in two rounds, 2026-12-06 and 2026-12-10. Its spec is #294; it
changes one sentence of #208's spec ("Typing `/` at the start of a paragraph"),
which stays closed as the record of the original gesture.

## Settled branches

1. **The prefix is a line start or a space, and that is the reference's actual
   rule.** `startOfLine: true` retires. The plugin is reconfigured with
   `startOfLine: false` and `allowedPrefixes: null`, and `allow` calls one pure
   predicate: the character before the `/` is absent (the block's first
   position, including the position after a hard break, which begins a new line)
   or Unicode whitespace. `\s` minus U+FEFF: a byte-order mark is not a space.
2. **The predicate is the Tool's, not the library's `allowedPrefixes: [' ']`.**
   That default anchors on a text node's start rather than a paragraph's line
   start, so a slash typed after a mark boundary mid-line would open the menu;
   and it knows only the ASCII space, so a full-width space would not. The rule
   file's sentence has to be true exactly, so the predicate lives in `core/`, is
   unit-tested, and `allow` reads it.
3. **The vertical scope is unchanged: a top-level paragraph.** Headings
   (including the document title), list items, quotes, table cells and code
   blocks keep their slashes as text. The reason is the one the old `allow`
   carried: every row must be applicable to the line it acts on. A heading as a
   `listItem`'s first child violates the schema (`listItem` is
   `paragraph block*`), so the row would delete the typed query and write
   nothing — the reference's unguarded trigger has that defect today, and parity
   with a defect is not parity with a behaviour. **Amended 2026-12-10 (the #299
   slice)**: the vertical scope is now a paragraph or a heading at any depth — a
   list item's first paragraph, a quote's or a table cell's paragraph and a
   heading nested in a quote or a cell all open the menu — while the document
   title and a code block keep their slashes as text. The title is the first
   top-level heading, the rule `documentTitle` already read, not the first
   top-level node when that node happens to be a heading. The sentence above is
   kept because its reason is the shape of the fix rather than an argument for
   the narrow scope: the schema defect is real, so widening needed the `can`
   filter the branch below named as the blocker. In the widened scope a row the
   caret's block cannot take is absent rather than disabled (the Tool's record
   is `rules.md` §斜杠菜单), and the menu's surface — its fifteen rows for a
   top-level paragraph, groups, labels, roles, arrow keys, Enter, Escape, cap,
   scroll and placement — did not change.
4. **A conversion still acts on the whole line, and the slash is a control
   gesture.** Only the typed `/query` is deleted; the caret's block is then
   converted in place, so text before the slash and text after the caret stay in
   the converted block: `前面 /h1 后面` becomes one heading-1 line. The insert
   rows (分隔线, 图片, 表格) keep splitting at the caret, because they insert a
   node rather than replace the line's construct. That is the reference's
   behaviour and the meaning `convertsBlock` already had.
5. **Only the half-width `/` triggers.** A full-width `／` stays text; the open
   branch below says what would change that.
6. **An empty match hides the menu, and a later match brings it back.** A query
   that matches no row unmounts the menu instead of drawing
   the 没有匹配的命令 sentence; the suggestion session stays active, so
   backspacing the typo into a matching query remounts it, and a space or Escape
   ends it. That is the reference's behaviour. `SLASH_MENU_EMPTY`, the empty
   branch in `SlashMenu` and the sentence's entry in
   `core/__tests__/copy.test.ts` retire with it.
7. **No geometry changes.** The menu's placement, cap and rows are untouched,
   and the Instrument's `slash` hook still reaches the state: it types `/` at
   the body paragraph's first line, which is still a line start, so the
   `slash-menu-box` claim and the rows' hit-area reading are unchanged.
   `insertDefaultTable` keeps its `Home` press for the same reason.
8. **The rule's sentence is amended where it is stated, in the same change.**
   `rules.md` §斜杠菜单 (the trigger sentence, the vocabulary list's copy of it
   and the retired empty sentence), the Tool's README (the trigger sentence, the
   file-map line and the keyboard walkthrough), `qa-checklist.md` (the "slash
   inside a sentence" item), the e2e helper's `insertDefaultTable` comment and
   the Instrument's `slash` hook comment ("at the start of a body paragraph" was
   the only place, not the place it types). The Gate gains a case that a space
   prefix opens the menu mid-line and a case that a query matching nothing hides
   the box and a backspace into a match brings it back; the near-miss case keeps
   its absence assertion with a new reason and gains `https://`, `12/06` and
   `and/or`.

## Open branches

- **A full-width `／`** is text. Most Chinese IMEs keep `/` half-width; if a
  writer's IME emits `／`, the trigger needs a second character and a measured
  IME pass.
- **Whether the menu opens or filters mid-composition** with a Chinese IME is
  unmeasured. TipTap's suggestion state computes matches while `view.composing`
  is true, so a composition string may open it; the QA checklist's composition
  item is about Enter applying a row, not about opening, so a real-device pass
  decides whether an IME guard is needed.
- **Widening the vertical scope** to list items, quotes and cells needs a
  `can()` filter that drops the rows the caret's block cannot take, or the menu
  deletes the query and writes nothing. That is a slice of its own, not a
  configuration change. **Closed by #299**: the filter is the executor map's
  counterpart in `editor/execute.ts` — one `can` per executed id, drawn from
  TipTap's own `can()` so the schema decides, applied to the slash menu's rows
  in `items` — and eligibility is one pure predicate in `core/slash-scope.ts`.
  The menu opens in a heading, a list item, a quote and a cell; a heading offers
  no list rows — a decision rather than a `can()` answer, because a dispatched
  `toggleList` would clear the heading to a paragraph before wrapping, which is
  not the conversion the row names — and a list item's first paragraph offers no
  heading, 引用 or 代码块 rows; a list item, quote or cell's paragraph offers
  the subsets that act there; the title — the first top-level heading, as
  `documentTitle` reads it — and a code block keep their slashes as text. The
  three insert rows stay wherever an insert can land, because a block inserted
  into a text block splits it. The rule file, README, QA checklist and this note
  moved with it.
- **The reference's AI, mention and emoji groups** are outside this Tool's
  command table and this tree.

## Rejected branches, and why

- **Keeping `startOfLine: true` and adding a second trigger.** Two plugins would
  race for the same `/` and the same keystrokes, and the menu would have to know
  which one opened it.
- **Triggering after any character** (`allowedPrefixes: null` with no
  predicate). URLs, dates, paths and `and/or` open the menu; the owner chose the
  reference's whitespace prefix over the loose reading of "any position".
- **Using the library's `allowedPrefixes: [' ']` as the rule.** It is a text
  node's start or an ASCII space, not a paragraph's line start or a Unicode
  whitespace; the rule file's sentence would not be true.
- **Triggering in every text block with no filter** (the reference's vertical
  scope). It inherits the silent schema failure above; parity is not worth a row
  that deletes the typed query and writes nothing.
- **Splitting the line at the slash when a conversion applies.** It
  gives 转换为 a second meaning, needs a rule for which text follows the new
  block, and contradicts the block menu and the selection row, which both
  replace the named line's construct.
- **Keeping 没有匹配的命令.** The owner chose the reference's immediate close.
  The cost is recorded rather than accidental: a typo now looks like the menu
  vanishing, and the only feedback is that nothing applies.
- **Ending the suggestion session on no match instead of hiding the box.**
  Backspacing a typo back into a match is the reference's behaviour and the one
  a writer expects; ending the session would make the menu reopen only on a new
  slash.
- **A second predicate in the extension, or the rule file as its first copy.**
  One pure function in `core/`, unit-tested; the rule file states the sentence
  it implements.

---

# The instruments' knowledge — comments, a skill, or the doc set (2026-12-11)

## The question

The six instrument scripts carried roughly 2,400 lines of comments. ADR-0019 had
moved their rules into the Design doc set but deliberately left the usage block,
each Claim's prose, every per-function reason and the comment-shaped lines
inside the page-side expressions beside the code. The scripts could no longer be
read as code, and none of that prose was reachable by an agent trigger. The
owner asked for zero comments in the scripts and for the knowledge to move into
a skill. The tree settled over one round; the spec is #308, the slices
#309–#312.

## Settled branches

1. **The six scripts are code only.** No comment line, including the
   comment-only lines inside template literals, and no `oxlint-disable`
   directive: the App's lint config turns `no-console` off for the three scripts
   that print, because a script's output is its result.
2. **A model-invoked, repository-scoped skill, `instruments`, carries the
   knowledge.** Its description carries the trigger branches (run either
   instrument; add a Claim, page, section, hook or reading; read a red run or
   diff a fingerprint; change what is measured; explain a script); `SKILL.md`
   carries the run recipe and a routing table; references carry the code map,
   each Claim's prose, the per-function and per-wait reasons, and the expression
   arithmetic. The skill is English; the design module stays Chinese.
3. **The design module keeps the rules.** What each instrument reads, how a
   Reading is taken, the shared semantics, what each refuses to read, and the
   exit-1 conditions stay there; the skill points at it rather than restating
   it.
4. **The manifest replaces the pointer line.** `instruments.manifest.json` maps
   each script to a module section; the doc check reads it in both directions
   and resolves the section as an existing heading, which reverses ADR-0019's
   "the anchor is not read" deliberately.
5. **A check keeps the convention.** `scripts/check-instrument-comments.mjs`
   tokenizes the scripts, fails on any comment and on any comment-only line in a
   template literal, reads the manifest rather than a second list, and has a
   falsification mode for both shapes.
6. **The move is proved as a move.** Comment trivia was removed with the
   TypeScript scanner, the line count stayed the same before formatting, every
   non-comment token stream and all 324 expression programs equal the pre-purge
   scripts, the hit-area sweep and `--falsify` print byte-identical output, and
   two fingerprint captures of one build are byte-identical and compare
   `ALL IDENTICAL`.
7. **No dependency and no new CI step.** CI is still the eight steps; the new
   check joins the existing Docs step, and the gate's fast list.
8. **ADR-0022 supersedes ADR-0019's "what deliberately stayed".** ADR-0019 is
   marked superseded and keeps its history; ADR-0022 records the reader split
   and the rejected alternatives.
9. **A formatter normalization was caught and repaired, not accepted.** Removing
   the comments let Oxfmt collapse the rich-text-editor `controls` array, which
   dropped its trailing comma — one real token difference in an otherwise
   token-identical move. The array is grouped into three blocks (shell, row,
   rail) with blank lines, which keeps it multiline, keeps the comma, and is
   formatter-clean. The evidence is the token comparison, not "the diff looks
   like comments".

## Open branches

- **The skill's prose is held by review.** No check can read a reference and say
  it is still true; the manifest catches a missing script or section, the
  falsification mode catches a guard that cannot fail, and the instrument's
  numbers catch a reading that moved.
- **The reference set is large.** `references/touch-targets.md` is the bulk; a
  later split by hook group is possible if a reader's path through it grows
  worse than one file.
- **The no-comments check uses TypeScript 7's scanner API.** The driver is small
  but not a public, stable export; a TypeScript upgrade may need it rechecked
  rather than assumed.
- **The manifest's section resolution is heading existence, not text identity.**
  A heading rename fails the check (intended); a section that keeps its heading
  and changes its meaning is still a review finding.

## Rejected branches, and why

- **Keep the comments and maintain them by hand.** The owner asked for zero; the
  scripts read as documents; the prose was unreachable by trigger.
- **Move everything into the design module** (ADR-0019's own rejected option).
  The module would become a second Claim registry and the run/edit reader would
  be sent to the rule reader's file. The skill is the reader-specific
  destination.
- **Keep the first-line pointer as one exception.** "No comments" with one
  comment is a preference; the manifest keeps the two-way guarantee without it.
- **A user-invoked or router skill.** The agent must reach it on its own; a
  slash command would spend cognitive load for a run recipe, and a router would
  add a second call for one skill.
- **No no-comments check.** A convention enforced by memory decays; the check is
  falsifiable, so it cannot quietly stop matching anything.
- **A line regex for comments.** The scripts contain `http://`, selectors and
  whole programs inside template literals; a regex fails on strings or misses
  comments. The scanner is what makes the rule checkable.
- **An exception for `oxlint-disable-next-line`.** It is still a comment; the
  lint config states the exception once for the directory instead.
- **Accept the one trailing-comma token change** as a formatter-only difference.
  The proof was token equality; accepting the change would have made "only
  comments were removed" false. Grouping the array keeps the token stream and
  the formatter clean.
- **Leave `touch-targets.mjs` in one reference file.** The per-script references
  are keyed by the function or section the comment sat beside; one file would
  lose the code map's shape.

---

# One mechanism per comment — the reader cut, and the sweep (2026-12-11)

## The question

The owner asked for the repository's comments to be handled properly:
classified, deduplicated, and each kind of knowledge put where it belongs —
mechanism in the source, constraints in the agent rules, architecture and
rationale in the documentation. The measurement found 3,611 comments and 15,840
lines across 302 first-party files; of the 150 comments that name a document,
129 repeat a reason the document already states, 13 state a reason that exists
in no document, three cite a path that does not resolve, three cite the wrong
authority, and one states a mechanism the design doc set has since recorded as
false. The tree settled in one round; the spec is **#314** and the slices are
**#315–#325**.

## Settled branches

1. **The cut is the reader, not the content.** A piece of knowledge has one home
   chosen by who reads it: the line (one sentence of mechanism), the export's
   JSDoc (contract facts), `AGENTS.md` / the design doc set / the Tool's
   `rules.md` (rules for the next editor), an ADR / these notes / the design
   module (why it is shaped this way), or a skill (an agent that must act
   without opening anything).
2. **One mechanism, one sentence.** The sentence says what the code cannot show;
   a second sentence is a document that has not moved yet.
3. **JSDoc is a spelling, not a category.** The shape rule binds `//` and
   `/** */` alike; only the contract allowance distinguishes an export, and no
   tool in this repository reads a tag.
4. **The vendored Primitive layer carries no comment.** Its six deviation
   statements move to the components module, where a regeneration cannot delete
   them.
5. **A pointer names a path from the repository root.** An anchor is resolved as
   an existing heading, slugged the way GitHub slugs it; a bare ADR id, an issue
   number and a bare file name are not paths. Resolution is mechanical; whether
   the target states the sentence is review's.
6. **The sweep is a move in three batches.** The 13 reasons that exist nowhere
   else land in their receiving document first; the 129 duplicates shrink to a
   sentence plus a pointer; the six defects are repaired in the batch that
   touches their file. The evidence is a comment-only diff and a deleted reason
   matched to a sentence in the document that owns it.
7. **The rule has three homes, none restating another.** `AGENTS.md` holds the
   hard lines, the model-invoked `code-comments` skill holds the test, and
   `docs/adr/0023-a-comment-carries-one-mechanism-and-knowledge-has-a-home.md`
   holds the model, the measurements and the sweep.
8. **Only the pointer rule is checkable.** It lands as
   `pnpm check:comment-pointers`, in the gate's fast list and CI's Docs step,
   with the same in-memory falsification run as the other source checks. "This
   restates the code" and "this reason is in the wrong home" stay review's,
   permanently.
9. **Language is unchanged.** Comments, ADRs and the skill are English; the
   design doc set stays Chinese, and a pointer crosses the boundary without
   translation.

## Batch 1 result

The 13 reasons of branch 6 landed as **8 moves plus the source-rule guard's own
record**. The original 13-row list was not saved, so this is a re-derived pass
over the post-repair tree; each row is a source comment whose reason now has a
document that states it.

| source                                                                                              | receiving document                                 |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `apps/web/src/tools/rich-text-editor/RichTextEditor.tsx` (canvas typography and the focus ring)     | `apps/web/src/tools/rich-text-editor/rules.md`     |
| `apps/web/src/tools/rich-text-editor/RichTextEditor.tsx` (the 720px reading measure)                | `apps/web/docs/design/layout.md`                   |
| `apps/web/playwright.config.ts` (two workers, not one per core)                                     | `docs/adr/0012-playwright-for-the-browser-gate.md` |
| `apps/web/src/app/layout.tsx` (the scheme script's attribute mismatch)                              | `apps/web/docs/design/colour.md`                   |
| `apps/web/src/components/site-header/site-header.tsx` (the decorative mark)                         | `apps/web/docs/design/components.md`               |
| `apps/web/src/lib/site.ts` (a page's metadata replaces what it inherits)                            | `apps/web/docs/adding-a-tool.md`                   |
| `apps/web/src/tools/image-converter/core/__tests__/failures.test.ts` (stricter than the copy rules) | `apps/web/src/tools/image-converter/rules.md`      |
| `scripts/assets.py` (the 1320×990 floor written twice)                                              | `apps/web/docs/design/assets.md`                   |

The guard's own 50-line rationale is the ninth: it moved to
`docs/adr/0024-the-source-rule-guard-is-a-text-scan.md` before its comment
shrank (#319). The difference between 13 and 8 is classification under the
topic-and-mechanism test, not a missing move: the re-derived pass read the
remaining five as reasons the post-repair tree already states in the document
that owns their topic.

## The post-sweep baseline (2026-12-11)

The census is `pnpm census:comments` (`scripts/comment-census.mjs`). It walks
the surfaces the pointer check governs — `apps/web/src` without its generated
directory, `apps/web/e2e`, `apps/web/scripts`, `scripts`, and the five config
files — and prints comment lines, pointer comments and the longest comment block
per surface. It reuses the shared reader, so its comments are the check's
comments: a line counts once however many comments cover it, and a pointer
comment is a comment whose line range holds at least one `pointersOf` pointer.
It is a report, not a check: it exits 0, it is not in `scripts/gate.mjs`, and it
is not in CI. Its only exclusion is `apps/web/src/components/ui`; the pointer
check reads the same surfaces and the same exclusion. The report is
deterministic: two runs on the same tree print identical output.

The baseline run, after the review fixes:

| surface                         | comment lines | pointer comments | longest block |
| ------------------------------- | ------------- | ---------------- | ------------- |
| `apps/web/src`                  | 6921          | 204              | 26            |
| `apps/web/e2e`                  | 3000          | 25               | 28            |
| `apps/web/scripts`              | 8             | 0                | 8             |
| `scripts`                       | 167           | 9                | 9             |
| `.github/workflows/ci.yml`      | 35            | 7                | 1             |
| `apps/web/next.config.ts`       | 31            | 1                | 12            |
| `apps/web/playwright.config.ts` | 47            | 3                | 15            |
| `apps/web/vitest.config.ts`     | 20            | 1                | 8             |
| `lint-staged.config.mjs`        | 4             | 0                | 4             |
| total                           | 10233         | 250              | 28            |

The line-based count this replaces was approximately 9,777 comment lines across
267 files on the governed surfaces, and the pointer check reported 267 pointers
in 272 files when the sweep finished. The scanner count replaces the line count
at its first run: a block comment counts every line it covers, where the
line-based reading was an estimate, so 10,233 is the baseline from now on. After
#330 the check counts the census's own header and the shared reader's own file:
`pnpm check:comment-pointers` reports 269 pointers on stdout and 275 files
checked on stderr (#337); the reader carries no pointer, so the refactor moved
the file count only.

The baseline is a point in time, not a ceiling, and not a ratchet: nothing reads
it and no check compares against it. Escalation is a policy rather than a build
item. A quarter whose census shows **more than 10 % growth over the baseline**,
or **more than 20 % across two consecutive quarters**, triggers consideration of
a diff-scoped shape check — new comments only, report-only first, with a
decision record of its own. Until then the census is information.

## Open branches

- **The remaining note surface is governed, not swept.** The 107 paragraphs of
  ten lines or more that cite no document keep their current shape; the rule
  binds the next comment written there.
- **The non-export JSDoc mass is governed, not swept.** 6,734 lines sit in that
  bucket; this change gives it a verdict, and a later batch would apply it.
- **A pointer can resolve and still lie.** A document that renamed its subject
  or dropped the sentence passes the check; only a reader or a reviewer catches
  it. Green means "every cited path exists", never "the comments agree with the
  docs".
- **The check does not resolve a bare file name or a bare ADR id.** The rule
  says they are not paths; extending resolution to them would manufacture
  failures in prose that names a file in passing.
- **Regenerating the Primitive layer itself** stays the separate work it already
  was; this change only makes the directory safe to regenerate.

## Rejected branches, and why

- **Zero comments everywhere, as ADR-0022 did for the instruments.** The scripts
  had no export surface; `src/` has 626 exported symbols whose 4,399 JSDoc lines
  a caller reads, and the sample found none of them worth deleting.
- **Keep the reasoning in code and maintain it by hand.** ADR-0019's 27
  duplicated passages rotted twice; 129 of 150 pointer comments already
  duplicate a document, so a reason with two homes has two answers to "where do
  I edit it".
- **Require a pointer on every comment.** Only two of the 150 are pointer-only
  today; the rule would manufacture pointers, and the broken ones show the
  failure mode is a stale target, not a missing one.
- **A baseline or ratchet.** The repository has no baseline mechanism and its
  checks refuse to falsify on a red tree; a fifth kind of mechanism to avoid a
  decision is the sediment this change is about.
- **An oxlint rule.** The installed linter has no rule that can see "this
  restates the code"; its comment-named rules are content and style rules, none
  enabled here.
- **Leave JSDoc on non-exported symbols out of scope.** It is 42.5 % of the mass
  and mostly the mechanism sentence the rule keeps; excluding it would leave the
  largest bucket with no verdict.
- **Move the reasoning into the design doc set wholesale.** That set is Chinese
  and UI-shaped; a comment's reader is standing at a line of TypeScript, and the
  reader cut sends each sentence to the home that is already the right one.
- **A comment-length check, a JSDoc generator, or JSDoc tags.** Each is a
  mechanism the repository does not have and no reader asked for; the shape rule
  is held by the skill and by review.
