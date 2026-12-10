#!/usr/bin/env node
// The rules this script implements — what it reads, how a Reading is taken, what it does not read, and every exit-1 condition — are in apps/web/docs/design/instruments.md#touch-targets.
/**
 * The touch-target instrument: the hit area of every `.touch-target` control, measured
 * in a real browser.
 *
 * Usage — the browser has to be running already, and one command starts it (#303):
 *
 *   pnpm build && pnpm --filter @toolbox/web start -p 3111
 *   pnpm --filter @toolbox/web instrument-browser
 *   pnpm --filter @toolbox/web touch-targets [baseUrl]
 *   pnpm --filter @toolbox/web touch-targets --falsify [baseUrl]
 *
 * The sections, under the banner a dispatch names — grep for the banner, never for
 * a line number:
 *
 *   cases and thresholds the five cases, the two pointers, the probe's constants, and every threshold
 *   page hooks           the six pages, the state each declares, what each must carry
 *   readings             the shared fixture, the walk, and every expression a claim reads
 *   claims registry      the pointer to `touch-target-claims.mjs`, and the runner that reads it
 *   falsification table  the injection, and the run that applies the table
 *   runner               the argv switch: the sweep, or `--falsify`
 *
 * CI does that launching for you: the `Hit areas` step in `.github/workflows/ci.yml`
 * starts the server and calls `instrument-browser` with its runner's flags, on the
 * build the gate just drove — a threshold nobody runs is not a check
 * (`apps/web/docs/design/log.md` item 3, 2026-09-30). The launch command exists once,
 * in `apps/web/scripts/instrument-browser.mjs` (#303).
 *
 * `CDP_PORT` overrides the debugging port, for the browser and the instrument alike.
 */
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { connect } from "./cdp.mjs";
import {
  CLAIMS,
  FALSIFY,
  FALSIFY_PAGE,
  coverageProblems,
  falsificationRoster,
} from "./touch-target-claims.mjs";

// ===== cases and thresholds =====

const CASES = [
  { height: 900, width: 360 },
  { height: 667, width: 375 },
  { height: 900, width: 390 },
  { height: 900, width: 768 },
  { height: 900, width: 1024 },
];

/**
 * The site's own `sm`, in pixels (Mantine's `sm` is 48em, Tailwind's `md` is
 * 48rem — the same 768): below it a tool page keeps its one-column layout, at or
 * above it the cover generator's editor and canvas sit side by side. The layout
 * assertion expects *this*, rather than reading which breakpoint the page happened
 * to pick — taking "narrow" from the page's own `flex-direction` would let the
 * check ratify any band, including the wrong one.
 */
const NARROW_BELOW = 768;

/**
 * The two pointers the site keeps apart — "窄屏 and 触屏 are two things"
 * (`apps/web/docs/design/layout.md`) — and what each is measured for.
 *
 * Every width runs the desktop one first, because that is the strict case for the
 * 44px rule: the touch branch is allowed to grow a control (`@media (hover: none)`
 * takes the Image Converter's drop-zone button to 50px), so a control can pass as
 * a phone and fail as a narrow desktop window. The narrow widths are then measured
 * again as the phone, because that is the device the rule is written for and no
 * other check looks at it.
 *
 * **`touch` is the whole of how the phone is emulated, and that was measured rather
 * than assumed (#130).** Until then this list carried `{ name: "hover", value:
 * "none" }` and `{ name: "pointer", value: "coarse" }` for `setEmulatedMedia` — and
 * those two features are *not* in the protocol's emulatable list: with both sent,
 * the page still reports `matchMedia('(hover: none)').matches === false`, so no
 * claim in this file had ever read a phone. `Emulation.setTouchEmulationEnabled`,
 * which is what DevTools' own device mode flips, does move them, and it is turned
 * back off for the desktop pass rather than left on for the next case.
 */
const POINTERS = [
  { label: "", touch: false },
  { label: " (touch)", narrowOnly: true, touch: true },
];

/**
 * Both schemes: the toggle swaps a moon for a sun, and the two icons could differ
 * in size, which would move the control it sits in.
 */
const SCHEMES = ["light", "dark"];

/**
 * The probe's resolution: a 44px span reads 43.
 *
 * Not an error: whole pixels hold 43 interior sample points for a 44px span
 * (`apps/web/docs/design/instruments.md`, 读数的语义), and the incoming
 * layer's overlay is 46px so the walk still reads 43
 * (`.touch-target::after`). One name for the number, read by the `hit-areas`
 * claim's floor, the block submenus' rows and the sweep's closing line, so a
 * new claim cannot restate 43 wrongly.
 */
const SPAN_RESOLUTION = 43;

/**
 * How many steps the walk may take outwards before it gives up: 120 each way,
 * so one axis stops reading at 241 however wide the control is. Interpolated
 * into `WALK`, which is a template literal, so the page-side expression carries
 * the number rather than a host binding.
 */
const SEARCH_LIMIT = 120;

/**
 * The whole-pixel rule, as the page-side expression it is: the walk and the
 * landing both answer in whole pixels, so a control whose box sits on a
 * fraction is landed on one before it is measured (#91). Written as source
 * because `WALK` and `MEASURE` are template literals, and interpolated into
 * both so the rule is stated once.
 */
const WHOLE_PIXEL = "Math.round";

const PREVIEW_MAX_SHARE = 0.45;

/**
 * The slash menu's cap, as the surface that places it passes it (#258).
 *
 * 22rem is 352px at this site's 16px root, and 7rem is the 112px of room the
 * viewport guard leaves, so the cap is never taller than a 400px window. These are
 * written here rather than read off the page on purpose: the page's `max-height` is
 * what the claim measures, and a threshold taken from the value under test could
 * never fail.
 */
const SLASH_MENU_CAP = 352;
const SLASH_MENU_VIEWPORT_GUARD = 112;

/**
 * The 转换为 menu's own height ceiling, and the height its rows ask for (#286).
 *
 * 12 is the command table's `convertsBlock` conversion rows — 正文, 标题 1–6, the
 * three lists, 引用 and 代码块 — and 44 is the row height the shared value list
 * draws, the same 44px box every other row of that list carries (`SPAN_RESOLUTION` is the
 * probe's 43px floor, not a row height). Both numbers are written here rather than
 * read off the page: the list's `max-height` is what the placement gives it and
 * what the claim is about, and a threshold taken from the value under test could
 * never fail — the rule the slash menu's own cap records just above.
 *
 * `CONVERT_MENU_NATURAL` is the height the twelve rows ask for when nothing caps
 * them. A window with less room than that below the menu's own top must be given a
 * menu shorter than it; a window with at least that room may leave the list at its
 * natural height. That is the half a finite but too-large cap cannot satisfy, and
 * it is why the claim does not need to read the cap back.
 */
const CONVERT_MENU_ROWS = 12;
const CONVERT_MENU_ROW_HEIGHT = 44;
const CONVERT_MENU_NATURAL = CONVERT_MENU_ROWS * CONVERT_MENU_ROW_HEIGHT;

// ===== page hooks =====

/**
 * The six pages, and the controls each one has to carry **by name**.
 *
 * A page whose controls only exist after a file is dropped names the input that
 * takes it in `fileInput`; a later claim that needs the page list to scroll also
 * names how many copies of the shared fixture it takes, in `fileCount` (#200).
 * `layout` asks for the cover generator's two-column check (see `LAYOUT`);
 * `pinned` says the page's result row is the subject of the `pinned-action-row`
 * claim; `selection`, `image`, `table` and `slash` declare the states the selection
 * toolbar, the image panel, the conditional 表格 control and the slash menu have to
 * be read in; `image` declares the file input, the panel and the picture that
 * `image-panel-clearance` reaches (see the
 * rich-text-editor entry); `sections` says the page's controls live in an editor that
 * shows one panel at a time, so each section names its own and each is visited
 * (#91). A section declares two dimensions of "its own": `carriers` (selectors whose
 * matches must carry the hit-area class) and `presence` (`.show` — the panel that
 * must be showing — and `.hidden` — the ones that must not be). The page-level
 * names still have to be there for every section — the shell, and the tab row
 * itself, which is the new must-carry control.
 *
 * A control no name identifies cannot be checked by name at all, so a page — or one
 * of its sections — may declare `carriers`: selectors whose matches must carry the
 * hit-area class (#106). That class is what makes a control visible to this
 * Instrument, so losing it is a failure rather than an absence — and each declared
 * selector must match at least one element, because a selector that matches nothing
 * would guard nothing and tell nobody.
 *
 * `outgoing` names the regions `no-outgoing-layer` scans on this page, and it is the
 * one declaration here that *grows* as the round proceeds: it starts as the frame's
 * anchors on a page whose body has not moved, gains a region in the ticket that moves
 * that region, and reaches `body` in the ticket that makes the whole page true. A page
 * that declares nothing is held to `body` (`context`), which is the strictest reading
 * rather than a silence.
 */
const PAGES = [
  {
    controls: ["切换到"],
    name: "home",
    // The whole document since #167: the frame moved in #163, the cards with it, and
    // this ticket moved the hero — so there is one layer on this page too.
    outgoing: ["body"],
    path: "/",
  },
  {
    controls: ["切换到", "回到首页"],
    name: "not-found",
    // The whole document, because the whole document is the frame on this page.
    outgoing: ["body"],
    path: "/no-such-page",
  },
  {
    /*
     * The second Tool's page. #164 re-derived this page's declarations for the two
     * regions it moved: the five format labels are controls the Instrument can name
     * (each is a `<label for>` stretched across its row, so it both owns the click
     * and says what it is), and 选择文件 — the page's primary action — is named here
     * for the first time. It was never in this list because the outgoing layer's
     * `FileButton` drew it without the hit-area class, so the Instrument could not
     * see it at all: the control a file is handed to was the one control the check
     * could not miss (#81's shape, found again here). #166 named 转换 and the ZIP with
     * it, and declared the download links as carriers, for the same reason — a 28x20
     * line of text is under this site's floor, and its class is the only thing that
     * makes it visible to this Instrument.
     *
     * `convert` is what makes the page's *own* reading possible: the outputs, the
     * progress line and the failures only exist after a Batch has run, and this is
     * the ticket that claims the whole document (#166). So the page is driven to the
     * state its last region lives in — the same thing the cover generator's page
     * does when a claim opens a tab or picks a ratio — and then the claims read it.
     */
    controls: [
      "切换到",
      "返回首页",
      "选择文件",
      "PNG (.png)",
      "JPEG (.jpg)",
      "WebP (.webp)",
      "AVIF (.avif)",
      "BMP (.bmp)",
      "转换",
      "清空",
      "移除",
      "打包成 ZIP 下载",
    ],
    // The links are named by the file they download, which is a name this Instrument
    // cannot write down in advance (it is derived from the source's own name), so
    // they are declared by selector: every match must carry the hit-area class.
    carriers: ["a[download]"],
    convert: true,
    fileInput: "input[type=file]",
    name: "tool",
    // The whole document: after #166 there is one layer on this page, which is what
    // the claim is for.
    outgoing: ["body"],
    path: "/tools/image-converter",
  },
  {
    /*
     * The third Tool's page (#200). Every name below is fixed by the page rather
     * than by a row: the picker stays 选择图片 in both states, the row handle is
     * 拖动排序 on every row, and the remove control is 移除 on every row, because
     * twenty names for twenty rows cannot be declared. The three paper controls
     * are the radios' own visible text.
     *
     * `取消` is deliberately not declared. It exists only while a run is in
     * flight; `convert` drives the page to the finished state, where 取消 has
     * already unmounted and the download is the thing that arrived. A declared
     * name that cannot be found in the state the page is driven to is a failure,
     * and the run's in-flight controls are not what this Instrument measures.
     *
     * The page list has to be long enough to scroll, because the pinned action
     * row's claim reads the row's position while the list moves under it: one
     * fixture file leaves the page too short at 390x900. `fileCount` hands the
     * shared connection layer the same fixture eight times in one change, which
     * is eight rows at 1.5 M pixels each and under every one of the Tool's
     * limits. The same file eight times is enough: that claim reads position,
     * not names. Eight is measured from the page (see the pinned claim) rather
     * than guessed, and the list has to scroll at 360x900 too.
     *
     * The download link's text is stable, but the name it derives is the date
     * (图片-YYYY-MM-DD.pdf), which this Instrument cannot write down in advance:
     * so it is declared as a carrier, and every match has to carry the hit-area
     * class. A link that lost the class would leave the report in silence.
     *
     * `outgoing` is the whole document: this page has one layer.
     */
    controls: [
      "切换到",
      "返回首页",
      "选择图片",
      "转换",
      "清空",
      "移除",
      "拖动排序",
      "A4",
      "Letter",
      "原始尺寸",
    ],
    carriers: ["a[download]"],
    convert: true,
    fileCount: 8,
    fileInput: "input[type=file]",
    name: "image-to-pdf",
    outgoing: ["body"],
    path: "/tools/image-to-pdf",
    pinned: true,
  },
  {
    controls: ["切换到", "返回首页", "内容", "样式", "导出"],
    // The background image's file input, named by this site's own hook class. It used
    // to be `.mantine-Dropzone-root input[type=file]` — a selector written against the
    // outgoing library's markup, which #130 moved the drop zone out of, and a selector
    // that matches nothing guards nothing while the file it drops would never arrive.
    fileInput: ".cover-background-input",
    layout: true,
    name: "cover",
    // The whole document: this page has been the incoming layer's since #132, and the
    // frame joined it in #163.
    outgoing: ["body"],
    path: "/tools/cover-generator",
    sections: [
      {
        // The icon result rows are this page's only controls that no name identifies
        // (~50 of them, one per lucide result), so they are declared by their hook
        // class: losing it would take the whole list out of this Instrument's sight
        // without moving a pixel (#106). Since #129 the text fields, the weight and
        // the two icon switches carry `.cover-field` for the same reason — a field's
        // name is its `<label for>`, which the label helper does not read.
        carriers: [".cover-field", ".cover-icon-option"],
        controls: ["获取系统字体", "清除"],
        presence: {
          absent: [".cover-panel-style", ".cover-panel-export"],
          present: [".cover-panel-content"],
        },
        tab: "内容",
      },
      // Since #128 this section is drawn by the incoming layer too, and it is the
      // one that shows the *presence* dimension still means something: its controls
      // are seven sliders, four colour fields and two switches, and this Instrument
      // can name none of them — a field's name is its `<label for>`, which the label
      // helper does not read, and a slider's name is on the element the platform
      // names it on. They are declared as carriers by one hook class instead, and
      // `controls` names the four shadow-scope buttons, which do carry their own
      // text. `presence` still holds the section in both directions, which is the
      // side a name can never see: a panel leaking *in* rather than out (#107). That
      // the absence is real is the tabs unmounting the unpicked panel, since #117.
      {
        carriers: [".cover-field"],
        controls: ["全部", "文字", "图标", "无"],
        presence: {
          absent: [".cover-panel-content", ".cover-panel-export"],
          present: [".cover-panel-style"],
        },
        tab: "样式",
      },
      {
        // Since #117 this section is drawn by the incoming layer, and every control
        // in it carries the hit-area class — the registry's own sizes are 24 to 40px,
        // all under this site's floor. The names below are the ones this Instrument
        // can read off them: a ratio button's text, a scale button's text, the
        // download action. The two it cannot name are declared as carriers instead,
        // because a field and a switch are named by their `<label for>` — which is
        // what a screen reader uses and what this helper does not read (#106).
        carriers: ["#cover-filename", "#cover-transparent"],
        controls: ["1:1", "4:3", "16:9", "21:9", "1x", "2x", "3x", "4x", "下载 16:9"],
        presence: {
          absent: [".cover-panel-content", ".cover-panel-style"],
          present: [".cover-panel-export"],
        },
        tab: "导出",
      },
    ],
  },
  {
    /*
     * The fourth Tool's page (#206) with its toolbar (#207), the two surfaces that
     * only exist while something is being done to the document (#208), its exports
     * (#210), its draft (#209) and its import (#211).
     *
     * The canvas is not a `.touch-target`: it is the editing surface itself, its hit
     * area is the whole 720px reading measure, and an overlay across it would sit on
     * top of the platform's own caret placement. The 44px floor is about the small
     * controls around a document, not about the document. #172 is the same lesson
     * from the other side: an overlay is harmless only while nothing inside the
     * control needs the pointer.
     *
     * **The resting row is four controls since #251.** Above the canvas sit 撤销,
     * 重做 and 插入图片 in the middle, then the save status and 文件 at the right end,
     * plus 表格 only while the caret is inside a table (#250). That is the whole
     * declared list below: the shell's two, the row's four and the rail's two. The six
     * marks, the three lists, the 块类型 trigger, 链接, 引用, 代码块 and 分隔线 left
     * the row for the surfaces that already owned them — the slash menu, the toolbar
     * that follows a selection and the block handle — and they are not declared here
     * because this list means "present when the page loads". They are still measured,
     * through the surface each one moved to: the gate presses every moved command at
     * its coordinates, the `slash` hook below reads the menu the rows moved into, and
     * the rail's two menus are read by `block-submenus`.
     *
     * The document's own two sentences are painted `::before` (the placeholders), so
     * they are not controls and no name here can reach them.
     *
     * #209's save status beside 文件 is a sentence, not a control, so it does not
     * enter `controls`; the retry it adds in the failure state does not exist on the
     * page this Instrument opens, and declaring a name that is not there would make
     * the page fail for being in its normal state. The retry is still a real 44px
     * `<button>`, and the gate presses it at its coordinates after refusing a write.
     *
     * #208's two surfaces are transient in the same way: the slash menu exists only
     * between typing `/` and applying a row, and the selection toolbar only while
     * text is selected (it is not in the document at all otherwise — a node
     * selection draws its own surface, or none, since #284). The gate
     * presses them at their coordinates, and #251's `slash` hook reaches the menu's
     * rows with the same walk as every other control; nothing here names them,
     * because a name in this list is a control that must be there on load.
     *
     * #211's 导入 is a row in the file popover, and its confirmation is an alert
     * dialog that only exists after a file is chosen while the draft is non-empty.
     * Neither is declared here for #210's reason; the gate presses 导入 at its
     * coordinates, answers the dialog, and reads the imported blocks back. The row
     * and the two dialog buttons carry `.touch-target`, so a scan that catches them
     * open still measures 44px.
     *
     * #216's 插入图片 is an always-visible button in the middle, so it is declared
     * here; it is a real `<button>` that opens a hidden file input, and the input is
     * not a control a visitor presses. #217's 表格 used to be declared beside it as
     * one button in two states. Since #250 it exists only while the caret is inside a
     * table, so it is *not* declared here any more: `table` is the hook that reaches
     * that state — it types `/表格` into the body paragraph, applies the row, and
     * measures the control and the seven rows of its contextual menu with the same
     * walk as every other control (#250). The grid picker it used to open outside a
     * table was deleted with the size choice it offered.
     *
     * #216's refusal sentence is an `Alert` between the toolbar and the canvas, and
     * it exists only after a file is refused, so it is not declared either: a name
     * that is absent in the state this Instrument opens would fail the page for
     * being in its normal state. The gate reads that sentence instead.
     *
     * The cover (#212) is the homepage card's illustration and does not change this
     * page. `outgoing` is the whole document: this page has one layer.
     *
     * Two claims need a state this page is not in when it loads, and both are read
     * here rather than by the gate: geometry is what an Instrument is for
     * (`docs/adr/0012-playwright-for-the-browser-gate.md`). `selection` fills the
     * title block through a real input event and selects it, which is the only state
     * the selection toolbar exists in, so `selection-toolbar-clearance` can compare
     * the row's box with the selection's box. `image` names the file input behind
     * 插入图片, the panel that input's insert opens and the picture that panel edits:
     * the claim sets the input with the shared fixture, the insert leaves the new
     * image selected (#216), and `image-panel-clearance` compares the panel's box
     * with the picture's and the viewport. The gate used to read the panel's boxes;
     * this is where they moved (#215 review).
     *
     * #229's 块手柄 is an always-visible control, so it is declared by name like the
     * row's buttons, and `block` names the card it is measured against, the rail's
     * two controls and the two menus `horizontal-overflow` opens before it reads:
     * the block menu's trigger row, the menu itself and its 转换为 submenu. That
     * claim needs no state of its own: the handle is on the page from the moment the
     * editor is, and the caret starts in the first block.
     *
     * #236 adds 在上方插入, the rail's second control. It is always visible beside
     * the handle and carries `.touch-target` on its own button, so it joins the list
     * and the `block` hook; the claim then reads the whole rail — both buttons —
     * against the block and the viewport. The 插入内容 menu it opens is a transient
     * surface like the block menu's rows, so the gate presses it rather than this
     * Instrument declaring it.
     *
     * The rail's own block is found through the caret, not through the handle's top:
     * the viewport clamp can move the pair up to 48px off the block's top, so a
     * top-nearest walk can name the neighbour and pass while the rail overlaps its
     * own block. `block-handle-clearance` puts a caret in the first top-level block
     * in its own `prepare`, and the reading takes that block — the page's own
     * `hovered ?? caret`, with no pointer in this Instrument to make it hovered.
     *
     * #230 added two always-visible controls: 高亮, the mark group's sixth toggle, and
     * 对齐, a popover trigger whose name carried the value in force (`对齐：<当前>`).
     * #249 moved 对齐 onto the block handle as that menu's second submenu; #251 then
     * removed 高亮 and the rest of the marks from the row, so no formatting control
     * is declared any more. 对齐's three rows are reached by the `block` hook with
     * the named block's own alignment as the value in force (`block-submenus`), and
     * the marks are the selection toolbar's — the gate presses them there.
     *
     * #238 row 3 is the file menu: its four rows are transient too, and they were
     * the one cluster of controls this Instrument could not see at all — every other
     * transient surface has a gate that presses it, and nothing pressed these. They
     * still are not declared: `controls` is the page as it loads, and a name that
     * cannot be found there is a failure. `files` is the hook that reaches them —
     * press 文件, wait for the menu the trigger reports, read the four rows by name,
     * close it — and the reading is part of `hit-areas`, so every pass at every width
     * measures them like the controls they are (#238 row 3).
     *
     * #238 row 4 is the reading measure: the number 720px in the product document
     * had never been read against the site's 960px column. `reading` names the
     * column, the canvas card and the editable area inside it, and `reading-measure`
     * reads all three boxes at every width so the report prints where the text
     * really sits (the card's own `p-5` inset and 1px hairline, plus the block-handle
     * rail's 100px left inset below 952px, are part of the reading rather than noise).
     * It needs no state of its own: the card is on the page from the editor's first
     * paint.
     *
     * #251 moves the slash menu's rows into this Instrument's sight. They were the
     * one moved surface with no reading at all: a row behind `/` is a 44px control,
     * and the argument is the file menu's (#238 row 3). `slash` names the menu's
     * `role="menu"` list and `measureSlashMenu` reaches it the way a writer does —
     * the trigger typed into the body paragraph, the menu waited for by its own
     * name, every row brought onto the screen and walked with the same reading — then
     * takes the trigger
     * back out and puts the scroll where it found it.
     *
     * #251 also retires two claims with their subjects. `toolbar-scroll-end` and
     * its `scrolling` hook go with the middle scroll region: its predicate required
     * that region to overflow, so a four-control row would have reddened it by
     * construction rather than passed. `value-menu-width` and its `values` hook go
     * with 块类型's popover: it was the last popover trigger in the row, and the
     * claim's only subject left the page with it. 转换为 and 对齐 remain 块操作's
     * second column, read by `block-submenus`.
     *
     * #286 gives the selection row a leading 转换为. It exists only while text is
     * selected, so it is not in `controls` either; `convertMenu` is the hook that
     * reaches the row the way a visitor does — the `selection` probe, then the
     * trigger pressed by name — and `convert-menu-box` reads the menu's own box
     * against the viewport and against the height its own twelve rows ask for. Its
     * rows are the shared list's and are already measured twice by `block-submenus`,
     * so the claim reads the box and not a third walk of the same 44px.
     */ controls: [
      "切换到",
      "返回首页",
      "撤销",
      "重做",
      "插入图片",
      "文件",
      "在上方插入",
      "块手柄",
    ],
    name: "rich-text-editor",
    outgoing: ["body"],
    path: "/tools/rich-text-editor",
    /*
     * The pinned row above the canvas (#252). Its card is the row as the page draws
     * it, so its bottom edge is the usable top of the viewport that the three
     * clearance claims (`selection-toolbar-clearance`, `image-panel-clearance`,
     * `block-handle-clearance`) and the pinning claim read. The wrapper around it
     * has no anchor on purpose — the fingerprint's anchor is the card — so this
     * selector names the card rather than adding a second name for one region.
     */
    row: '[data-slot="rich-text-toolbar"]',
    block: {
      // The rail's two controls, the root menu, and the two rows that open a submenu
      // (#235, #249). The rows are selected by their own `aria-label` rather than by
      // `aria-haspopup`, because since #249 the menu has *two* items that open one and
      // the attribute alone no longer names which. The submenus are their named
      // `role="menu"` lists; a submenu's column is the list's own parent.
      align: '[aria-label="块操作"] [aria-label="对齐"]',
      alignMenu: '[role="menu"][aria-label="对齐"]',
      canvas: '[data-slot="rich-text-canvas"]',
      convert: '[aria-label="块操作"] [aria-label="转换为"]',
      handle: '[aria-label="块手柄"]',
      menu: '[aria-label="块操作"]',
      plus: '[aria-label="在上方插入"]',
      row: '[data-slot="rich-text-toolbar"]',
      submenu: '[role="menu"][aria-label="转换为"]',
    },
    files: {
      // The four rows, in the order the menu draws them. Since #261 they are the
      // registry menu's `role="menuitem"`, and the hook still reaches them the same
      // way: the trigger's `aria-controls` names the menu's own element, and the
      // `.touch-target` marker on each row is what is measured. The label is what
      // the page declares, so a renamed row is a name this hook cannot find rather
      // than a row that quietly goes unmeasured.
      //
      // `menu` is this menu's own element, not "any menu": three other `role="menu"`
      // surfaces live on the page, and a close detector that accepted any of them
      // would report the file menu as closed while it was still up.
      menu: '[role="menu"][aria-label="文件"]',
      rows: ["导入", "导出 Markdown", "导出 HTML", "清空"],
      trigger: '[aria-label="文件"]',
    },
    image: {
      input: '[aria-label="插入图片"] + input[type=file]',
      panel: '[aria-label="图片操作"]',
      picture: '[data-slot="rich-text-canvas"] img',
      row: '[data-slot="rich-text-toolbar"]',
    },
    upload: {
      /*
       * The block a chosen file is uploaded through (#270 user story 31). It is
       * not on the page as it loads: it exists between choosing a file and the
       * upload answering, and the refused state is the deterministic one — a text
       * file fails admission after the sixteen-byte sniff, so the block stays
       * with the rule's sentence and its 换一个文件 button. The canvas holds no
       * other `.touch-target` control, so this selector names the block's only
       * button and nothing else. The undo is the page's own control, pressed to
       * put the document back.
       */
      button: '[data-slot="rich-text-canvas"] .touch-target',
      input: '[aria-label="插入图片"] + input[type=file]',
      undo: '[aria-label="撤销"]',
    },
    reading: {
      // The site's own content column, the canvas card inside it, and the editable
      // area inside the card (#238 row 4). The editable area is named by the
      // editor's own accessible name (`EDITOR_LABEL`), not by ProseMirror's class:
      // the class belongs to the editor library, and this Instrument reads the
      // site's declarations (see the `reading-measure` claim).
      card: '[data-slot="rich-text-canvas"]',
      column: '[data-slot="tool-page"]',
      editable: '[aria-label="文档内容"]',
    },
    selection: {
      block: '[data-slot="rich-text-canvas"] h1',
      row: '[data-slot="rich-text-toolbar"]',
      toolbar: '[aria-label="选中文本的格式"]',
    },
    convertMenu: {
      // 转换为 in the selection row (#286). The trigger is the row's leading control,
      // the menu is the list it opens — named by the same word the block menu's
      // submenu uses, so the selector is scoped to the row's own trigger and not by
      // `aria-label` alone. The menu exists only between a press and a close, so the
      // hook reaches the state the way a visitor does and the reading is the list's
      // own box; the editable is where the selection that draws the row is made.
      editable: '[aria-label="文档内容"]',
      menu: '[role="menu"][aria-label="转换为"]',
      trigger: '[aria-label="选中文本的格式"] [aria-label="转换为"]',
    },
    slash: {
      // The menu `/` opens (#251), the one moved surface this Instrument had no
      // reading for. Its rows exist only between the trigger and a close, so the
      // hook reaches that state the way a writer does: the trigger typed into the
      // body paragraph, the menu waited for by this name, the rows read with the
      // same walk every other control is read with, then the trigger taken back out.
      // The menu's name is the component's own (`SLASH_MENU_LABEL`), so a renamed
      // region is a menu this hook cannot find rather than rows that quietly go
      // unmeasured.
      menu: '[role="menu"][aria-label="插入内容"]',
    },
    table: {
      // The 表格 control and its contextual menu (#250). Neither exists on the page
      // as it loads: the control renders only while the caret is inside a table, so
      // the hook reaches that state the way a visitor does — the slash menu's 表格
      // row, which inserts the documented 3 × 3 — and then measures the control and
      // the menu's seven rows with the walk every other control is read with. The
      // menu's rows are the same list `core/table.ts` gives the page, so a renamed
      // action is a name this hook cannot find rather than a row that quietly goes
      // unmeasured.
      canvasTable: '[data-slot="rich-text-canvas"] table',
      menu: '[role="menu"][aria-label="表格操作"]',
      rows: [
        "上方插入行",
        "下方插入行",
        "左侧插入列",
        "右侧插入列",
        "删除行",
        "删除列",
        "删除表格",
      ],
      slashMenu: '[role="menu"][aria-label="插入内容"]',
      trigger: '[aria-label="表格"]',
    },
  },
];

// ===== readings =====

const FIXTURE = fileURLToPath(
  new URL("../public/tools/image-converter/cover.jpg", import.meta.url),
);

/**
 * The file the refused-block reading drops (#270 user story 31).
 *
 * Admission refuses on the first sixteen bytes, so a text file named like an
 * image is the cheapest deterministic refusal there is: no timing, no network,
 * no store write, and the same answer at every width. It lives in the OS
 * temporary directory, which is where this repository keeps a scratch file, and
 * its bytes — not its name — are what the sniffer reads.
 */
const REFUSED_FILE = join(tmpdir(), "toolbox-touch-targets-refused.png");
writeFileSync(REFUSED_FILE, "这不是一张图片。");

/**
 * How a control is named — in one place, because two expressions need the exact
 * same rule: the measurement that lists them, and the wait that checks the names
 * have arrived. `aria-label` first (an icon-only control has no text), the
 * visible text otherwise. A name is matched as a *substring*, which is what lets
 * one expected name cover the colour switch's two labels (切换到深色 / 浅色).
 *
 * The expressions below — `LABEL` through `STICKY` — are JavaScript **inside**
 * template literals. None of them may contain a backtick — not even inside a
 * comment, because that is where the outer template ends: a `45dvh` written in a
 * comment here broke the whole file, and the way it fails (`Invalid or unexpected
 * token`, hundreds of lines below) names nothing (#108).
 */
const LABEL = `(el) => (el.getAttribute('aria-label') || el.innerText || '').replace(/\\s+/g, ' ').trim()`;

/**
 * How one control is read: does this pixel answer for it, how far does its own
 * answer reach from its centre, and what does it draw and declare.
 *
 * Shared as source because two expressions want the same reading — the page's own
 * sweep (`MEASURE`) and the file menu's rows (`FILE_MENU`, #238 row 3), which are
 * controls the sweep cannot reach because they only exist while the menu is open.
 * A second copy of this arithmetic is the drift this file exists to prevent, so
 * the walk lives here once and both expressions are built from it.
 *
 * It reads nothing about how the control arrived: the caller decides that. `MEASURE`
 * lands each control on whole pixels first (see its comment); the file menu's rows
 * cannot be landed one by one because the popover is fixed under the viewport, so
 * its hook lands the *trigger* before it opens the menu (see `FILE_MENU`).
 */
const WALK = `
  const hits = (el, x, y) => {
    const hit = document.elementFromPoint(x, y);
    return Boolean(hit) && (hit === el || el.contains(hit));
  };
  const span = (el, cx, cy, axis) => {
    // The centre arrives fractional and only the sampling points are rounded. Rounding
    // the centre first biases every step by up to half a pixel, and a walk that
    // requires both sides turns that into a hit area two or three pixels smaller
    // than the one that is really there: the cover generator's tab row sits at a
    // fractional top (an aspect-ratio pane above it decides that height), and 44px
    // tabs read 41 at 360 while reading 43 everywhere else (#91). A box on whole
    // pixels measures exactly as it did before.
    const px = ${WHOLE_PIXEL}(cx);
    const py = ${WHOLE_PIXEL}(cy);
    let offset = 0;
    while (
      offset < ${SEARCH_LIMIT} &&
      (axis === 'x'
        ? hits(el, ${WHOLE_PIXEL}(cx - offset - 1), py) && hits(el, ${WHOLE_PIXEL}(cx + offset + 1), py)
        : hits(el, px, ${WHOLE_PIXEL}(cy - offset - 1)) && hits(el, px, ${WHOLE_PIXEL}(cy + offset + 1)))
    ) {
      offset += 1;
    }
    return 2 * offset + 1;
  };
  const read = (el) => {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const after = getComputedStyle(el, '::after');
    const name = label(el);
    // A disabled control is not hit-testable *by construction* in the incoming layer
    // (its disabled variant sets pointer-events to none), so the walk would read
    // 1x1 off a box that is 44px tall and report a control nobody can reach as a
    // control that is too small. It is reported rather than walked, and the claim says
    // so out loud instead of leaving it out of the list (#130, first seen on the font
    // picker — and no backticks in this comment: the expression is a template literal,
    // and one would end it here rather than at the closing brace, #108).
    const disabled = el.disabled === true;
    return {
      control: el.tagName.toLowerCase() + (name ? ' "' + name.slice(0, 24) + '"' : ''),
      disabled,
      label: name,
      drawn: ${WHOLE_PIXEL}(rect.width) + 'x' + ${WHOLE_PIXEL}(rect.height),
      declared: after.width + ' x ' + after.height,
      x: disabled ? 0 : span(el, cx, cy, 'x'),
      y: disabled ? 0 : span(el, cx, cy, 'y'),
    };
  };
`;

const MEASURE = `(() => {
  const label = ${LABEL};
${WALK}
  const controls = [...document.querySelectorAll('.touch-target')].map((el) => {
    el.scrollIntoView({ block: 'center' });
    // Land the control on whole pixels before measuring it. Where a row's top falls
    // is a fraction — an aspect-ratio pane above it decides that height, and the
    // scroll offset adds its own — while the walk answers in whole pixels. Without
    // this, the same 44px control measures differently from one visit to the next:
    // the cover generator's tab row read 43 on one pass and 41 on the next, with
    // nothing on the page different but the scroll position (#91).
    const before = el.getBoundingClientRect();
    window.scrollBy(0, before.top - ${WHOLE_PIXEL}(before.top));
    return read(el);
  });
  return JSON.stringify({
    controls,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  });
})()`;

/**
 * The file menu's four rows, read while the menu is open (#238 row 3).
 *
 * They exist only while the menu is open, so nothing that runs on the page as it
 * loads can see them — which is why they are not in the page's `controls` list (that
 * list is the page as it loads, and a declared name that cannot be found in the
 * state the page is driven to is a failure). The hook beside this expression reaches
 * the state the way a visitor does — press 文件, wait for the menu, read, close —
 * and this is the reading taken in it.
 *
 * The menu is found through the page's own wiring rather than through a class or a
 * guessed id: the trigger says whether it is open (`aria-expanded`) and names the
 * content it controls (`aria-controls`). A row is still selected by name rather than
 * by its role: since #261 the rows are the registry menu's `role="menuitem"`, and the
 * name is what the page declares — the same name the gate presses and the Tool's rule
 * file records.
 *
 * The whole-pixel landing `MEASURE` does cannot happen on a row: the menu is fixed
 * to the viewport, so scrolling the page under it moves everything except the rows.
 * It happens on the trigger instead, before the menu exists (`measureFileMenu`), and
 * then the rows are laid out from whole pixels like every other control this
 * Instrument walks.
 */
const FILE_MENU = (files) => {
  const expression = `(() => {
  const label = ${LABEL};
${WALK}
  const trigger = document.querySelector(${JSON.stringify(files.trigger)});
  if (trigger === null) return JSON.stringify({ missing: '文件' });
  if (trigger.getAttribute('aria-expanded') !== 'true') return JSON.stringify({ open: false });
  const id = trigger.getAttribute('aria-controls');
  const menu = id === null ? null : document.getElementById(id);
  if (menu === null) return JSON.stringify({ open: false });
  return JSON.stringify({
    controls: [...menu.querySelectorAll('.touch-target')].map(read),
    open: true,
  });
})()`;
  assertNoDanglingInterpolation("FILE_MENU", expression);
  return expression;
};

/**
 * The 表格 control, read in the one state it exists in (#250).
 *
 * It is not on the page as it loads — the control renders only while the caret is
 * inside a table — so it cannot be in the page's `controls` list, which means "the
 * page as it loads". The hook reaches the state (`measureTableControl`), and this
 * expression is the reading taken in it: the control's own hit area with the same
 * walk every other control gets, then its press to open the menu.
 *
 * The control is landed on whole pixels before it is read, because the popover is
 * anchored to it and the menu's rows are laid out from its box; a control at a
 * fractional top reads short and hands its rows the same fraction. The landing is
 * done on the control rather than on the rows for the reason the file menu's hook
 * gives: a popover is fixed to the viewport, so scrolling the page under it moves
 * everything except the rows (#238 row 3).
 *
 * No backticks in here: the expression is itself a template literal (#108).
 */
const TABLE_CONTROL = (table) => {
  const expression = `(() => {
  const label = ${LABEL};
${WALK}
  const trigger = document.querySelector(${JSON.stringify(table.trigger)});
  if (trigger === null) return JSON.stringify({ missing: '表格' });
  trigger.scrollIntoView({ block: 'center', inline: 'center' });
  const before = trigger.getBoundingClientRect();
  window.scrollBy(0, before.top - Math.round(before.top));
  const control = read(trigger);
  // Focus, not a synthetic click: since #262 the rows are a registry menu, which
  // opens on pointerdown or on Enter and ignores a bare click event. The Enter that
  // opens it is dispatched outside this expression.
  trigger.focus();
  return JSON.stringify({ control });
})()`;
  assertNoDanglingInterpolation("TABLE_CONTROL", expression);
  return expression;
};

/**
 * The contextual menu's seven rows, read while the menu is open (#250).
 *
 * Each row is a `role="menuitem"` button over `.touch-target`, so the walk is the
 * one every other control gets: a 44px row reads 43 at the probe's resolution. The
 * menu has no scrolling of its own — seven 44px rows fit — but the rows are still
 * scrolled into view one at a time, the way the block menu's submenus are, because
 * a row that the popover's collision handling moved under another element would
 * read 1x1 otherwise.
 *
 * No backticks in here: the expression is itself a template literal (#108).
 */
const TABLE_MENU = (table) => {
  const expression = `(() => {
  const label = ${LABEL};
${WALK}
  const menu = document.querySelector(${JSON.stringify(table.menu)});
  if (menu === null) return JSON.stringify({ open: false });
  const card = menu.closest('[data-slot="dropdown-menu-content"]');
  if (card !== null) card.scrollTop = 0;
  const rows = [...menu.querySelectorAll('[role="menuitem"]')].map((row) => {
    row.scrollIntoView({ block: 'center' });
    return read(row);
  });
  return JSON.stringify({ open: true, rows });
})()`;
  assertNoDanglingInterpolation("TABLE_MENU", expression);
  return expression;
};

/**
 * The slash menu's rows and its own box, read while the menu is open (#251, #258).
 *
 * The menu is the page's own `/` surface: a `role="menu"` list named 插入内容,
 * appended to the body by the suggestion plugin and anchored to the caret. Its rows
 * are `role="menuitem"` buttons over `.touch-target`, so the walk is the one every
 * other control gets: a 44px row reads 43 at the probe's resolution.
 *
 * The menu is fifteen 44px rows and two headings — 726px — so on any viewport this
 * Instrument sweeps it is taller than the space below the caret, and its last rows
 * would answer `elementFromPoint` below the fold. Each row is therefore scrolled
 * into view before it is walked and landed on whole pixels first, the two steps
 * `MEASURE` gives every control (#91). Unlike a popover, which is fixed to the
 * viewport, this menu is positioned in the document: scrolling the page under it
 * moves it, so the row really is on screen when the walk starts. The whole reading
 * is one synchronous expression, before the menu's own `autoUpdate` re-anchors it to
 * the caret and the page comes back.
 *
 * Since #258 the menu is capped by the surface that places it, so its own box is
 * read too, before the walk moves it: its top against the pinned row's bottom edge,
 * its bottom against the viewport, its height against the cap. The box is the
 * `slash-menu-box` claim's reading; the fifteen rows are `hit-areas'`.
 *
 * No backticks in here: the expression is itself a template literal (#108).
 */
const SLASH_MENU = (slash, row) => {
  const expression = `(() => {
  const label = ${LABEL};
${WALK}
  const menu = document.querySelector(${JSON.stringify(slash.menu)});
  if (menu === null) return JSON.stringify({ open: false });
  // The state the menu's own position depends on, read before the walk: the walk
  // scrolls each row into view and would move the page under the reading.
  const context = (() => {
    const selection = window.getSelection();
    const range = selection === null || selection.rangeCount === 0 ? null : selection.getRangeAt(0);
    const caretRect = range === null ? null : range.getBoundingClientRect();
    const box = menu.getBoundingClientRect();
    const pinned = document.querySelector(${JSON.stringify(row)});
    return {
      band: pinned === null ? null : Math.round(pinned.getBoundingClientRect().bottom),
      box: {
        bottom: Math.round(box.bottom),
        height: Math.round(box.height),
        top: Math.round(box.top),
      },
      caret: caretRect === null ? null : { left: Math.round(caretRect.left), top: Math.round(caretRect.top) },
      menuTop: Math.round(box.top + window.scrollY),
      overflow: getComputedStyle(document.body).overflow,
      page: document.documentElement.scrollHeight,
      scrollY: Math.round(window.scrollY),
      viewport: window.innerHeight,
    };
  })();
  const rows = [...menu.querySelectorAll('[role="menuitem"]')].map((row) => {
    row.scrollIntoView({ block: 'center' });
    /*
     * The menu is capped and scrolls its own box since #258, so this scroll lands in
     * that scroller — and that scroller's offset has to be whole: a 44px row on a
     * fractional scrollTop reads 41 (#91). scrollIntoView leaves the fraction, so
     * the offset it chose is rounded before the row is walked; the page landing
     * below then puts the row itself on a whole pixel.
     */
    menu.scrollTop = Math.round(menu.scrollTop);
    const before = row.getBoundingClientRect();
    window.scrollBy(0, before.top - Math.round(before.top));
    return read(row);
  });
  return JSON.stringify({
    ...context,
    open: true,
    rows,
  });
})()`;
  assertNoDanglingInterpolation("SLASH_MENU", expression);
  return expression;
};

/**
 * What the page's declared selectors match, and whether each match carries the
 * hit-area class.
 *
 * `MEASURE` walks what *does* carry the class; this walks what *should*. The class
 * is the only thing that makes a control visible to this Instrument, so a control
 * that lost it draws exactly as it did and, when nothing else names it, leaves the
 * report in silence — which is the gap #106 is about. A declaration that matches
 * nothing fails rather than passes, for the reason #81 gives about a floor on a
 * count: a check that cannot see its own subject is not a check.
 */
const readCarriers = (selectors) => {
  const expression = `(() => {
  const label = ${LABEL};
  return JSON.stringify(${JSON.stringify(selectors)}.map((selector) => {
    const matches = [...document.querySelectorAll(selector)];
    return {
      selector,
      matched: matches.length,
      missing: matches
        .filter((el) => !el.classList.contains('touch-target'))
        .map((el) => el.tagName.toLowerCase() + (label(el) ? ' "' + label(el).slice(0, 24) + '"' : '')),
    };
  }));
})()`;
  assertNoDanglingInterpolation("readCarriers", expression);
  return expression;
};

/**
 * Which of a section's declared panels are *showing*, and the height each one has.
 *
 * "Showing" rather than "in the DOM", which is what makes this claim survive a
 * change of component layer. The outgoing library kept every panel element mounted
 * and hid the ones that were not picked with `display: none` — measured on the
 * production build, all three panels were present with the same classes whatever
 * the tab row said — while its `keepMounted={false}` kept the *contents* out. Since
 * #117 the cover generator's tab row is the incoming layer's, and an unpicked panel
 * is **not in the DOM at all**: it answers `matched: 0, showing: 0`, which this
 * reads exactly as it read the hidden one. What the claim actually asks is whether
 * another section's panel is *visible* while this one is open, and that question
 * has the same answer either way — which is why the layer could move without the
 * claim moving.
 *
 * The name check answers "are the controls this section names here"; this answers
 * the question a name cannot: "is this the section that is open, and is nothing else
 * showing". Every declaration is counted, so a section whose selectors all went
 * stale reports zeroes rather than silence.
 */
const readPresence = (presence) => {
  const expression = `(() => {
  const count = (selectors) => selectors.map((selector) => {
    const elements = [...document.querySelectorAll(selector)];
    const showing = elements.filter((el) => {
      const style = getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden' && el.getBoundingClientRect().height > 0;
    });
    return { selector, matched: elements.length, showing: showing.length };
  });
  return JSON.stringify({
    absent: count(${JSON.stringify(presence.absent ?? [])}),
    present: count(${JSON.stringify(presence.present ?? [])}),
  });
})()`;
  assertNoDanglingInterpolation("readPresence", expression);
  return expression;
};

/**
 * A guard over an emitter, so the mistake that shipped once cannot ship twice: after
 * interpolation, the page-side source must contain no `${` at all.
 *
 * Called by the emitters that interpolate — `readCarriers`, `readPresence` and
 * `FILE_MENU` — at the moment they build their expression, which is when the mistake
 * would be made. That is *not* "at load": `MEASURE`, `LAYOUT` and `STICKY`
 * interpolate only `LABEL`, which is itself a literal, so they cannot carry a
 * dangling one and are not wired to this. The cost is that a mistyped emitter is
 * caught when a claim first reads it, not before the browser is asked for.
 */
function assertNoDanglingInterpolation(name, source) {
  if (source.includes("${")) {
    throw new Error(
      `${name} still carries a \${...} after interpolation: the page would receive it as text`,
    );
  }
}

/**
 * The cover generator's two columns, which side of the breakpoint it is on, and
 * the preview pane's box.
 *
 * A swap written with `order` moves what a visitor sees without moving the DOM,
 * resizing anything or overflowing: on 2026-09-30 the editor column was first and
 * 320px wide from 768 to 991 with the preview pushed below all of it, and every
 * measurement this script already made stayed green (#80). So the boxes are read
 * directly — where the canvas is relative to the editor, and how wide each one is.
 *
 * The pane is read in the same pass because the cap (#90) is a claim about its box
 * rather than about a hit area, and because the pane's own width is what its height
 * comes from.
 */
const LAYOUT = `(() => {
  const editor = document.querySelector('.cover-editor-column');
  const canvas = document.querySelector('.cover-canvas-column');
  if (!editor || !canvas) return JSON.stringify({ missing: true });
  // The columns' own parent is the flex container: no guessing at "the first Flex
  // in main", and nothing to update if the page above them grows one.
  const flex = editor.parentElement;
  if (!flex || flex !== canvas.parentElement) return JSON.stringify({ missing: true });
  const box = (el) => {
    const rect = el.getBoundingClientRect();
    return { left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width) };
  };
  const pane = document.querySelector('.cover-preview-pane');
  const paneBox =
    pane === null
      ? null
      : { height: Math.round(pane.getBoundingClientRect().height), width: Math.round(pane.getBoundingClientRect().width) };
  return JSON.stringify({
    canvas: box(canvas),
    direction: getComputedStyle(flex).flexDirection,
    editor: box(editor),
    preview: paneBox,
    // The height the page has, not the height that was asked for: the cap this is
    // compared against is 45dvh, whose basis is the page's own viewport (#108).
    viewport: window.innerHeight,
  });
})()`;

const DROPZONE = `(() => {
  const box = document.querySelector('.cover-dropzone');
  if (box === null) return JSON.stringify({ missing: true });
  const hint = box.querySelector('.drag-hint');
  const input = box.querySelector('.cover-background-input');
  const style = getComputedStyle(box);
  return JSON.stringify({
    borderStyle: style.borderTopStyle,
    borderWidth: style.borderTopWidth,
    hintDisplay: hint === null ? null : getComputedStyle(hint).display,
    hoverNone: matchMedia('(hover: none)').matches,
    inputHeight: input === null ? null : Math.round(input.getBoundingClientRect().height),
  });
})()`;

const readOutgoing = (selectors) => {
  const expression = `(() => {
  return JSON.stringify(${JSON.stringify(selectors)}.map((selector) => {
    const scopes = [...document.querySelectorAll(selector)];
    const names = scopes
      .flatMap((scope) => [...scope.querySelectorAll('*')])
      .flatMap((el) => String(el.className ?? '').split(/\\s+/))
      .filter((name) => name.startsWith('mantine-'));
    return {
      selector,
      matched: scopes.length,
      count: names.length,
      found: [...new Set(names)].slice(0, 6),
    };
  }));
})()`;
  assertNoDanglingInterpolation("readOutgoing", expression);
  return expression;
};

const STICKY = `(() => {
  // The row's own anchor rather than the outgoing library's class name: since #117
  // the tab row is the incoming layer's, and data-slot is the name that survived the
  // swap (#126). No backticks in here — the expression is itself a template literal,
  // and one would end it here rather than at the closing brace (#108).
  const list = document.querySelector('[data-slot="cover-tab-row"]');
  if (list === null) return JSON.stringify({ missing: true });
  const pane = document.querySelector('.cover-preview-pane');
  const box = (el) => {
    const rect = el.getBoundingClientRect();
    return { bottom: Math.round(rect.bottom), top: Math.round(rect.top) };
  };
  const read = () => ({
    pane: pane === null ? null : box(pane),
    row: box(list),
    scrollY: Math.round(window.scrollY),
    viewport: window.innerHeight,
  });
  // Where the preview sits in the document, before any scrolling, so the caller can
  // tell a page long enough for the preview to reach its pinning offset from one too
  // short to get there.
  window.scrollTo(0, 0);
  const paneStaticTop = pane === null ? null : Math.round(pane.getBoundingClientRect().top);
  const reach = document.documentElement.scrollHeight - window.innerHeight;
  window.scrollTo(0, Math.round(reach / 2));
  const middle = read();
  window.scrollTo(0, document.documentElement.scrollHeight);
  return JSON.stringify({
    end: read(),
    middle,
    paneStaticTop,
    scrollable: reach > 40,
  });
})()`;

/**
 * The Image to PDF page's result row and the last row of the page list, read at
 * three scroll positions.
 *
 * The pinned row's pin is the bottom of the viewport, which only a page taller
 * than the viewport can exercise: at the top the row may already be stuck to the
 * bottom, at the middle it is the row a scroller sees, and at the bottom its own
 * place in the flow is what the browser has scrolled to. The flow position is
 * taken from the end, where the row is not sticking, rather than derived from a
 * sticky formula — a claim that re-implemented stickiness could agree with a
 * broken row. `last` is the last page row, the one the row must not sit over.
 *
 * No backticks in here: the expression is itself a template literal (#108).
 */
const RESULT_ROW = `(() => {
  const row = document.querySelector('[data-slot="pdf-result"]');
  if (row === null) return JSON.stringify({ missing: true });
  const rows = [...document.querySelectorAll('[data-slot="pdf-page-row"]')];
  const last = rows.length === 0 ? null : rows[rows.length - 1];
  const box = (el) => {
    const rect = el.getBoundingClientRect();
    return { bottom: Math.round(rect.bottom), top: Math.round(rect.top) };
  };
  const read = () => ({
    last: last === null ? null : box(last),
    row: box(row),
    scrollY: Math.round(window.scrollY),
    viewport: window.innerHeight,
  });
  window.scrollTo(0, 0);
  const top = read();
  const reach = document.documentElement.scrollHeight - window.innerHeight;
  window.scrollTo(0, Math.round(reach / 2));
  const middle = read();
  window.scrollTo(0, document.documentElement.scrollHeight);
  const end = read();
  // The row's own place in the document, read where the browser has scrolled its
  // flow position into the viewport — so this is layout, not stickiness.
  const flowTop = end.row.top + end.scrollY;
  return JSON.stringify({
    end,
    flowTop,
    middle,
    reach,
    scrollable: reach > 40,
    top,
  });
})()`;

/**
 * The selection toolbar's (`bar`) box, the box of the words it is following, and
 * the bar's own controls.
 *
 * The boxes are read off the rendered page: the row is the element the page names,
 * and the words are the DOM selection's own rectangle — a paragraph is taller than
 * its line of text, so comparing against the block would prove less. Since #252 it
 * also reads the pinned row's box: the row's bottom edge is the usable top of the
 * viewport, and a bar placed inside it is the defect the amended predicate exists
 * for. Since #291 it reads the bar's controls too — every `.touch-target` control
 * the page declares there, each one's accessible name and right edge — because the
 * bar scrolls sideways at 360/375/390 and the width record (#286) is about which
 * control a swipe pushes past the bar's own right edge. The controls are printed
 * rather than judged: the reading does not decide; the claim's predicate does.
 *
 * No backticks in here: the expression is itself a template literal (#108).
 */
const SELECTION_CLEARANCE = (selection) =>
  `(() => {
  const label = ${LABEL};
  const bar = document.querySelector(${JSON.stringify(selection.toolbar)});
  const block = document.querySelector(${JSON.stringify(selection.block)});
  const row = document.querySelector(${JSON.stringify(selection.row)});
  if (bar === null) return JSON.stringify({ missing: "toolbar" });
  if (block === null) return JSON.stringify({ missing: "block" });
  if (row === null) return JSON.stringify({ missing: "the pinned row" });
  const dom = window.getSelection();
  if (dom === null || dom.rangeCount === 0 || dom.isCollapsed) {
    return JSON.stringify({ missing: "selection" });
  }
  const barBox = bar.getBoundingClientRect();
  const words = dom.getRangeAt(0).getBoundingClientRect();
  const box = (rect) => ({
    bottom: Math.round(rect.bottom),
    height: Math.round(rect.height),
    left: Math.round(rect.left),
    right: Math.round(rect.right),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
  });
  // The bar's controls (#291): the .touch-target controls the page declares,
  // the accessible name and right edge of each, so the printed line can name
  // the ones the bar's own right edge cuts off. Nothing here decides anything;
  // the claim's predicate reads the boxes above.
  const barControls = [...bar.querySelectorAll('.touch-target')].map((control) => ({
    label: label(control),
    right: Math.round(control.getBoundingClientRect().right),
  }));
  return JSON.stringify({
    bar: box(barBox),
    barControls,
    row: box(row.getBoundingClientRect()),
    viewport: { height: window.innerHeight, width: window.innerWidth },
    words: box(words),
  });
})()`;

assertNoDanglingInterpolation(
  "SELECTION_CLEARANCE",
  SELECTION_CLEARANCE({ block: "", row: "", toolbar: "" }),
);

/**
 * The 转换为 menu's own box (#286).
 *
 * The menu is transient — it exists between the press on the selection row's leading
 * control and the close — so the reading is taken while the `measureConvertMenu` hook
 * has it open, before Escape puts it away. The subject is the list's own
 * `role="menu"` element: the rows inside it are the shared value list's, already
 * measured twice by the block menu's claim, so what this expression reads is the box
 * the visitor sees rather than a third walk of the same 44px.
 *
 * It reads the box and the viewport and **nothing else**: every threshold the claim
 * judges is a number this script owns, derived from the command table's twelve
 * conversion rows and the shared list's 44px row (`CONVERT_MENU_NATURAL`), not from
 * the page's `max-height`. A cap read back off the page is the value under test
 * answering its own question — the rule `slash-menu-box` records — and the
 * falsification injection removes exactly that cap, which is why the predicate has
 * to know what the cap should have been.
 *
 * The reading does not decide; the claim's predicate does.
 *
 * No backticks in here: the expression is itself a template literal (#108).
 */
const CONVERT_MENU_BOX = (convert) => `(() => {
  const menu = document.querySelector(${JSON.stringify(convert.menu)});
  if (menu === null) return JSON.stringify({ missing: "转换为" });
  const box = menu.getBoundingClientRect();
  return JSON.stringify({
    box: {
      bottom: Math.round(box.bottom),
      height: Math.round(box.height),
      left: Math.round(box.left),
      right: Math.round(box.right),
      top: Math.round(box.top),
    },
    viewport: { height: window.innerHeight, width: window.innerWidth },
  });
})()`;

assertNoDanglingInterpolation("CONVERT_MENU_BOX", CONVERT_MENU_BOX({ menu: "" }));

/**
 * The image panel's box, the picture it is drawn for, and the viewport.
 *
 * Both boxes are read in one expression, for the reason the selection claim reads
 * its two that way: the panel is placed from the picture's own rectangle, and two
 * evaluations could catch the page between the picture's move and the layout effect
 * that placed the panel against the old box. The panel is `position: fixed`, so both
 * rectangles are in viewport coordinates. The pinned row is read in the same
 * expression since #252: its bottom edge is the usable top of the viewport, and a
 * panel drawn behind the row is the defect the amended predicate exists for. The
 * reading does not decide; the claim's predicate does.
 *
 * No backticks in here: the expression is itself a template literal (#108).
 */
const IMAGE_PANEL = (image) => `(() => {
  const panel = document.querySelector(${JSON.stringify(image.panel)});
  const picture = document.querySelector(${JSON.stringify(image.picture)});
  const row = document.querySelector(${JSON.stringify(image.row)});
  if (panel === null) return JSON.stringify({ missing: "panel" });
  if (picture === null) return JSON.stringify({ missing: "picture" });
  if (row === null) return JSON.stringify({ missing: "the pinned row" });
  const box = (rect) => ({
    bottom: Math.round(rect.bottom),
    height: Math.round(rect.height),
    left: Math.round(rect.left),
    right: Math.round(rect.right),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
  });
  return JSON.stringify({
    panel: box(panel.getBoundingClientRect()),
    picture: box(picture.getBoundingClientRect()),
    row: box(row.getBoundingClientRect()),
    viewport: { height: window.innerHeight, width: window.innerWidth },
  });
})()`;

assertNoDanglingInterpolation("IMAGE_PANEL", IMAGE_PANEL({ panel: "", picture: "", row: "" }));

/**
 * The upload block's one control, read in the refused state (#270 user story 31).
 *
 * The block is not on the page as it loads — it exists between choosing a file
 * and the upload answering — so it is not in the page's `controls` list. The
 * `hit-areas` hook reaches the refused state (a text file admission refuses after
 * the sixteen-byte sniff) and this expression is the reading taken in it: the
 * button's own hit area with the walk every other control gets, and the words the
 * block is showing, so the report says which state the control was measured in.
 *
 * The button is landed on whole pixels before it is walked, the way `MEASURE`
 * lands every control: a row's top is a fraction, and the walk answers in whole
 * pixels (#91). No backticks in here: the expression is itself a template literal
 * (#108).
 */
const UPLOAD_CONTROL = (upload) => {
  const expression = `(() => {
  const label = ${LABEL};
${WALK}
  const button = document.querySelector(${JSON.stringify(upload.button)});
  if (button === null) return JSON.stringify({ missing: '换一个文件' });
  button.scrollIntoView({ block: 'center' });
  const before = button.getBoundingClientRect();
  window.scrollBy(0, before.top - Math.round(before.top));
  const block = button.closest('.node-imageUpload');
  const rect = button.getBoundingClientRect();
  const hit = document.elementFromPoint(
    Math.round(rect.left + rect.width / 2),
    Math.round(rect.top + rect.height / 2),
  );
  return JSON.stringify({
    at: { left: Math.round(rect.left), top: Math.round(rect.top) },
    blocks: document.querySelectorAll('[data-slot="rich-text-canvas"] .node-imageUpload').length,
    control: read(button),
    hit:
      hit === null
        ? null
        : hit.tagName +
          (hit.getAttribute('aria-label') ? '/' + hit.getAttribute('aria-label') : '') +
          (hit === button ? ' (the button)' : ' (not the button)'),
    scrollY: Math.round(window.scrollY),
    sentence: block === null ? '' : (block.textContent || '').replace(/\\s+/g, ' ').trim(),
    viewport: { height: window.innerHeight, width: window.innerWidth },
  });
})()`;
  assertNoDanglingInterpolation("UPLOAD_CONTROL", expression);
  return expression;
};

/**
 * The rail's boxes, the box of the block it names, and the viewport (#229, #236).
 *
 * The block is taken from the caret, not from the handle's top. The handle names
 * `hovered ?? caret`, and this Instrument never moves the pointer, so the table's
 * own fallback is the caret; its DOM selection is the page's statement of that
 * block. The top-nearest reading this replaces could name the neighbour whenever
 * the pair stood off a block near the top — since #266 it is centred on a block
 * shorter than itself, and the viewport and the pinned row clamp the whole pair, so
 * the handle's top is not the block's own line (#266). The midpoint/nearest-top
 * walk stays only as the fallback for a page that reaches this claim without a
 * caret.
 *
 * Its own box — not a text range — is what the clearance is measured against,
 * because the box contains the text and, unlike a range, still exists for an
 * image, a table or a rule the handle can name. Both of the rail's controls are
 * read: a second control must not be the one that starts covering text, and the
 * claim is about the pair. Since #252 the pinned row is read too: its bottom edge is
 * the usable top of the viewport, and a rail half-covered by the row is the defect
 * the amended predicate exists for.
 *
 * The claim's predicate only decides; this reading does not.
 *
 * No backticks in here: the expression is itself a template literal (#108).
 */
const BLOCK_HANDLE = (block) => `(() => {
  const handle = document.querySelector(${JSON.stringify(block.handle)});
  const plus = document.querySelector(${JSON.stringify(block.plus)});
  const canvas = document.querySelector(${JSON.stringify(block.canvas)});
  const row = document.querySelector(${JSON.stringify(block.row)});
  if (handle === null) return JSON.stringify({ missing: "handle" });
  if (plus === null) return JSON.stringify({ missing: "plus" });
  if (canvas === null) return JSON.stringify({ missing: "canvas" });
  if (row === null) return JSON.stringify({ missing: "the pinned row" });
  const editable = canvas.querySelector('[contenteditable="true"]');
  if (editable === null) return JSON.stringify({ missing: "editor" });
  const blocks = [...editable.children];
  if (blocks.length === 0) return JSON.stringify({ missing: "block" });
  const box = (rect) => ({
    bottom: Math.round(rect.bottom),
    height: Math.round(rect.height),
    left: Math.round(rect.left),
    right: Math.round(rect.right),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
  });
  const handleBox = box(handle.getBoundingClientRect());
  const plusBox = box(plus.getBoundingClientRect());
  // The DOM selection is inside the named block; climb from its node to the
  // editor's own child, which is the top-level block the rail acts on.
  const selection = window.getSelection();
  let tagged = selection === null || selection.anchorNode === null ? null : selection.anchorNode;
  if (tagged !== null && tagged.nodeType !== Node.ELEMENT_NODE) tagged = tagged.parentElement;
  while (tagged !== null && tagged.parentElement !== editable) tagged = tagged.parentElement;
  if (tagged !== null && tagged.parentElement !== editable) tagged = null;
  let active = tagged;
  if (active === null) {
    // No caret on the page: fall back to the handle's midpoint, then to the top
    // nearest the handle, which is the old reading's answer.
    const middle = (handleBox.top + handleBox.bottom) / 2;
    active =
      blocks.find((candidate) => {
        const rect = candidate.getBoundingClientRect();
        return Math.round(rect.top) <= middle && Math.round(rect.bottom) >= middle;
      }) ?? null;
    if (active === null) {
      let distance = Infinity;
      for (const candidate of blocks) {
        const gap = Math.abs(Math.round(candidate.getBoundingClientRect().top) - handleBox.top);
        if (gap < distance) {
          distance = gap;
          active = candidate;
        }
      }
    }
  }
  return JSON.stringify({
    block: box(active.getBoundingClientRect()),
    handle: handleBox,
    plus: plusBox,
    row: box(row.getBoundingClientRect()),
    viewport: { height: window.innerHeight, width: window.innerWidth },
  });
})()`;

assertNoDanglingInterpolation(
  "BLOCK_HANDLE",
  BLOCK_HANDLE({ canvas: "", handle: "", plus: "", row: "" }),
);

/**
 * The pinned row at the top, in the middle and at the end of the page (#252).
 *
 * One expression reads three scroll positions, because the row's place relative to
 * the viewport is what changes between them and each is read after the browser has
 * laid the page out at that scroll. `window.scrollTo` plus a synchronous
 * `getBoundingClientRect` is the same reading the sticky formula would produce: the
 * row is CSS-sticky, not React-positioned, so the reading does not need a frame to
 * settle — a `requestAnimationFrame` here would only make the hook slower without
 * making the geometry any truer.
 *
 * The editable area's width is read in the same three states, because the claim is
 * about the row *not narrowing* the words: a wrapper that adds an inset when it
 * pins would answer a smaller width at the scrolled positions than at the top. The
 * document's own scroll height and the computed `scroll-padding-top` are read too,
 * so the printed line says whether the page was long enough to pin the row and which
 * mechanism kept the caret clear.
 *
 * No backticks in here: the expression is itself a template literal (#108).
 */
const PINNED_ROW = (page) => `(() => {
  const row = document.querySelector(${JSON.stringify(page.row)});
  const editable = document.querySelector(${JSON.stringify(page.reading.editable)});
  if (row === null) return JSON.stringify({ missing: "the pinned row" });
  if (editable === null) return JSON.stringify({ missing: "the editable area" });
  const box = (rect) => ({
    bottom: Math.round(rect.bottom),
    height: Math.round(rect.height),
    left: Math.round(rect.left),
    right: Math.round(rect.right),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
  });
  const read = () => ({
    editable: { left: Math.round(editable.getBoundingClientRect().left), width: Math.round(editable.getBoundingClientRect().width) },
    row: box(row.getBoundingClientRect()),
    scrollY: Math.round(window.scrollY),
  });
  const height = document.documentElement.scrollHeight;
  window.scrollTo(0, 0);
  const top = read();
  window.scrollTo(0, Math.round((height - window.innerHeight) / 2));
  const middle = read();
  window.scrollTo(0, height);
  const bottom = read();
  return JSON.stringify({
    bottom,
    middle,
    padding: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0,
    scrollHeight: height,
    top,
    viewport: { height: window.innerHeight, width: window.innerWidth },
  });
})()`;

assertNoDanglingInterpolation("PINNED_ROW", PINNED_ROW({ reading: { editable: "" }, row: "" }));

/**
 * The caret's own line after the browser has scrolled it into view (#252).
 *
 * The caret's rectangle comes from the document's selection, not from a `caretRange`
 * this file would have to keep in step with ProseMirror: after typing into the
 * editor the DOM selection *is* the caret, and a collapsed range's own rect is the
 * line the browser scrolled to. The row's box is read beside it, so the predicate
 * compares the caret with the row the browser actually drew rather than with a
 * number the claim remembered.
 *
 * No backticks in here: the expression is itself a template literal (#108).
 */
const CARET_LINE = (page) => `(() => {
  const row = document.querySelector(${JSON.stringify(page.row)});
  if (row === null) return JSON.stringify({ missing: "the pinned row" });
  const selection = window.getSelection();
  if (selection === null || selection.rangeCount === 0) {
    return JSON.stringify({ missing: "the caret" });
  }
  const caret = selection.getRangeAt(0).getBoundingClientRect();
  return JSON.stringify({
    caret: {
      bottom: Math.round(caret.bottom),
      height: Math.round(caret.height),
      top: Math.round(caret.top),
    },
    padding: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0,
    row: {
      bottom: Math.round(row.getBoundingClientRect().bottom),
      top: Math.round(row.getBoundingClientRect().top),
    },
    scrollY: Math.round(window.scrollY),
  });
})()`;

assertNoDanglingInterpolation("CARET_LINE", CARET_LINE({ row: "" }));

/**
 * The row's two regions and the file trigger, against the row's own content box
 * (#253's review of #251).
 *
 * The row above the canvas is 60px and its right end is `shrink-0`, so the two rare
 * states that make the middle wider than its column — 表格 present, and the failure
 * sentence with 重试 — used to be drawn over the save status rather than measured by
 * anything. The page-level overflow claim cannot see it: the overflow stayed inside
 * the card. This reads what that claim needs to know instead: the card's content box,
 * each of its two children's boxes, the middle's own scroll geometry, and the 文件
 * trigger's box.
 *
 * #255 made the card hug its content, so the trigger's box is read against the row's
 * right content edge rather than against a fixed position: the card's box itself
 * grows until the column caps it, and the property the review fixed is that the
 * middle clips instead of pushing the end region out. The trigger is the last
 * control, so its right edge is the row's right content edge in every state unless
 * the middle has pushed it out.
 *
 * The comparison against the resting box keeps the three axes that do not move with
 * the row — width, height and top — and drops only `left`, the one axis the
 * content-width row moves. The edge clause alone would pass a `文件` squeezed to zero
 * width at that edge, so #255's review restores them. The resting state does not ask
 * for the edge at all: the end group carries no right padding and 文件 is its last
 * control, so the two coincide by construction, and the clause could only go red once
 * something were added after it — a reading that cannot fail, removed rather than
 * kept (#255's review). What can fail at rest is the middle overflowing, and that is
 * read directly.
 *
 * The children's boxes are read as `getBoundingClientRect` gives them, which is the
 * layout box rather than the painted one: a child that overflows its *region* is
 * clipped by that region, so what says "drawn outside the row" is the region's own
 * box leaving the card, plus the region's `overflow-x` when its content does not fit.
 * That pair is the predicate; a box alone would report the scroll region's own
 * overflow as a child drawn over its neighbour.
 *
 * No backticks in here: the expression is itself a template literal (#108).
 */
const ROW_FIT = (page) => `(() => {
  const row = document.querySelector(${JSON.stringify(page.row)});
  if (row === null) return JSON.stringify({ missing: "the row" });
  const style = getComputedStyle(row);
  const box = row.getBoundingClientRect();
  const content = {
    bottom: box.bottom - parseFloat(style.borderBottomWidth) - parseFloat(style.paddingBottom),
    left: box.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft),
    right: box.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight),
    top: box.top + parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop),
  };
  const children = [...row.children].map((child) => {
    const rect = child.getBoundingClientRect();
    const own = getComputedStyle(child);
    return {
      box: { bottom: rect.bottom, left: rect.left, right: rect.right, top: rect.top },
      clientWidth: child.clientWidth,
      kind: child === row.firstElementChild ? "middle" : "end",
      overflowX: own.overflowX,
      scrollWidth: child.scrollWidth,
    };
  });
  const trigger = document.querySelector(${JSON.stringify(page.files.trigger)});
  const triggerRect = trigger === null ? null : trigger.getBoundingClientRect();
  return JSON.stringify({
    children,
    content,
    height: box.height,
    trigger: triggerRect === null ? null : {
      height: triggerRect.height,
      left: triggerRect.left,
      right: triggerRect.right,
      top: triggerRect.top,
      width: triggerRect.width,
    },
  });
})()`;

assertNoDanglingInterpolation("ROW_FIT", ROW_FIT({ files: { trigger: "" }, row: "" }));

/**
 * The row's own box against the canvas's centre line and the column's content box
 * (#255).
 *
 * The row used to be the content column's width, and with four controls that left
 * an empty middle: roughly 600px of nothing between 插入图片 and the save status at
 * 1024. Since #255 the card hugs its content and is centred over the canvas, capped
 * at the column's width — so the two facts this reading takes are where the row's
 * centre sits against the canvas's, and whether the row is wider than the column's
 * content box. The canvas is the surface the row acts on, which is why the centre
 * line is the canvas's rather than the column's: the two coincide while the canvas
 * is centred in the column, and reading the canvas is what makes the predicate
 * about the document rather than about the page frame.
 *
 * The column is the shell's `[data-slot="tool-page"]`, whose content box is its
 * border box minus its own `px-4`; reading the insets rather than assuming 16px is
 * the same arithmetic `reading-measure` uses, so a change to the shell's padding
 * moves this reading rather than silently redefining it.
 *
 * No backticks in here: the expression is itself a template literal (#108).
 */
const ROW_BOX = (page) => `(() => {
  const row = document.querySelector(${JSON.stringify(page.row)});
  if (row === null) return JSON.stringify({ missing: "the row" });
  const canvas = document.querySelector(${JSON.stringify(page.reading.card)});
  if (canvas === null) return JSON.stringify({ missing: "the canvas" });
  const column = document.querySelector(${JSON.stringify(page.reading.column)});
  if (column === null) return JSON.stringify({ missing: "the content column" });
  const round = (value) => Math.round(value * 100) / 100;
  const box = (rect) => ({
    bottom: round(rect.bottom),
    left: round(rect.left),
    right: round(rect.right),
    top: round(rect.top),
    width: round(rect.width),
  });
  const style = getComputedStyle(column);
  const columnBox = column.getBoundingClientRect();
  const insetLeft = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
  const insetRight = parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth);
  return JSON.stringify({
    canvas: box(canvas.getBoundingClientRect()),
    column: {
      contentLeft: round(columnBox.left + insetLeft),
      contentRight: round(columnBox.right - insetRight),
      contentWidth: round(columnBox.width - insetLeft - insetRight),
    },
    row: box(row.getBoundingClientRect()),
  });
})()`;

assertNoDanglingInterpolation("ROW_BOX", ROW_BOX({ reading: { card: "", column: "" }, row: "" }));

/**
 * The canvas's reading measure, the card that carries it, and the site column it
 * is set in (#238 row 4).
 *
 * The product document's number is 720px and the canvas is the card that carries
 * `max-w-[720px]`. What the words are set in is the card's *content* box, which is
 * narrower than that number by the card's own `p-5` inset and 1px hairline (42px:
 * 20 + 20 + 1 + 1), and by the block-handle rail's 100px left inset where the rail
 * lives inside the card instead of the page gutter (122px in the inset home: 100 +
 * 20 + 1 + 1). This reads the three boxes the comparison needs — the column's
 * content box, the card's border box and its content box, and the editable area —
 * and reads the insets rather than assuming them, so the printed line says where
 * the difference between 720 and the text comes from.
 *
 * `contentWidth` is the box width minus padding and border on the same expression's
 * own arithmetic, so the column and the card are measured the same way: a box
 * `rect.width` minus its insets. `layout` is the document's layout width, the width
 * the column can be at most (`documentElement.clientWidth`), which is what makes
 * the column's own 960 a read number rather than an assumed one — a viewport narrower
 * than the column, or a scrollbar the platform keeps, is part of the reading.
 *
 * No backticks in here: the expression is itself a template literal (#108).
 */
const READING_MEASURE = (reading) => {
  const expression = `(() => {
  const box = (el) => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const insetLeft = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
    const insetRight = parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth);
    const round = (value) => Math.round(value * 100) / 100;
    return {
      contentLeft: round(rect.left + insetLeft),
      contentWidth: round(rect.width - insetLeft - insetRight),
      hairlineLeft: parseFloat(style.borderLeftWidth),
      hairlineRight: parseFloat(style.borderRightWidth),
      insetLeft: parseFloat(style.paddingLeft),
      insetRight: parseFloat(style.paddingRight),
      left: round(rect.left),
      width: round(rect.width),
    };
  };
  const column = document.querySelector(${JSON.stringify(reading.column)});
  if (column === null) return JSON.stringify({ missing: "the content column" });
  const card = document.querySelector(${JSON.stringify(reading.card)});
  if (card === null) return JSON.stringify({ missing: "the canvas card" });
  const editable = card.querySelector(${JSON.stringify(reading.editable)});
  if (editable === null) return JSON.stringify({ missing: "the editable area" });
  return JSON.stringify({
    card: box(card),
    column: box(column),
    editable: { width: Math.round(editable.getBoundingClientRect().width * 100) / 100 },
    layout: document.documentElement.clientWidth,
  });
})()`;
  assertNoDanglingInterpolation("READING_MEASURE", expression);
  return expression;
};

/**
 * The picture the document stores, and the reading measure it is drawn in (#270).
 *
 * The insert case used to assert this in the gate and its comment handed the
 * geometry to this Instrument, which declared no image: the picture's box against
 * the 720px measure is a drawing property, so it belongs here, where the box is
 * read off the rendered page rather than asserted as an expectation. The picture
 * is the one `selectImageOnce` puts in the document — a stored JPEG, normalised
 * and served by the read route — and the measure is the same editable area
 * `reading-measure` reads.
 *
 * Three boxes in one expression for the reason the clearance claims read theirs
 * that way: the picture is placed from the editable's box, and two evaluations
 * could catch the page between the picture's arrival and the layout around it.
 *
 * No backticks in here: the expression is itself a template literal (#108).
 */
const IMAGE_MEASURE = (page) => {
  const expression = `(() => {
  const picture = document.querySelector(${JSON.stringify(page.image.picture)});
  const editable = document.querySelector(${JSON.stringify(page.reading.editable)});
  const card = document.querySelector(${JSON.stringify(page.reading.card)});
  if (picture === null) return JSON.stringify({ missing: 'picture' });
  if (editable === null) return JSON.stringify({ missing: 'editor' });
  if (card === null) return JSON.stringify({ missing: 'canvas' });
  const box = (el) => {
    const rect = el.getBoundingClientRect();
    return {
      bottom: Math.round(rect.bottom),
      height: Math.round(rect.height),
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      top: Math.round(rect.top),
      width: Math.round(rect.width),
    };
  };
  return JSON.stringify({
    card: box(card),
    editable: box(editable),
    picture: box(picture),
  });
})()`;
  assertNoDanglingInterpolation("IMAGE_MEASURE", expression);
  return expression;
};

/** A check's whole output is its result, which is the one place a console is right. */
function report(line) {
  // oxlint-disable-next-line no-console -- see above.
  console.log(line);
}

async function convertOnce(client) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const ready = await client.evaluate(`(() => {
      const button = [...document.querySelectorAll('button')].find((el) =>
        (el.innerText || '').trim().startsWith('转换'),
      );
      return button !== undefined && button.disabled === false;
    })()`);
    if (ready === true) break;
    if (attempt === 39) throw new Error("the 转换 button never became pressable");
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  const pressed = await client.evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((el) =>
      (el.innerText || '').trim().startsWith('转换'),
    );
    if (button === undefined) return false;
    const at = { bubbles: true, button: 0, cancelable: true };
    button.dispatchEvent(new MouseEvent('mousedown', at));
    button.dispatchEvent(new MouseEvent('mouseup', at));
    button.click();
    return true;
  })()`);
  if (pressed !== true) throw new Error("the page has no 转换 button to press");

  for (let attempt = 0; attempt < 80; attempt++) {
    const links = await client.evaluate(`document.querySelectorAll('a[download]').length`);
    if (links > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("the Batch never produced a download link");
}

/**
 * Wait until the page carries every control it names, and let the name check
 * below report the one that never arrived. A control that appears a beat after a
 * file has been read would otherwise be measured as a control the page does not
 * have — the one failure this instrument would report for the wrong reason.
 */
async function waitForControls(client, names) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const texts = JSON.parse(
      await client.evaluate(`JSON.stringify(
        [...document.querySelectorAll('.touch-target')].map(${LABEL}),
      )`),
    );
    if (names.every((name) => texts.some((text) => text.includes(name)))) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

async function clickByText(client, selector, text) {
  return client.evaluate(`(() => {
    const target = [...document.querySelectorAll(${JSON.stringify(selector)})].find(
      (el) => el.textContent.trim() === ${JSON.stringify(text)},
    );
    if (!target) return false;
    const at = { bubbles: true, button: 0, cancelable: true, ctrlKey: false };
    target.dispatchEvent(new MouseEvent("mousedown", at));
    target.dispatchEvent(new MouseEvent("mouseup", at));
    target.click();
    return true;
  })()`);
}

/**
 * Open one of an editor's sections, and wait for the page to say it did.
 *
 * The wait is on `aria-selected`, which is the transition the tab row makes — a
 * section with no control of its own (样式) would otherwise have nothing to wait
 * for, and the measurement after it would report a panel nobody opened.
 */
async function selectTab(client, name) {
  if ((await clickByText(client, "[role=tab]", name)) !== true) {
    throw new Error(`no tab labelled ${name} on the page`);
  }
  for (let attempt = 0; attempt < 20; attempt++) {
    const selected = await client.evaluate(`(() => {
      const tab = [...document.querySelectorAll('[role=tab]')].find(
        (el) => el.textContent.trim() === ${JSON.stringify(name)},
      );
      return tab !== undefined && tab.getAttribute('aria-selected') === 'true';
    })()`);
    if (selected === true) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`the ${name} tab never came to be selected`);
}

/**
 * Pick a ratio preset, and wait for the page to say it did.
 *
 * The download button is named after the ratio ("下载 16:9"), so "1:1 has arrived"
 * is a state transition rather than a sleep — and, unlike waiting for something to
 * disappear, it cannot be true before React has rendered it. This throws instead of
 * returning quietly: a ratio that never changed would leave the cap below measuring
 * the one ratio that does not bind it, which reads as a pass.
 */
async function selectRatio(client, ratioKey) {
  // The ratio presets are the incoming layer's toggle group since #117, which is a
  // `radiogroup` — the outgoing layer drew them as `<label>`s beside radio inputs,
  // so this is one of the declarations that had to be re-derived with the move.
  if ((await clickByText(client, "[role=radio]", ratioKey)) !== true) {
    throw new Error(`no ratio preset labelled ${ratioKey} on the page`);
  }
  for (let attempt = 0; attempt < 20; attempt++) {
    const labels = JSON.parse(
      await client.evaluate(`JSON.stringify(
        [...document.querySelectorAll('.touch-target')].map(${LABEL}),
      )`),
    );
    if (labels.some((label) => label.includes(`下载 ${ratioKey}`))) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`the download button never came to say 下载 ${ratioKey}`);
}

/**
 * Drive the page to a non-empty selection in the block it declares.
 *
 * A selection toolbar only exists while something is selected, and the document
 * this page serves is empty, so the page has to be brought to the state before the
 * claim can read it — the same thing `convert` does for the second Tool. The text
 * goes in through CDP's own input event (`Input.insertText`) rather than by writing
 * a text node, so what the page holds is ProseMirror's document and not a DOM edit
 * it will later notice.
 *
 * The probe is put in only while the block is empty: a sweep that reused a draft
 * from an earlier case would otherwise pile copies of it into the title, and a title
 * long enough to wrap is a different measurement than the one this claim names.
 *
 * Throws rather than returning quietly: a page that a claim cannot reach is not a
 * page whose geometry passed.
 */
async function selectTextOnce(client, selection) {
  const inserted = await client.evaluate(`(() => {
    const block = document.querySelector(${JSON.stringify(selection.block)});
    if (block === null) return "missing";
    const editable = block.closest('[contenteditable="true"]');
    if (editable === null) return "missing";
    // The block is brought on screen before the probe goes in: the claims before
    // this one can leave the page scrolled to the canvas's end, and a block above
    // the viewport receives no typing here (measured: the probe text went to the
    // body instead). The claim reads the row's box against the selection's, so a
    // selection off screen would have nothing true to compare either.
    block.scrollIntoView({ block: "center" });
    editable.focus();
    return (block.textContent ?? "").trim() === "" ? "empty" : "text";
  })()`);

  if (inserted === "missing") {
    throw new Error(`the page has no editable block matching ${selection.block}`);
  }

  if (inserted === "empty") {
    /*
     * The probe goes in through a real press on the block, not through a DOM range.
     * A range plus a synthetic `selectionchange` is not always adopted as the
     * editor's selection: after the claims before this one the editor's state still
     * points into the body, and the typing then lands there while the title stays
     * empty (measured on the rich-text page after the slash hook's undo). A press at
     * the block's own coordinates is the gesture a visitor makes, and it puts both
     * the DOM selection and ProseMirror's state in the block.
     */
    const point = await client.evaluate(`(() => {
      const block = document.querySelector(${JSON.stringify(selection.block)});
      if (block === null) return "block";
      block.scrollIntoView({ block: "center" });
      const rect = block.getBoundingClientRect();
      return JSON.stringify({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
    })()`);
    if (point === "block") throw new Error("the probe's block is not on the page");
    const { x, y } = JSON.parse(point);

    await client.send("Input.dispatchMouseEvent", {
      button: "left",
      clickCount: 1,
      type: "mousePressed",
      x,
      y,
    });
    await client.send("Input.dispatchMouseEvent", {
      button: "left",
      clickCount: 1,
      type: "mouseReleased",
      x,
      y,
    });
    await client.send("Input.insertText", { text: "选中一段话。" });

    let arrived = false;
    for (let attempt = 0; attempt < 20; attempt++) {
      arrived = await client.evaluate(`(() => {
        const block = document.querySelector(${JSON.stringify(selection.block)});
        return block !== null && (block.textContent ?? "").trim() !== "";
      })()`);
      if (arrived) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (!arrived) {
      const state = await client.evaluate(`(() => {
        const block = document.querySelector(${JSON.stringify(selection.block)});
        const anchor = window.getSelection() === null ? null : window.getSelection().anchorNode;
        const holder = anchor === null ? null : (anchor instanceof Element ? anchor : anchor.parentElement);
        return JSON.stringify({
          active: document.activeElement === null ? null : document.activeElement.tagName + '/' + (document.activeElement.getAttribute('aria-label') || ''),
          block: block === null ? null : block.tagName + ':' + (block.textContent || ''),
          caret: holder === null ? null : holder.tagName + ':' + (holder.textContent || '').slice(0, 40),
          scrollY: Math.round(window.scrollY),
        });
      })()`);
      throw new Error(`the probe text never reached the selection's block — ${state}`);
    }
  }

  const selected = await client.evaluate(`(() => {
    const block = document.querySelector(${JSON.stringify(selection.block)});
    if (block === null) return false;
    const range = document.createRange();
    range.selectNodeContents(block);
    const dom = window.getSelection();
    if (dom === null) return false;
    dom.removeAllRanges();
    dom.addRange(range);
    // ProseMirror reads the selection on its own document listener; the dispatch is
    // for the case where the range was already what it is and the browser saw no
    // change worth announcing.
    document.dispatchEvent(new Event("selectionchange"));
    return true;
  })()`);

  if (selected !== true) throw new Error("the block could not be selected");
}

/**
 * Put the page into the one state the image panel exists in: an image selected.
 *
 * The panel is transient — it is not in the document at all unless the selection is
 * an image — so the claim has to reach that state the way a visitor does, which is
 * the same thing `convert` does for the second Tool and `selection` for the toolbar.
 * The image goes in through the page's own 插入图片 control: the file input beside
 * that button is set with the shared fixture, and the Tool's insert deliberately
 * leaves the new node as a `NodeSelection` (#216), so the panel follows without a
 * second press.
 *
 * A caret is put in the body paragraph first, because the selection claim that ran
 * before this one left the title's probe text selected: an insert is
 * `insertContent`-shaped, so a block inserted over a run of text replaces it, and
 * the page would then be measured in a state a visitor never reaches. When the draft
 * already holds an image — the page stores one after the first case — the picture is
 * pressed instead of inserting a second, so a sweep cannot accumulate pictures in
 * the draft.
 *
 * Throws rather than returning quietly: a page the claim cannot reach is not a page
 * whose panel was measured.
 */
async function selectImageOnce(client, image) {
  const picture = JSON.stringify(image.picture);

  const already = await client.evaluate(`document.querySelector(${picture}) !== null`);

  if (already !== true) {
    await placeCaretInBody(client);
    await client.setFile(image.input, [FIXTURE]);
  }

  for (let attempt = 0; attempt < 40; attempt++) {
    const state = JSON.parse(
      await client.evaluate(`(() => {
        const panel = document.querySelector(${JSON.stringify(image.panel)});
        const picture = document.querySelector(${picture});
        return JSON.stringify({ panel: panel !== null, picture: picture !== null });
      })()`),
    );

    if (state.panel === true) return;

    if (state.picture === true) {
      // A restored draft can hold the image without the selection being on it:
      // pressing a picture is how a visitor selects one, and ProseMirror makes the
      // `NodeSelection` on the press rather than on the click.
      await client.evaluate(`(() => {
        const picture = document.querySelector(${picture});
        if (picture === null) return false;
        picture.scrollIntoView({ block: 'center' });
        const box = picture.getBoundingClientRect();
        const at = {
          bubbles: true,
          button: 0,
          cancelable: true,
          clientX: box.left + box.width / 2,
          clientY: box.top + box.height / 2,
        };
        picture.dispatchEvent(new MouseEvent('mousedown', at));
        picture.dispatchEvent(new MouseEvent('mouseup', at));
        picture.dispatchEvent(new MouseEvent('click', at));
        return true;
      })()`);
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error("the image panel never came to be drawn for a selected image");
}

/**
 * A caret at the end of the page's first body paragraph.
 *
 * Set through the browser's own selection and announced the way a real one is,
 * which is how ProseMirror's document listener reads it — the seam `selectTextOnce`
 * uses for its range. The insert that follows is a block into text, so where the
 * caret is decides whether the paragraph is split or a run of words is replaced.
 */
async function placeCaretInBody(client) {
  const placed = await client.evaluate(`(() => {
    const editable = document.querySelector('[contenteditable="true"]');
    if (editable === null) return false;
    const block = editable.querySelector('p');
    if (block === null) return false;
    editable.focus();
    const range = document.createRange();
    range.selectNodeContents(block);
    range.collapse(false);
    const selection = window.getSelection();
    if (selection === null) return false;
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    return true;
  })()`);

  if (placed !== true) throw new Error("the page has no body paragraph to put a caret in");
}

/**
 * Reach the refused-upload state the way a visitor does, read the block's control,
 * and put the document back (#270 user story 31).
 *
 * The block appears before any decision is made about the file, and a refused file
 * leaves it in place with its rule's sentence and its 换一个文件 button, so the
 * state is deterministic: the file is a text file, admission refuses it after the
 * sixteen-byte sniff, and nothing waits on the network or the store. The button is
 * waited for by its own selector rather than by a sleep, so a block that never
 * arrived is a `missing` answer the claim reports instead of a state the reading
 * assumed.
 *
 * The insertion is one transaction and a refusal changes nothing in the document,
 * so one press of the page's own 撤销 takes the block back out. The write that
 * press starts is waited for, because the draft is what the next case's page
 * restores: a refused block left in it would count against the ten-image ceiling
 * the next case's own picture has to fit under. A cleanup that could not be
 * confirmed is a `missing` answer too — a claim that leaves the page changed is a
 * claim the next reading inherits.
 */
async function measureUploadBlock(client, page) {
  const upload = page.upload;
  const scrollY = Math.round(await client.evaluate("window.scrollY"));

  await placeCaretInBody(client);
  await client.setFile(upload.input, [REFUSED_FILE]);
  await waitForElement(client, upload.button);

  /*
   * No key is sent before the reading since #284: the insert can leave the new block
   * as a node selection, and the formatting row used to be drawn for any non-empty
   * selection — at 375×667 its 高亮 button sat exactly on this block's own button and
   * the walk read 1x1 (measured). The row is not drawn for a node selection any
   * more, so nothing covers the button and this claim reads the state the insert
   * leaves. A right-arrow here would hide a regression of that rule instead of
   * proving it: what the walk now measures is whether anything sits on the control.
   */

  const reading = JSON.parse(await client.evaluate(UPLOAD_CONTROL(upload)));

  await clickOnce(client, upload.undo);
  await waitForGone(client, upload.button);

  const gone =
    (await client.evaluate(`document.querySelector(${JSON.stringify(upload.button)}) === null`)) ===
    true;

  if (!gone) return { missing: "the undo that should have taken the refused block back out" };

  // The undo is a change, so the status goes 未保存 and then 已保存到本机 after the
  // debounce. Waiting for the second alone could read the first state's leftover
  // word and return before the write landed.
  await waitForSaveStatus(client, "未保存");
  await waitForSaveStatus(client, "已保存到本机");

  // Pressing a control in the pinned row can have scrolled the page to it; put the
  // scroll back the way the file-menu and slash hooks do, so the next claim reads
  // the page it expected.
  await client.evaluate(`window.scrollTo(0, ${scrollY})`);

  return reading;
}

/** Wait until a selector matches, without deciding what the page should have said. */
async function waitForElement(client, selector) {
  for (let attempt = 0; attempt < 20; attempt++) {
    if (
      (await client.evaluate(`document.querySelector(${JSON.stringify(selector)}) !== null`)) ===
      true
    ) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

/** Wait until a selector matches nothing, without deciding what the page should have said. */
async function waitForGone(client, selector) {
  for (let attempt = 0; attempt < 20; attempt++) {
    if (
      (await client.evaluate(`document.querySelector(${JSON.stringify(selector)}) === null`)) ===
      true
    ) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

/**
 * Click one element with the browser's own click event.
 *
 * `element.click()` carries `detail: 0`, which is the credential the block handle's
 * handler reads to tell a keyboard click (a toggle) from a pointer press (which
 * opens only when the menu was already closed). A click also has no pointerdown,
 * so it cannot dismiss the very menu it is about to open through Radix's outside
 * press.
 */
async function clickOnce(client, selector) {
  return client.evaluate(`(() => {
    const target = document.querySelector(${JSON.stringify(selector)});
    if (target === null) return false;
    target.click();
    return true;
  })()`);
}

/**
 * Put the browser's caret in the page's first top-level block (#236 review).
 *
 * The rail names `hovered ?? caret`, and this Instrument never moves the pointer,
 * so the caret is the block it names. The claim needs that block by identity
 * rather than by its top: the viewport clamp can move the pair up to 48px off the
 * block's top, and a top-nearest walk can then measure the neighbour.
 *
 * The selection is set through the browser's own range and announced the way a
 * real one is, which is how ProseMirror's document listener reads it.
 */
async function caretInFirstBlock(client, block) {
  const placed = await client.evaluate(`(() => {
    const canvas = document.querySelector(${JSON.stringify(block.canvas)});
    if (canvas === null) return "canvas";
    const editable = canvas.querySelector('[contenteditable="true"]');
    if (editable === null) return "editor";
    const first = editable.firstElementChild;
    if (first === null) return "block";
    editable.focus();
    const range = document.createRange();
    range.selectNodeContents(first);
    range.collapse(true);
    const selection = window.getSelection();
    if (selection === null) return "selection";
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
    return "placed";
  })()`);

  if (placed !== "placed") {
    throw new Error(`the block-handle claim has no ${placed} to put the caret in`);
  }
}

/**
 * One submenu of 块操作, open in the card's second column (#249).
 *
 * It reads the three boxes the placement comparison needs — the root menu, the
 * submenu's column (the list's own parent) and the list itself — and walks every row
 * with the same hit-area reading `hit-areas` uses, which is what lets 对齐's three
 * rows be measured at the floor by the reading that measures 转换为's twelve. The
 * rows are `role="menuitem"` buttons over `.touch-target`, so the walk is the one
 * every other control gets; each row is scrolled into the card's own view first,
 * because the card caps itself to the space the popover has and a row below that
 * fold is not hit-testable from where it sits (#235).
 *
 * It reads what is drawn; the claim decides what it means. No backticks in here:
 * the expression is itself a template literal (#108).
 */
const BLOCK_SUBMENU = (block, menu) => {
  const expression = `(() => {
  const label = ${LABEL};
${WALK}
  const el = document.querySelector(${JSON.stringify(menu)});
  if (el === null) return JSON.stringify({ missing: ${JSON.stringify(menu)} });
  const root = document.querySelector(${JSON.stringify(block.menu)});
  const box = (element) => {
    const rect = element.getBoundingClientRect();
    return {
      bottom: Math.round(rect.bottom),
      height: Math.round(rect.height),
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      top: Math.round(rect.top),
      width: Math.round(rect.width),
    };
  };
  // The card scrolls inside itself when the rows are taller than the space the
  // popover has (#235): 12 rows next to the root's 8 are 530px on a short viewport.
  // The boxes are read with the card at its top so the column's geometry is the
  // column's, not whatever offset the last row left behind; the rows are then
  // scrolled into view one at a time, because a row below the card's fold answers
  // elementFromPoint with the card rather than with itself and would read 1x1.
  const card = el.closest('[data-slot="popover-content"]');
  if (card !== null) card.scrollTop = 0;
  const column = el.parentElement;
  const boxes = {
    column: column === null ? null : box(column),
    menu: box(el),
    root: root === null ? null : box(root),
  };
  const rows = [...el.querySelectorAll('[role="menuitem"]')].map((row) => {
    row.scrollIntoView({ block: 'center' });
    return read(row);
  });
  return JSON.stringify({ ...boxes, rows });
})()`;
  assertNoDanglingInterpolation("BLOCK_SUBMENU", expression);
  return expression;
};

/**
 * 块操作 with each of its submenus open in turn: the page's width, and both
 * submenus' columns and rows (#236 review, #249).
 *
 * The menus only exist after presses, so this reaches the state the way a visitor
 * does: the handle, then the row that opens the submenu — 转换为 first, then 对齐
 * (#249). Each submenu's rows are read with the hit-area walk while it is open, so
 * 对齐's three are measured at the floor by the same reading that measures 转换为's
 * twelve. The presses are the browser's own click events rather than injected
 * styles, and each state is waited for by its named element instead of a sleep. The
 * rows close by pressing their own row again, and the root by pressing the handle,
 * so the hit-area claim and the page claims after this one read the page they
 * expect; the scroll position is put back for the same reason the file menu's hook
 * does.
 *
 * The handle is landed on whole pixels before anything opens, because the popover
 * is anchored to it: every row is laid out from that box, and a row laid out from a
 * fractional top reads short (the landing `MEASURE` gives every control, done on
 * the anchor here because the rows themselves are fixed — the same reason the file
 * menu's hook lands its trigger, #238 row 3).
 *
 * `missing` is what did not open: a declaration that cannot reach its own state is
 * a failure, not silence. `overflow` is read with 转换为 open, the widest state the
 * card can be in, which is what `horizontal-overflow` judges.
 */
async function measureBlockMenus(client, block) {
  const scroll = await client.evaluate("window.scrollY");
  await client.evaluate("window.scrollTo(0, 0)");

  const landed = await client.evaluate(`(() => {
    const handle = document.querySelector(${JSON.stringify(block.handle)});
    if (handle === null) return "块手柄";
    const top = handle.getBoundingClientRect().top;
    window.scrollBy(0, top - Math.round(top));
    return "landed";
  })()`);
  if (landed !== "landed") {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: landed };
  }
  await client.settle();

  const restore = async () => {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
  };

  /*
   * The press is made with the pointer where the sweep left it.
   *
   * #258 moved the pointer out of the content column first, because the rail named
   * a position measured over a version of the document an earlier claim had since
   * cleared or rewritten, and the card opened with no rows (measured at 360 / 375 /
   * 390, where the rail's inset home puts it over the text). #268 fixed the page
   * instead: the rail re-reads the hover at the pointer's last client y when the
   * document changes, and the press resolves the block it names against the current
   * document before snapshotting it. The move is therefore gone, and this press is
   * now the check that the page opens its own menu from a pointer it did not reset.
   */
  if ((await clickOnce(client, block.handle)) !== true) {
    await restore();
    return { missing: "块手柄" };
  }

  await waitForElement(client, block.menu);
  const menuOpen = await client.evaluate(
    `document.querySelector(${JSON.stringify(block.menu)}) !== null`,
  );
  if (menuOpen !== true) {
    await restore();
    return { missing: "块操作" };
  }

  const submenus = {};
  let overflow = null;

  for (const surface of [
    { key: "convert", menu: block.submenu, name: "转换为", row: block.convert },
    { key: "align", menu: block.alignMenu, name: "对齐", row: block.align },
  ]) {
    if (surface.menu === undefined || surface.row === undefined) {
      continue;
    }

    if ((await clickOnce(client, surface.row)) !== true) {
      await clickOnce(client, block.handle);
      await restore();
      return { missing: surface.name };
    }
    await waitForElement(client, surface.menu);

    // The submenu arrives with the layer's entrance animation; a box read while it
    // is still scaling is not the box the visitor ends up with, which is the same
    // "a reading is taken after the page stops changing" every navigation gets.
    await client.settle();

    const open = await client.evaluate(
      `document.querySelector(${JSON.stringify(surface.menu)}) !== null`,
    );
    if (open !== true) {
      await clickOnce(client, block.handle);
      await restore();
      return { missing: surface.name };
    }

    submenus[surface.key] = JSON.parse(await client.evaluate(BLOCK_SUBMENU(block, surface.menu)));

    if (surface.key === "convert") {
      overflow = await client.evaluate(
        "document.documentElement.scrollWidth - document.documentElement.clientWidth",
      );
    }

    // The row that opened the submenu closes it again: the same press, the way back
    // into the parent menu.
    await clickOnce(client, surface.row);
    await waitForGone(client, surface.menu);
  }

  await clickOnce(client, block.handle);
  await waitForGone(client, block.menu);
  await restore();

  return { overflow, submenus };
}

/**
 * Open the file menu, read its four rows, and close it again (#238 row 3).
 *
 * The rows exist only while the menu is open, so the state is reached the way a
 * visitor reaches it: the page's own 文件 trigger is pressed, the menu is waited for
 * by the state the trigger reports (`FILE_MENU`'s `aria-expanded` and the content it
 * names — a state, not a timeout), the rows are read with the same walk every other
 * control is read with, and the trigger is pressed again.
 *
 * The page is scrolled to the top first and put back afterwards. The toolbar sits at
 * the top of the page and the popover is anchored to it, while the hit-area walk that
 * ran before this hook left the page scrolled to the last control it measured;
 * putting the scroll back is part of closing it, because a hook that left the page
 * somewhere else would move every reading taken after it.
 *
 * The trigger is landed on whole pixels before the press — the landing `MEASURE`
 * gives every control it walks (#91), done here because on the rows themselves it
 * is impossible: the popover is fixed to the viewport, so scrolling the page under
 * it moves everything except the rows. A row laid out from a fractional popover top
 * reads 42 for a 44px row, and the fix for that is not a lower floor but a whole
 * anchor (the review of #238's row 3).
 *
 * `missing` is what did not arrive: a declaration that cannot reach its own state is
 * a failure, not silence. Whatever the press did leave open is closed again before
 * either answer is returned — the close is the press that opened it, not a class or a
 * sleep.
 */
async function measureFileMenu(client, files) {
  const scroll = await client.evaluate("window.scrollY");
  await client.evaluate("window.scrollTo(0, 0)");

  const opened = await client.evaluate(`(() => {
    const trigger = document.querySelector(${JSON.stringify(files.trigger)});
    if (trigger === null) return '';
    // The whole-pixel landing: the menu's top is this box's bottom plus its own
    // offset, so an anchor on whole pixels is a menu whose rows are on whole pixels.
    const top = trigger.getBoundingClientRect().top;
    window.scrollBy(0, top - Math.round(top));
    const landed = trigger.getBoundingClientRect();
    return JSON.stringify({ x: landed.left + landed.width / 2, y: landed.top + landed.height / 2 });
  })()`);

  if (!opened.startsWith("{")) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: "文件" };
  }

  // A real press, since #261: the rows are a registry menu now, and a menu opens on
  // `pointerdown` rather than on a synthetic `click`.
  await pressPoint(client, JSON.parse(opened));

  // The menu arrives with the layer's entrance animation, and a width or a box read
  // while it is still scaling is not the box the visitor ends up with: the same
  // "a reading is taken after the page stops changing" every navigation gets
  // (`docs/design/instruments.md`), applied to the state this hook creates.
  await client.settle();

  let read = null;
  for (let attempt = 0; attempt < 20; attempt++) {
    read = JSON.parse(await client.evaluate(FILE_MENU(files)));
    if (read.missing !== undefined || read.open === true) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  // The menu's own element leaving the DOM is the close, and the second press is what
  // closes it. A press that opened nothing leaves nothing to close, so the press is
  // only made when a menu really is up — which also puts back a menu this reading
  // could not name but the page did open. The element is this menu's, not any menu's:
  // the page has three others, and a detector that accepted them would call the file
  // menu closed while it was still drawn.
  const open = `document.querySelector(${JSON.stringify(files.menu)}) !== null`;
  if ((await client.evaluate(open)) === true) {
    const again = await centreOf(client, files.trigger);
    if (again !== null) await pressPoint(client, again);
    for (let attempt = 0; attempt < 20; attempt++) {
      if ((await client.evaluate(open)) !== true) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  await client.evaluate(`window.scrollTo(0, ${scroll})`);
  return read.open === true ? read : { missing: read.missing ?? "文件菜单" };
}

/**
 * The slash menu's rows, reached by typing its trigger (#251).
 *
 * The rows exist only between typing `/` at a line start in a body paragraph and
 * closing the menu, so this hook reaches that state the way a writer does and puts
 * it back afterwards. The caret is walked into the paragraph's first line with the
 * keyboard — the editor is focused, then Ctrl+Home and ArrowDown, the move a writer
 * makes from the title into the body — because a press on a document that has just
 * been cleared is the unreliable path this Instrument already recorded
 * (`typeLongDocument`): `elementFromPoint` answers the paragraph while the editor
 * does not take the caret, the file menu having been committed from the keyboard
 * and the DOM selection staying where an earlier surface left it (measured twice in
 * full `--falsify` runs). A DOM range plus `selectionchange` is not a way out
 * either: after the claims before this one the editor's state still points into the
 * body, and the range is not always adopted as the selection, so a typed trigger
 * lands somewhere else and no menu opens (measured on the page after the table
 * hook). The trigger itself is a real `Input.insertText`, which is the browser's own
 * typing: the suggestion plugin's match and ProseMirror's document see the same
 * event a writer's slash produces. The menu is waited for by its own name, and the
 * reading is taken once the page has settled (`SLASH_MENU` puts each row on screen
 * and on whole pixels before walking it).
 *
 * The paragraph is cleared through the page's own 文件 → 清空 first. That is not a
 * reading convenience: the slash menu is anchored to the caret and flips above it
 * when the space below runs out, and the claims before this one leave their own
 * subjects in the draft — an image per case from `image-panel-clearance`, a title
 * probe — so by the middle of a sweep the first body paragraph sits low enough on a
 * 900px page that the menu opens *above* it, at negative document coordinates, where
 * its first rows cannot be brought on screen at all (measured: thirteen of fifteen
 * read 1x1 or 41 that way). 清空 is the state the gate's own slash cases start from,
 * and this hook already edits the document (it types the trigger and undoes it).
 *
 * The paragraph is then scrolled to the top of the viewport, which is load-bearing
 * for the same reason: with the paragraph at the top there is more room below than
 * above, the menu opens downward and every row's document position is positive. A
 * caret that never landed in the paragraph is a failure the claim reports rather
 * than a reading.
 *
 * Closing is the trigger's undo, not an Escape: Escape closes the menu but leaves
 * the slash as text (`rules.md`), and a hook that left a `/` behind would feed it
 * back into the next case's draft. Escape first, then 撤销 — the editor's own
 * history — takes the typed character back out, so the paragraph this hook found is
 * the paragraph it leaves. The page is scrolled by the reading itself (each row is
 * brought into the menu's scroller and then the viewport), so the scroll this hook
 * found is restored before it returns. `missing` is what did not arrive: a declaration
 * that cannot reach its own state is a failure, not silence.
 */
/** Wait until an element a selector names has the focus. */
async function waitForFocus(client, selector, attempts = 20) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const focused =
      (await client.evaluate(
        `document.activeElement === document.querySelector(${JSON.stringify(selector)})`,
      )) === true;
    if (focused) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return false;
}

/**
 * One left press at a viewport point, through CDP's own input.
 *
 * `mouseMoved` first so the page sees the pointer arrive: a handler can read the
 * position on the press, and a jump straight to `mousePressed` has been the
 * difference between a menu opening and not.
 */
async function pressPoint(client, point) {
  await client.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: point.x,
    y: point.y,
  });
  await client.send("Input.dispatchMouseEvent", {
    button: "left",
    clickCount: 1,
    type: "mousePressed",
    x: point.x,
    y: point.y,
  });
  await client.send("Input.dispatchMouseEvent", {
    button: "left",
    clickCount: 1,
    type: "mouseReleased",
    x: point.x,
    y: point.y,
  });
}

/** One Enter, through CDP's own input: keydown and keyup, as a keyboard sends it. */
async function pressEnter(client) {
  await client.send("Input.dispatchKeyEvent", {
    code: "Enter",
    key: "Enter",
    nativeVirtualKeyCode: 13,
    type: "keyDown",
    windowsVirtualKeyCode: 13,
  });
  await client.send("Input.dispatchKeyEvent", {
    code: "Enter",
    key: "Enter",
    nativeVirtualKeyCode: 13,
    type: "keyUp",
    windowsVirtualKeyCode: 13,
  });
}

/** The centre of the first element a selector names, or `null` when it is not drawn. */
async function centreOf(client, selector) {
  const answer = await client.evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (element === null) return '';
    const rect = element.getBoundingClientRect();
    return JSON.stringify({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
  })()`);

  return answer.startsWith("{") ? JSON.parse(answer) : null;
}

/**
 * Empty the editor through the page's own 文件 → 清空 row (#251).
 *
 * The slash hook needs a document whose first body paragraph sits high enough that
 * the menu opens downward (see its comment), and the claims before it leave their own
 * subjects in the draft. 清空 is the page's own action — the file menu's last row — so
 * this is the gesture a visitor makes, not a second way to write the document. The
 * row is clicked through the DOM's own click event because that is what the page's
 * handler is attached to, and the state is waited for by the empty title and the
 * closed menu rather than by a sleep.
 *
 * **The press is the keyboard's, since #261.** The rows are the registry menu's now,
 * and a menu opens on `pointerdown` and selects on `pointerup`: a synthetic
 * `element.click()` dispatches only `click`, so it neither opened the menu nor ran
 * the row. A coordinate press would work in a healthy pass but not in the
 * falsification one, whose injections deliberately push the row's right end out of
 * the viewport — there a press is dropped without a word. Focus plus a real Enter is
 * the gesture a visitor makes with a keyboard, and it reaches the menu whatever the
 * injected layout did to its position.
 *
 * The trigger press is retried once: the `files` hook and this one run in the same
 * pass, and a menu Radix has only just begun to close can swallow the opening
 * press, leaving the row this helper waits for absent (measured twice in five full
 * passes, and never reproduced when the pass was re-run). A second press after a
 * frame opens the menu the visitor would have seen, so the retry is the gesture's
 * own idempotence rather than a sleep; a third failure still returns `清空` and
 * reddens the claim.
 */
async function clearRichTextDocument(client) {
  let pressed = false;

  for (let attempt = 0; attempt < 2 && !pressed; attempt++) {
    const focused = await client.evaluate(`(() => {
      const trigger = document.querySelector('[aria-label="文件"]');
      if (trigger === null) return false;
      trigger.focus();
      return true;
    })()`);
    if (focused !== true) return "文件";

    await pressEnter(client);

    for (let poll = 0; poll < 20; poll++) {
      const waiting =
        (await client.evaluate(`(() => {
          const row = [...document.querySelectorAll('[role="menuitem"]')].find(
            (candidate) => (candidate.textContent || '').trim() === '清空',
          );
          if (row === undefined) return false;
          row.focus();
          return true;
        })()`)) === true;
      if (waiting) {
        await pressEnter(client);
        pressed = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  if (!pressed) return "清空";

  for (let attempt = 0; attempt < 20; attempt++) {
    const cleared = await client.evaluate(`(() => {
      const title = document.querySelector('[data-slot="rich-text-canvas"] h1');
      const editable = document.querySelector('[contenteditable="true"]');
      const menu = document.querySelector('[role="menu"][aria-label="文件"]');
      return (
        title !== null &&
        (title.textContent || '').trim() === '' &&
        editable !== null &&
        (editable.children.length === 2) &&
        menu === null
      );
    })()`);
    if (cleared === true) {
      /*
       * The registry restores the focus to the trigger when its menu closes, and that
       * focus — on a control inside the sticky row — scrolls the page back to the top.
       * The restore lands a frame after the menu unmounts, so a caller that scrolled as
       * soon as the menu was gone would have that scroll undone under it: that is how
       * the slash menu came to be read 304px above the document top, with the caret at
       * 426 and the page at scroll 0 while the page could still scroll. Waiting for the
       * focus makes the caller's scroll the last one.
       */
      await waitForFocus(client, '[aria-label="文件"]');
      return "cleared";
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return "清空";
}

/**
 * Type a document long enough that its first line can be scrolled out of a 900px
 * viewport (#252).
 *
 * The pinned-row claim needs the browser's own caret scrolling, which only happens
 * when the caret is off screen: a short document cannot put the first line above the
 * viewport, so the padding would be untested. The text goes in through
 * `Input.insertText` — the browser's own typing, so the document is ProseMirror's —
 * and the paragraph is then left with the caret on its first line while the page is
 * scrolled to its end. That is the state the claim's `read` types into.
 *
 * The press lands on the paragraph's own first line rather than on a position from
 * a DOM range: a range plus `selectionchange` is not always adopted as the editor's
 * selection (the same finding `selectTextOnce` records), and a caret placed by a
 * real press is the one the browser will scroll back to. `清空` first is the page's
 * own action, so a sweep cannot pile a second long paragraph into a draft the
 * previous case already filled.
 *
 * Throws rather than returning quietly: a page this claim cannot reach is not a page
 * whose caret was measured.
 */
const PINNED_ROW_PROBE = "这是一段用来验证光标滚动的话。".repeat(120);

async function typeLongDocument(client) {
  const cleared = await clearRichTextDocument(client);
  if (cleared !== "cleared") {
    throw new Error(`the pinned row's claim could not clear the document: ${cleared}`);
  }

  /*
   * The paragraph is reached by the keyboard, not by a press on its line. A press
   * below the empty title maps to the title's own position in this editor (measured:
   * the DOM selection lands in the `h1`, and the text typed next goes to the title).
   * Ctrl+Home then ArrowDown is the walk a writer already uses to start the body,
   * and it lands the caret on the first line whether or not the title is empty.
   */
  const pressKey = async (key, code, keyCode, modifiers = 0) => {
    await client.send("Input.dispatchKeyEvent", {
      code,
      key,
      modifiers,
      nativeVirtualKeyCode: keyCode,
      type: "keyDown",
      windowsVirtualKeyCode: keyCode,
    });
    await client.send("Input.dispatchKeyEvent", {
      code,
      key,
      modifiers,
      nativeVirtualKeyCode: keyCode,
      type: "keyUp",
      windowsVirtualKeyCode: keyCode,
    });
  };

  /*
   * The editor is focused directly and the caret walked with the keyboard, rather
   * than pressed into place. A press was the way this worked until #253's review made
   * the claim read more of the page, and it is not reliable on a document that has
   * just been cleared: measured twice in full `--falsify` runs, the press landed on
   * the empty body paragraph (`elementFromPoint` answered the `p`) and the editor
   * still did not take the caret — the DOM's selection stayed where an earlier
   * surface had left it — so the keyboard walk started in the wrong block. A focus
   * plus real keys needs no coordinates, and the keys still go through ProseMirror's
   * own keymap, so the caret that types the long document is the editor's own; the
   * retry is for the frame a page needs between being cleared and taking a focus.
   */
  let inParagraph = false;

  for (let attempt = 0; attempt < 2 && !inParagraph; attempt++) {
    const focused = await client.evaluate(`(() => {
      const editable = document.querySelector('[contenteditable="true"]');
      if (editable === null) return 'the editor';
      editable.focus();
      return document.activeElement === editable ? '' : 'focus';
    })()`);
    if (focused !== "") throw new Error(`the pinned row's claim could not focus ${focused}`);

    await pressKey("Home", "Home", 36, 2);
    await pressKey("ArrowDown", "ArrowDown", 40);

    inParagraph = await client.evaluate(`(() => {
      const selection = getSelection();
      let node = selection === null ? null : selection.anchorNode;
      if (node === null) return false;
      let block = node.nodeType === 3 ? node.parentElement : node;
      while (block !== null && block.parentElement !== null && block.parentElement.getAttribute('contenteditable') !== 'true') {
        block = block.parentElement;
      }
      return block !== null && block.tagName === 'P';
    })()`);

    if (!inParagraph) await new Promise((resolve) => setTimeout(resolve, 250));
  }

  if (!inParagraph) {
    const state = await client.evaluate(`(() => {
      const selection = getSelection();
      const anchor = selection === null ? null : selection.anchorNode;
      const editable = document.querySelector('[contenteditable="true"]');
      return JSON.stringify({
        anchor: anchor === null ? null : (anchor.nodeType === 3 ? anchor.parentElement.tagName : anchor.nodeName),
        anchorHtml: anchor === null ? null : (anchor.parentElement?.outerHTML ?? "").slice(0, 120),
        blocks: editable === null ? null : [...editable.children].map((child) => child.tagName),
        focused: document.activeElement === null ? null : (document.activeElement.getAttribute('contenteditable') ?? document.activeElement.tagName),
        hasFocus: document.hasFocus(),
        scrollX: Math.round(window.scrollX),
        scrollY: Math.round(window.scrollY),
      });
    })()`);
    throw new Error(
      `the pinned row's claim could not put the caret in the body paragraph: ${state}`,
    );
  }

  await client.send("Input.insertText", { text: PINNED_ROW_PROBE });

  let arrived = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    const length = await client.evaluate(`(() => {
      const editable = document.querySelector('[contenteditable="true"]');
      const paragraph = editable === null ? null : [...editable.children].find((child) => child.tagName === 'P');
      return paragraph === null ? 0 : (paragraph.textContent || '').length;
    })()`);
    if (length >= PINNED_ROW_PROBE.length) {
      arrived = true;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!arrived) throw new Error("the long document never reached the body paragraph");

  // The insert left the caret at the paragraph's end. Ctrl+Home then ArrowDown is
  // the same walk to the first line; the caret is now above the viewport once the
  // page is taken to its end, which is the state the browser's own scroll rescues.
  await pressKey("Home", "Home", 36, 2);
  await pressKey("ArrowDown", "ArrowDown", 40);

  const backOnFirstLine = await client.evaluate(`(() => {
    const selection = getSelection();
    let node = selection === null ? null : selection.anchorNode;
    if (node === null) return false;
    let block = node.nodeType === 3 ? node.parentElement : node;
    while (block !== null && block.parentElement !== null && block.parentElement.getAttribute('contenteditable') !== 'true') {
      block = block.parentElement;
    }
    return block !== null && block.tagName === 'P';
  })()`);
  if (backOnFirstLine !== true) {
    throw new Error("the pinned row's claim could not put the caret back on the first line");
  }

  await client.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)");
  await new Promise((resolve) => setTimeout(resolve, 150));
}

async function measureSlashMenu(client, slash, row) {
  const scroll = await client.evaluate("window.scrollY");

  const cleared = await clearRichTextDocument(client);
  if (cleared !== "cleared") {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: cleared };
  }

  /*
   * The caret goes in with the keyboard for the reason the hook's own comment
   * records: a press on a document that has just been cleared can focus the editor
   * without taking the caret, and repairing that with a key would hide whatever
   * caused it. Ctrl+Home then ArrowDown is the primary placement, not a repair.
   */
  const pressKey = async (key, code, keyCode, modifiers = 0) => {
    for (const type of ["keyDown", "keyUp"]) {
      await client.send("Input.dispatchKeyEvent", {
        code,
        key,
        modifiers,
        nativeVirtualKeyCode: keyCode,
        type,
        windowsVirtualKeyCode: keyCode,
      });
    }
  };

  const focused = await client.evaluate(`(() => {
    const editable = document.querySelector('[contenteditable="true"]');
    if (editable === null) return '编辑器';
    editable.focus();
    return document.activeElement === editable ? '' : '焦点';
  })()`);
  if (focused !== "") {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: focused };
  }

  await pressKey("Home", "Home", 36, 2);
  await pressKey("ArrowDown", "ArrowDown", 40);

  const landed = await client.evaluate(`(() => {
    const editable = document.querySelector('[contenteditable="true"]');
    if (editable === null) return JSON.stringify({ missing: '编辑器' });
    const block = [...editable.children].find((child) => child.tagName === 'P');
    if (block === undefined) return JSON.stringify({ missing: '正文段' });
    const selection = window.getSelection();
    const anchor = selection === null ? null : selection.anchorNode;
    if (anchor === null || !(anchor === block || block.contains(anchor))) {
      return JSON.stringify({ missing: '正文段开头的光标' });
    }
    /*
     * The paragraph is landed by arithmetic on its document offset, not by
     * scrollIntoView: that call also walks the ancestors, and a clipped ancestor can
     * swallow the scroll so the page stays where it was while the call reports success
     * (CI: caret at 426 in a 667px viewport on a page that could still scroll, so the
     * 726px slash menu flipped above the caret and its first seven rows were
     * unreachable).
     *
     * 120 is the pinned row's 60 plus the rail's own 60, and not the 68 the document's
     * scroll padding would give: a block whose top sits between the row's bottom edge
     * and about 108 puts 在上方插入 over the row's own controls, and the row's 撤销
     * then answers on a 9px strip. Clear of both is what makes this landing a state
     * the claim can be read in.
     */
    window.scrollTo(0, 0);
    const documentTop = block.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, Math.max(0, documentTop - 120));

    return JSON.stringify({ ok: true });
  })()`);
  const placement = JSON.parse(landed);
  if (placement.ok !== true) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: placement.missing };
  }

  await client.send("Input.insertText", { text: "/" });

  const triggered = await client.evaluate(`(() => {
    const editable = document.querySelector('[contenteditable="true"]');
    const block = editable === null ? null : [...editable.children].find((child) => child.tagName === 'P');
    return block !== null && (block.textContent || '').startsWith('/');
  })()`);
  if (triggered !== true) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: "正文段开头的 /" };
  }

  await waitForElement(client, slash.menu);

  const open = await client.evaluate(
    `document.querySelector(${JSON.stringify(slash.menu)}) !== null`,
  );
  if (open !== true) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: "插入内容" };
  }

  await client.settle();
  const reading = JSON.parse(await client.evaluate(SLASH_MENU(slash, row)));

  if (reading.open !== true) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: "插入内容（读数前关闭了）" };
  }

  // The browser's own Escape closes the menu and keeps the slash; the editor's own
  // undo then takes that slash back out. Both are real key events, so the plugin's
  // key handler and ProseMirror's history are the handlers a writer's keys reach.
  await client.send("Input.dispatchKeyEvent", {
    code: "Escape",
    key: "Escape",
    nativeVirtualKeyCode: 27,
    type: "keyDown",
    windowsVirtualKeyCode: 27,
  });
  await client.send("Input.dispatchKeyEvent", {
    code: "Escape",
    key: "Escape",
    nativeVirtualKeyCode: 27,
    type: "keyUp",
    windowsVirtualKeyCode: 27,
  });
  await waitForGone(client, slash.menu);

  await client.send("Input.dispatchKeyEvent", {
    code: "KeyZ",
    key: "z",
    modifiers: 2,
    nativeVirtualKeyCode: 90,
    type: "keyDown",
    windowsVirtualKeyCode: 90,
  });
  await client.send("Input.dispatchKeyEvent", {
    code: "KeyZ",
    key: "z",
    modifiers: 2,
    nativeVirtualKeyCode: 90,
    type: "keyUp",
    windowsVirtualKeyCode: 90,
  });

  await client.evaluate(`window.scrollTo(0, ${scroll})`);
  return reading.open === true ? reading : { missing: "插入内容" };
}

/**
 * Reach 转换为 in the selection row and read the menu's own box (#286).
 *
 * The menu exists only between a press and a close, so the state is reached the way a
 * visitor reaches it: `selectTextOnce` puts words in the first block inside the
 * declared editable and selects them (the same probe the selection claim uses, and the
 * only selection the row follows), the row's leading trigger is pressed by name, the
 * list is waited for by its own name rather than by a sleep, and the box is read after
 * the popover's entrance has finished — the block submenus' hook waits for the same
 * reason. Escape, the browser's own key, closes the menu and returns the focus to the
 * trigger; the page's scroll is put back for the reason the slash hook's is.
 *
 * `missing` is what did not arrive: a declaration that cannot reach its own state is a
 * failure, not silence.
 */
async function measureConvertMenu(client, convert) {
  const scroll = await client.evaluate("window.scrollY");

  await selectTextOnce(client, { block: `${convert.editable} > :first-child` });
  await waitForElement(client, convert.trigger);

  const pressed = await clickOnce(client, convert.trigger);
  if (pressed !== true) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: "转换为（选择行里没有那个触发器）" };
  }

  await waitForElement(client, convert.menu);

  const opened = await client.evaluate(
    `document.querySelector(${JSON.stringify(convert.menu)}) !== null`,
  );
  if (opened !== true) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: "转换为" };
  }

  await client.settle();
  const reading = JSON.parse(await client.evaluate(CONVERT_MENU_BOX(convert)));

  // The menu is transient, and the claims after this one read the page they expect:
  // Escape is the visitor's own way out, and the one close that leaves the focus on
  // the control the menu came from.
  for (const type of ["keyDown", "keyUp"]) {
    await client.send("Input.dispatchKeyEvent", {
      code: "Escape",
      key: "Escape",
      nativeVirtualKeyCode: 27,
      type,
      windowsVirtualKeyCode: 27,
    });
  }
  await waitForGone(client, convert.menu);

  await client.evaluate(`window.scrollTo(0, ${scroll})`);
  return reading;
}

/**
 * Reach the one state the 表格 control exists in, and read it with its menu (#250).
 *
 * The control is conditional — it renders only while the caret is inside a table —
 * so it is not in the page's resting list. This hook reaches the state itself, which
 * an Instrument is allowed to do (`CONTEXT.md`, "Instrument"): the body paragraph
 * takes a `/`, the slash menu is waited for by its own name, and its 表格 row is
 * pressed with the browser's own click event. The table the row inserts is the
 * documented 3 × 3, so the state is the one a writer reaches, not a second one built
 * for the measurement.
 *
 * When the draft already holds a table — the Instrument's Chrome keeps a profile
 * between runs — the caret is put inside its first cell instead of inserting a
 * second, the way the image hook presses a picture the draft already holds. A table
 * this hook inserted is deleted again through the menu's own 删除表格 row, so the
 * sweep cannot pile tables into the draft and the claims that run after this one see
 * the page they expect. A table that was already there is left alone.
 *
 * The whole-pixel landing and the rows' walk are `TABLE_CONTROL`'s and `TABLE_MENU`'s.
 * `missing` is what did not arrive: a declaration that cannot reach its own state is
 * a failure, not silence.
 */
async function measureTableControl(client, table) {
  const scroll = await client.evaluate("window.scrollY");

  const reached = await reachTableState(client, table);
  if (reached !== "inserted" && reached !== "existing") {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: reached };
  }

  await waitForElement(client, table.trigger);
  const read = JSON.parse(await client.evaluate(TABLE_CONTROL(table)));
  if (read.missing !== undefined) {
    await client.evaluate(`window.scrollTo(0, ${scroll})`);
    return { missing: read.missing };
  }

  // The trigger took the focus above; Enter is what opens a registry menu from it.
  await pressEnter(client);

  await waitForElement(client, table.menu);
  await client.settle();
  const menu = JSON.parse(await client.evaluate(TABLE_MENU(table)));

  // The row is the page's own way out of the state it opened: pressing it is the
  // same action a visitor takes, and it closes the popover as it runs. A table that
  // was already in the draft is left where it was.
  if (menu.open === true) await leaveTableState(client, table, reached);

  await client.evaluate(`window.scrollTo(0, ${scroll})`);

  return menu.open === true ? { control: read.control, rows: menu.rows } : { missing: "表格操作" };
}

/**
 * Leave the in-table state through the page's own menu (#250).
 *
 * A table this Instrument inserted is deleted again with the menu's 删除表格 row, so
 * the sweep cannot pile tables into the draft and the claims that run after it see
 * the page they expect; a table that was already there is left alone. If the row
 * cannot be found the popover is closed the way it was opened, so a failed cleanup
 * cannot leave it over the next claim.
 */
async function leaveTableState(client, table, reached) {
  if (reached !== "inserted") return;

  const focused =
    (await client.evaluate(`(() => {
      const menu = document.querySelector(${JSON.stringify(table.menu)});
      if (menu === null) return false;
      const row = [...menu.querySelectorAll('[role="menuitem"]')].find(
        (item) => (item.textContent || '').trim() === '删除表格',
      );
      if (row === undefined) return false;
      row.focus();
      return true;
    })()`)) === true;

  // Enter runs the focused row; a synthetic `click` does not reach a registry menu
  // item (#262). Escape closes the menu if the row could not be found, which is the
  // same state a visitor would be left in rather than a menu over the next claim.
  if (focused) {
    await pressEnter(client);
  } else {
    await client.send("Input.dispatchKeyEvent", {
      code: "Escape",
      key: "Escape",
      nativeVirtualKeyCode: 27,
      type: "keyDown",
      windowsVirtualKeyCode: 27,
    });
    await client.send("Input.dispatchKeyEvent", {
      code: "Escape",
      key: "Escape",
      nativeVirtualKeyCode: 27,
      type: "keyUp",
      windowsVirtualKeyCode: 27,
    });
  }
  await waitForGone(client, table.menu);
  // The same deferred focus return the file menu's clear waits for: the trigger is in
  // the sticky row, and focusing it scrolls the page to the top after the menu is gone.
  await waitForFocus(client, table.trigger);
}

/**
 * The row's fit in its two rare, wider states (#253's review of #251).
 *
 * The resting row fits at 360, 375 and 390 — that is the premise the middle scroll
 * region was retired on — and two states the spec did not enumerate make it wider:
 * 表格 is present (+44px and its gaps), and a refused save brings the failure
 * sentence and 重试 (+134px at the right end). The region scrolls again, so what this
 * reads is that the overflow stays inside the card: both of the row's regions are
 * drawn inside its content box, the middle clips what it cannot fit, and 文件 keeps
 * the box it has at rest on the axes that do not move with the row. Since #255 the
 * card's own box grows with its content until the column caps it, so the trigger's
 * left edge travels with the row; width, height and top are compared back to the
 * resting reading, and its right edge to the row's own right content edge.
 *
 * Both states are reached the way a visitor reaches them. The first is the slash
 * menu's 表格 row — `reachTableState`, the same hook the 表格 reading uses, so there
 * is one way into that state and not two. The second is a browser-refused write: the
 * one `put` the page attempts throws the quota error a full disk raises, exactly as
 * the gate refuses one, and the failure sentence is waited for by its own words.
 * 重试 is the page's own recovery and the patched `put` passes through afterwards, so
 * the page is back in its saved state before the next state is reached.
 *
 * `missing` is what did not arrive, so a state this reading cannot reach reddens the
 * claim instead of passing on a page it never saw.
 */
async function measureRowFit(client, page) {
  const resting = JSON.parse(await client.evaluate(ROW_FIT(page)));
  if (resting.missing !== undefined) return { missing: resting.missing, resting };

  const installed = await client.evaluate(`(() => {
    if (typeof IDBObjectStore === 'undefined') return 'IDBObjectStore';
    const original = IDBObjectStore.prototype.put;
    let refused = false;
    IDBObjectStore.prototype.put = function (value, key) {
      if (!refused) {
        refused = true;
        throw new DOMException('the Instrument refused this write', 'QuotaExceededError');
      }
      return original.call(this, value, key);
    };
    return 'installed';
  })()`);

  let failed = { missing: installed };
  if (installed === "installed") {
    await client.send("Input.insertText", { text: "X" });
    const arrived = await waitForSaveStatus(client, "保存失败");

    failed = arrived ? JSON.parse(await client.evaluate(ROW_FIT(page))) : { missing: "保存失败" };

    if (arrived) {
      await clickOnce(client, `${page.row} [data-slot="rich-text-save-status"] button`);
      await waitForSaveStatus(client, "已保存到本机");
    }
  }

  let table = { missing: page.table === undefined ? "the 表格 declaration" : "the 表格 control" };
  if (page.table !== undefined) {
    const reached = await reachTableState(client, page.table);

    if (reached === "inserted" || reached === "existing") {
      await waitForElement(client, page.table.trigger);
      table = JSON.parse(await client.evaluate(ROW_FIT(page)));
      await leaveTableState(client, page.table, reached);
    } else {
      table = { missing: reached };
    }
  }

  return { failed, resting, table };
}

/**
 * Wait for the save status to say one of its four sentences (#253).
 *
 * The write is debounced by 800ms, so the sentence arrives a beat after the edit; it
 * is waited for by its own words rather than by a sleep, so a status that never
 * changes reddens the claim instead of being read as the state it was not in.
 */
async function waitForSaveStatus(client, text) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const shown = await client.evaluate(`(() => {
      const status = document.querySelector('[data-slot="rich-text-save-status"]');
      return status !== null && (status.textContent || '').includes(${JSON.stringify(text)});
    })()`);
    if (shown === true) return true;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return false;
}

/**
 * Put the caret inside a table, inserting the documented one when the document has
 * none (#250).
 *
 * `existing` and `inserted` are the two states the reading is taken in; any other
 * answer names what was missing (the editor, a paragraph to type into, the slash
 * menu, its row, the table itself) so the claim can say what failed rather than
 * pass on a page it never reached.
 *
 * The caret is placed through the browser's own range and announced the way a real
 * selection is, which is how ProseMirror's document listener reads it — the seam
 * `selectTextOnce` and `caretInFirstBlock` already use.
 */
async function reachTableState(client, table) {
  const existing = await client.evaluate(`(() => {
    const editable = document.querySelector('[contenteditable="true"]');
    if (editable === null) return 'editor';
    const cell = editable.querySelector('table th, table td');
    if (cell === null) return 'none';
    editable.focus();
    const range = document.createRange();
    range.selectNodeContents(cell);
    range.collapse(true);
    const selection = window.getSelection();
    if (selection === null) return 'selection';
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    return 'existing';
  })()`);
  if (existing !== "none") return existing;

  const placed = await client.evaluate(`(() => {
    const editable = document.querySelector('[contenteditable="true"]');
    if (editable === null) return 'editor';
    const block = editable.querySelector('p');
    if (block === null) return 'paragraph';
    editable.focus();
    const range = document.createRange();
    range.selectNodeContents(block);
    range.collapse(true);
    const selection = window.getSelection();
    if (selection === null) return 'selection';
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    return 'placed';
  })()`);
  if (placed !== "placed") return placed;

  await client.send("Input.insertText", { text: "/" });
  await waitForElement(client, table.slashMenu);

  const applied = await client.evaluate(`(() => {
    const menu = document.querySelector(${JSON.stringify(table.slashMenu)});
    if (menu === null) return '插入内容';
    const row = [...menu.querySelectorAll('[role="menuitem"]')].find(
      (item) => (item.textContent || '').trim() === '表格',
    );
    if (row === undefined) return '表格';
    row.click();
    return 'applied';
  })()`);
  if (applied !== "applied") return applied;

  await waitForElement(client, table.canvasTable);
  const arrived =
    (await client.evaluate(
      `document.querySelector(${JSON.stringify(table.canvasTable)}) !== null`,
    )) === true;

  return arrived ? "inserted" : "表格";
}

/**
 * One control's line, which is the whole of what `hit-areas` says about it: the box
 * it draws, the overlay it declares, and the area a pointer really answers on.
 *
 * Shared by the page's own controls and the file menu's rows (#238 row 3), because a
 * row is reported as the control it is — the same line, the same floor, the same
 * reading.
 */
function hitAreaLine(control) {
  // A disabled control is left in the report by name rather than measured: the
  // incoming layer gives it `pointer-events: none`, so no pointer can reach it
  // and there is no hit area to require. The class is still required of it by
  // the carriers above, so this is a recorded exception rather than a control
  // outside the Instrument's sight (#130).
  if (control.disabled === true) {
    return {
      ok: true,
      line: `  SKIP  ${control.control} — disabled, so no pointer can reach it; drawn ${control.drawn}`,
    };
  }
  const ok = control.x >= SPAN_RESOLUTION && control.y >= SPAN_RESOLUTION;
  return {
    ok,
    line: `  ${ok ? "PASS" : "FAIL"}  ${control.control} — drawn ${control.drawn}, declared ::after ${control.declared}, hit-testable ${control.x}x${control.y}`,
  };
}

/**
 * Whether a box is drawn inside another one, with the 1px tolerance every reading
 * on this page uses (boxes are fractional, and a hairline can move an integer).
 */
function boxInside(box, content) {
  return (
    box.left >= content.left - 1 &&
    box.right <= content.right + 1 &&
    box.top >= content.top - 1 &&
    box.bottom <= content.bottom + 1
  );
}

/** A row reading's two regions, by the role `ROW_FIT` gave each child. */
function rowRegions(state) {
  return {
    end: state.children.find((child) => child.kind === "end"),
    middle: state.children.find((child) => child.kind === "middle"),
  };
}

/**
 * The end region's place: 文件 is the last control, so its box has to stay inside
 * the row's content box and its right edge on the row's right content edge unless
 * the middle has pushed it out (#255).
 *
 * Only the two wider states call this. At rest the edge is structural — the end
 * group has no right padding and 文件 is its last control — so a flushness clause
 * there can only go red once something is added after it; `judgeRowFit` reads what
 * can fail at rest directly instead (#255's review).
 */
function rowEndProblem(state, label) {
  if (state.trigger === null) return `${label}: 文件 could not be read`;
  if (
    state.trigger.left < state.content.left - 1 ||
    state.trigger.right > state.content.right + 1
  ) {
    return `${label}: 文件 is drawn outside the row's content box (${Math.round(state.trigger.left)}..${Math.round(state.trigger.right)} in ${Math.round(state.content.left)}..${Math.round(state.content.right)})`;
  }
  if (Math.abs(state.trigger.right - state.content.right) > 1) {
    return `${label}: 文件's right edge is ${Math.round(state.content.right - state.trigger.right)}px from the row's right content edge`;
  }

  return null;
}

/**
 * The axes of 文件 that must not change with the row's width (#255's review).
 *
 * `left` is deliberately absent: the card hugs its content, so the row's right end
 * grows with it and the trigger's left edge travels too. Width, height and top are
 * the axes a squeezed or displaced trigger loses, and the edge clause in
 * `rowEndProblem` cannot see them — a `文件` squeezed to zero width still has its
 * right edge on the row's right content edge. Comparing the three back to the
 * resting reading is what makes that case red.
 */
function triggerDeformationProblem(read, resting, label) {
  if (read.trigger === null) return null; // `rowEndProblem` already names it.
  if (resting.trigger === null) return `${label}: the resting row has no 文件 to compare against`;

  const moved = ["width", "height", "top"]
    .filter((axis) => Math.abs(read.trigger[axis] - resting.trigger[axis]) > 1)
    .map(
      (axis) => `${axis} ${Math.round(resting.trigger[axis])} → ${Math.round(read.trigger[axis])}`,
    );

  return moved.length === 0
    ? null
    : `${label}: 文件 changed its ${moved.join(", ")} from the resting state`;
}

/**
 * The row's two wider states against its own box (#253's review of #251).
 *
 * The reading is three states of the same four numbers: the row's content box, its
 * two children's boxes, and 文件's box. The predicate is the one the review named —
 * no child of the row is drawn outside its content box, and the end region stays at
 * the row's right content edge — plus the premise it rests on: the resting row does
 * not scroll (that is what the middle region was retired on) and the row's height
 * does not change in either rare state (that is what the pre-hydration placeholder
 * is promised).
 *
 * "文件 does not move" was the #253 review's phrasing, and it was a property of a
 * row that was the column's width: the end region was pinned to a fixed right edge,
 * so a middle that grew could only push it out. #255 makes the card hug its content,
 * so the card's box itself grows until the column caps it and 文件's left edge moves
 * with it; what survives is the rest of the box — width, height and top compared back
 * to the resting reading — with the right edge on the row's own right content edge,
 * never pushed past it. The middle's clipping is what keeps the two from overlapping.
 * The resting state asks only what can fail there: the middle not scrolling and both
 * regions inside the content box; the edge is structural at rest and is not re-read.
 *
 * A middle region that overflows is not a failure by itself — that is the state the
 * region exists for — but it has to clip what it cannot fit, or the overflow is
 * painted over the save status. `overflow-x` is read from the computed style rather
 * than assumed from the class, so a rule that turns the clipping off reddens this
 * line.
 *
 * `missing` is what did not arrive: a state this reading could not reach fails here
 * rather than printing a green line about a state it never saw.
 */
function judgeRowFit(fit) {
  const problems = [];

  if (fit === undefined || fit.resting === undefined || fit.resting.missing !== undefined) {
    return {
      ok: false,
      line: `  FAIL  the row's fit has no ${fit?.resting?.missing ?? "row"} to read — the page never drew the row this reading is about`,
    };
  }

  const resting = fit.resting;
  const restingRegions = rowRegions(resting);

  if (restingRegions.middle === undefined || restingRegions.end === undefined) {
    problems.push("the row does not have its two regions");
  } else {
    if (restingRegions.middle.scrollWidth > restingRegions.middle.clientWidth + 1) {
      problems.push(
        `the resting row scrolls (${restingRegions.middle.scrollWidth}px of content in ${restingRegions.middle.clientWidth}px)`,
      );
    }
    for (const child of resting.children) {
      if (!boxInside(child.box, resting.content)) {
        problems.push(`at rest the ${child.kind} region is drawn outside the row's content box`);
      }
    }
  }

  const states = [
    { key: "table", label: "with 表格 present" },
    { key: "failed", label: "with the failure sentence showing" },
  ];
  const summaries = [];

  for (const state of states) {
    const read = fit[state.key];
    if (read === undefined || read.missing !== undefined) {
      problems.push(`${state.label}: ${read?.missing ?? "nothing"} did not arrive`);
      continue;
    }

    for (const child of read.children) {
      if (!boxInside(child.box, read.content)) {
        problems.push(
          `${state.label}: the ${child.kind} region is drawn outside the row's content box (${Math.round(child.box.left)}..${Math.round(child.box.right)} in ${Math.round(read.content.left)}..${Math.round(read.content.right)})`,
        );
      }
      if (
        child.kind === "middle" &&
        child.scrollWidth > child.clientWidth + 1 &&
        child.overflowX === "visible"
      ) {
        problems.push(`${state.label}: the middle region overflows and does not clip it`);
      }
    }

    if (Math.abs(read.height - resting.height) > 1) {
      problems.push(
        `${state.label}: the row is ${Math.round(read.height)}px tall instead of ${Math.round(resting.height)}px`,
      );
    }

    const end = rowEndProblem(read, state.label);
    if (end !== null) problems.push(end);

    const deformed = triggerDeformationProblem(read, resting, state.label);
    if (deformed !== null) problems.push(deformed);

    const readRegions = rowRegions(read);
    summaries.push(
      `${state.label}: row ${Math.round(read.height)}px, middle ${
        readRegions.middle === undefined
          ? "absent"
          : `${Math.round(readRegions.middle.box.left)}..${Math.round(readRegions.middle.box.right)} (${readRegions.middle.scrollWidth}px of content in ${readRegions.middle.clientWidth}px, overflow-x ${readRegions.middle.overflowX})`
      } inside the row's ${Math.round(read.content.left)}..${Math.round(read.content.right)}`,
    );
  }

  const ok = problems.length === 0;

  return {
    ok,
    line: `  ${ok ? "PASS" : "FAIL"}  the row's children stay inside its content box, and 文件 keeps its width, height and top and stays at the row's right edge in its two wider states — ${summaries.join("; ")}${ok ? "" : ` — ${problems.join("; ")}`}`,
  };
}

/**
 * The row's own box, centred over the canvas and no wider than the column (#255).
 *
 * Two clauses, because a row can fail the ticket in two different ways: a row that
 * is not centred has stopped belonging to the document under it, and a row wider
 * than the column has escaped the frame that holds it. The tolerance is the ±1px
 * every reading on this page uses: the boxes are fractional and a hairline can move
 * an integer.
 *
 * A full-width row is not a failure by itself — the capped states are the row doing
 * the right thing at a phone width — so this predicate does not assert a narrow
 * row; what it asserts is the pair the spec names, and the falsification forces the
 * row to the viewport's width, which is wider than the column and therefore off the
 * canvas's centre line as well.
 */
function judgeRowBox(box) {
  if (box === undefined || box.missing !== undefined) {
    return {
      ok: false,
      line: `  FAIL  the row's box has no ${box?.missing ?? "row"} to read — the page never drew the row this reading is about`,
    };
  }

  const rowCentre = (box.row.left + box.row.right) / 2;
  const canvasCentre = (box.canvas.left + box.canvas.right) / 2;
  const offCentre = Math.abs(rowCentre - canvasCentre);
  const overflow = box.row.width - box.column.contentWidth;
  const problems = [];

  if (offCentre > 1) {
    problems.push(
      `the row's centre is ${Math.round(offCentre)}px off the canvas's (${Math.round(rowCentre)} against ${Math.round(canvasCentre)})`,
    );
  }
  if (overflow > 1) {
    problems.push(
      `the row is ${Math.round(overflow)}px wider than the column's content box (${Math.round(box.row.width)}px in ${Math.round(box.column.contentWidth)}px)`,
    );
  }

  const ok = problems.length === 0;

  return {
    ok,
    line: `  ${ok ? "PASS" : "FAIL"}  the row is centred over the canvas and no wider than the column — row ${Math.round(box.row.left)}..${Math.round(box.row.right)} (${Math.round(box.row.width)}px), centre ${Math.round(rowCentre)} against the canvas's ${Math.round(canvasCentre)}, column content ${Math.round(box.column.contentLeft)}..${Math.round(box.column.contentRight)} (${Math.round(box.column.contentWidth)}px)${ok ? "" : ` — ${problems.join("; ")}`}`,
  };
}

// ===== claims registry =====

/**
 * The claims are data in `touch-target-claims.mjs`, beside the readings rather
 * than among them: one record per claim, carrying its name, the reading builder
 * it evaluates, the predicate that judges the reading, and the route that can
 * turn it red. The module imports this file's readings, helpers and constants
 * back through the deliberate cycle its header explains; this file imports the
 * table, so a claim is added in one place and the functions below read it.
 */

/**
 * One claim's context: what is being measured, and the readings it has asked for.
 *
 * `read` takes each expression at most once per context — three claims share the one
 * measurement, and paying for it three times would make the pass slower than it has
 * ever been. `reset` is how a caller says the page has moved on (a tab opened, a
 * ratio picked, a style injected) and the next `read` has to look again.
 *
 * Taken as one object rather than six positional arguments: `client`, `pointer`,
 * `scheme` and `shape` travel together to every caller, and a context built with two
 * of them swapped would measure the wrong thing silently.
 */
function context({ client, page, pointer, scheme, section, shape }) {
  const readings = new Map();
  return {
    carriers: [...(page.carriers ?? []), ...(section?.carriers ?? [])],
    client,
    narrow: shape.width < NARROW_BELOW,
    names: [...page.controls, ...(section?.controls ?? [])],
    // The regions `no-outgoing-layer` scans on this page. A page that declares
    // nothing is held to the whole document: the strictest reading is the one a
    // silence gets, because "I did not say" is not "I claim less".
    outgoing: page.outgoing ?? ["body"],
    page,
    pointer,
    presence: section?.presence,
    read: async (key, expression) => {
      if (!readings.has(key)) readings.set(key, JSON.parse(await client.evaluate(expression)));
      return readings.get(key);
    },
    reset: () => readings.clear(),
    scheme,
    section,
  };
}

/**
 * Walk the registry for one context: every claim of this scope, prepared, read,
 * judged, printed, counted. The `per` check lives here rather than at the two call
 * sites, so "which claims run now" is answered in one place.
 */
async function runClaims(scope, ctx) {
  let failures = 0;
  for (const claim of CLAIMS) {
    if (claim.per !== scope) continue;
    if (claim.only !== undefined && !claim.only(ctx)) continue;
    failures += reportResults(await runClaim(claim, ctx));
  }
  return failures;
}

/**
 * Evaluate one claim: prepare the page, take its reading, apply its own predicate.
 * The single path any claim is ever evaluated by — the sweep below walks the
 * registry through it, and the falsification mode calls it again on a page it has
 * just broken, which is what makes that a replay of the guard rather than a copy.
 *
 * `judge` is synchronous and reads nothing but its reading and the context: a
 * predicate that measured something of its own could not be replayed this way.
 */
async function runClaim(claim, ctx) {
  if (claim.prepare !== undefined) await claim.prepare(ctx);
  return claim.judge(await claim.read(ctx), ctx);
}

/** Print a claim's lines and count what failed. */
function reportResults(results) {
  let failures = 0;
  for (const result of results) {
    if (!result.ok) failures++;
    report(result.line);
  }
  return failures;
}

/**
 * Put the browser in one case: the viewport, the pointer, and the colour scheme the
 * site reads. Taken before a page is opened, because a page that is already loaded
 * does not re-evaluate a media query the same way.
 *
 * The pointer is emulated with touch emulation rather than with media *features*,
 * for the reason `POINTERS` records: `hover` and `pointer` are not emulatable
 * through `setEmulatedMedia` in this Chrome, and sending them anyway is how this
 * file measured a desktop for months while calling it a phone.
 */
async function applyCase(client, shape, pointer, scheme) {
  await client.send("Emulation.setDeviceMetricsOverride", {
    width: shape.width,
    height: shape.height,
    deviceScaleFactor: 1,
    mobile: shape.width < NARROW_BELOW,
  });
  // `maxTouchPoints` is sent only when touch is being switched *on*: the protocol
  // refuses the pair `enabled: false, maxTouchPoints: 0` ("Touch points must be
  // between 1 and 16"), and leaving it off is the same request without the argument
  // it would have rejected.
  await client.send("Emulation.setTouchEmulationEnabled", {
    enabled: pointer.touch,
    ...(pointer.touch ? { maxTouchPoints: 5 } : {}),
  });
  await client.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: scheme }],
  });
}

/**
 * Open one page: navigate (through the shared connection layer, which owns both the
 * arrival check and the wait for React — ADR-0015), and put the file in when the
 * page's controls only exist after something has been dropped. Shared by the sweep
 * and the falsification mode, so "the page as measured" is one definition rather than
 * two that drift.
 *
 * The file itself is the connection layer's `setFile` since #165 — the fingerprint
 * needs exactly the same call now that it reads the second Tool's file list — and
 * the wait after it is *not* a sleep: whatever the file triggers (a row, a
 * background image, 清除) is waited for by name in `waitForControls`, which is both
 * faster and stricter than the 1200 ms this used to wait.
 */
async function openPage(client, baseUrl, page) {
  await client.navigate(`${baseUrl}${page.path}`);
  if (page.fileInput !== undefined) {
    // One file unless the page says its list has to scroll: `fileCount` is the
    // same fixture repeated, handed over in one change, so every pass measures
    // the same page as every other one (#200).
    const count = page.fileCount ?? 1;
    await client.setFile(
      page.fileInput,
      Array.from({ length: count }, () => FIXTURE),
    );
  }
  if (page.convert === true) await convertOnce(client);
}

/**
 * Open one of a page's sections, and wait until every control the page and that
 * section name is on the page — the state every claim is measured in.
 */
async function openSection(client, page, section) {
  if (section.tab !== null) await selectTab(client, section.tab);
  await waitForControls(client, [...page.controls, ...section.controls]);
}

async function sweep(baseUrl) {
  const port = Number(process.env.CDP_PORT ?? 9333);
  const client = await connect(port);
  let failures = 0;

  try {
    for (const shape of CASES) {
      for (const pointer of POINTERS) {
        if (pointer.narrowOnly === true && shape.width >= NARROW_BELOW) continue;

        for (const scheme of SCHEMES) {
          await applyCase(client, shape, pointer, scheme);

          for (const page of PAGES) {
            await openPage(client, baseUrl, page);

            // A page with sections is visited one section at a time: the editor's
            // panels are unmounted when they are not picked (#91), so a flat list of
            // names would be a list of controls that are never on the page together,
            // and the hit areas of the sections nobody opened would never be
            // measured. A page without sections is the single pass it always was.
            const sections = page.sections ?? [{ controls: [], tab: null }];

            for (const [index, section] of sections.entries()) {
              await openSection(client, page, section);

              if (index === 0) {
                report(`\n${shape.width}×${shape.height} ${scheme}${pointer.label} — ${page.path}`);
              }
              if (section.tab !== null) report(`  [${section.tab}]`);

              failures += await runClaims(
                "section",
                context({ client, page, pointer, scheme, section, shape }),
              );
            }

            failures += await runClaims(
              "page",
              context({ client, page, pointer, scheme, section: null, shape }),
            );
          }
        }
      }
    }
  } finally {
    client.close();
  }

  report(
    failures === 0
      ? `\nALL PASS — every control answers at ${SPAN_RESOLUTION}+ on both axes (44 within the probe's resolution)`
      : `\n${failures} FAILURE(S)`,
  );
  process.exitCode = failures === 0 ? 0 : 1;
}

// ===== falsification table =====

/**
 * The table is data in `touch-target-claims.mjs` too: `FALSIFY`, the page its
 * entries default to (`FALSIFY_PAGE`), the roster, and the two-sided coverage
 * rule that refuses a claim with no route, a claim that declares an injection
 * without an entry, and an entry that names no claim. What stays here is what a
 * run does with it: the unlayered injection below, and `falsify` in the runner.
 */

/**
 * Put one rule in the live page, unlayered, and hand back the undo.
 *
 * The element is removed again rather than overridden, so the next entry starts from
 * the page as shipped.
 */
async function inject(client, entry) {
  const id = `falsify-${entry.claim}`;
  const css = `${entry.selector} { ${entry.property}: ${entry.value} }`;
  await client.evaluate(`(() => {
    const style = document.createElement('style');
    style.id = ${JSON.stringify(id)};
    style.textContent = ${JSON.stringify(css)};
    document.head.append(style);
    return true;
  })()`);
  return () => client.evaluate(`document.getElementById(${JSON.stringify(id)})?.remove()`);
}

/** How a claim's result set reads in one phrase. */
const tally = (results) =>
  `${results.length} line(s), ${results.filter((result) => !result.ok).length} red`;
const red = (results) => results.filter((result) => !result.ok);

/**
 * The falsification run: prove that each guard in the list above *can* fail, on the
 * page the sweep measures, without touching the source and without a second build.
 *
 * Per entry: measure the claim (it has to be green — on a page that is already red,
 * an injection proves nothing), inject the rule, measure **the same claim** again
 * through the same `runClaim`, require it to go red, remove the rule, and measure
 * once more to show the page came back. Only the first of those is new work: the
 * reading, the predicate and the report line are the ones the normal pass uses, which
 * is the whole point — a parallel check would prove a copy of the guard.
 *
 * Exit code 1 if any claim stays green under its injection, if one was already red
 * before it, or if the page does not come back green afterwards.
 */
async function falsify(baseUrl) {
  const port = Number(process.env.CDP_PORT ?? 9333);
  const problems = coverageProblems();
  let failures = 0;

  report("Falsification run — the Instrument's own guards, injected one at a time");
  report(falsificationRoster());

  // The declarations are checked before a browser is asked for: a claim that cannot
  // say how it goes red is a source-level mistake, and finding it should not cost a
  // connection, a navigation or thirty seconds.
  if (problems.length > 0) {
    for (const problem of problems) report(`  FAIL  ${problem}`);
    report(`\n${problems.length} COVERAGE FAILURE(S) — nothing was injected`);
    process.exitCode = 1;
    return;
  }

  const client = await connect(port);
  const [scheme] = SCHEMES;

  try {
    for (const entry of FALSIFY) {
      // `coverageProblems` refused an entry that names no claim before the
      // browser was asked for, so this lookup cannot come back empty.
      const claim = CLAIMS.find((candidate) => candidate.name === entry.claim);
      // The entry's own page when it names one, the default otherwise. Resolved per
      // entry rather than once for the run: a claim is proved on the page the sweep
      // measures it on, and an entry whose selector lives on another page would
      // otherwise leave its claim green and read as a failed injection.
      const pageName = entry.page ?? FALSIFY_PAGE;
      const page = PAGES.find((candidate) => candidate.name === pageName);
      if (page === undefined) {
        throw new Error(
          `the falsification list names a page that is not in the registry: ${pageName}`,
        );
      }
      if (
        !CASES.some(
          (shape) => shape.width === entry.case.width && shape.height === entry.case.height,
        )
      ) {
        throw new Error(
          `the falsification list names a viewport the sweep does not measure: ${entry.case.width}×${entry.case.height}`,
        );
      }

      // Which pointer the entry binds on. The desktop pass is the default — it is the
      // strict case for the 44px floor — and an entry that guards what `hover: none`
      // does asks for the touch pass by name.
      const pointer = entry.touch ? POINTERS.find((candidate) => candidate.touch) : POINTERS[0];
      if (pointer === undefined) {
        throw new Error(
          "a falsification entry asks for the touch pointer, and POINTERS declares none",
        );
      }

      // A fresh page per entry, opened the way the sweep opens it — a tab, a file — so
      // what is broken is the page the sweep actually measures. The page's *default*
      // section, because that is the state the page is in before anything is picked;
      // a claim that needs another one opens it in its own `prepare`.
      await applyCase(client, entry.case, pointer, scheme);
      await openPage(client, baseUrl, page);
      const section = page.sections?.[0] ?? { controls: [], tab: null };
      await openSection(client, page, section);
      const ctx = context({ client, page, pointer, scheme, section, shape: entry.case });

      // Every measurement re-reads the page: the whole point is that the reading after
      // the injection is the same expression against a page that has changed.
      const measure = async () => {
        ctx.reset();
        return runClaim(claim, ctx);
      };

      report(`\n${claim.name} @${entry.case.width}×${entry.case.height} — ${claim.about}`);
      report(
        `  inject \`${entry.selector} { ${entry.property}: ${entry.value} }\` — ${entry.note}`,
      );

      const before = await measure();
      const undo = await inject(client, entry);
      const after = await measure();
      await undo();
      const restored = await measure();

      const beforeRed = red(before);
      const afterRed = red(after);
      const restoredRed = red(restored);

      report(`  before:   ${beforeRed.length === 0 ? "PASS" : "RED"} — ${tally(before)}`);
      if (beforeRed.length > 0) {
        failures++;
        report("            (already failing before the injection, so this entry proves nothing)");
        for (const result of beforeRed) report(`  ${result.line}`);
      }
      report(`  after:    ${afterRed.length === 0 ? "STILL GREEN" : "RED"} — ${tally(after)}`);
      for (const result of afterRed) report(`  ${result.line}`);
      if (beforeRed.length === 0 && afterRed.length === 0) failures++;
      report(`  restored: ${restoredRed.length === 0 ? "PASS" : "RED"} — ${tally(restored)}`);
      for (const result of restoredRed) report(`  ${result.line}`);
      if (restoredRed.length > 0) failures++;
    }
  } finally {
    client.close();
  }

  report(
    failures === 0
      ? `\nALL FALSIFIED — every injection turned its claim red, and every page came back green`
      : `\n${failures} FALSIFICATION FAILURE(S)`,
  );
  process.exitCode = failures === 0 ? 0 : 1;
}

// ===== runner =====

const argv = process.argv.slice(2);
const [baseUrl = "http://127.0.0.1:3111"] = argv.filter((argument) => argument !== "--falsify");

if (argv.includes("--falsify")) {
  await falsify(baseUrl);
} else {
  await sweep(baseUrl);
}

/**
 * The readings, helpers and constants `touch-target-claims.mjs` imports back.
 *
 * One block rather than an `export` at each definition: the list is the seam
 * between the two modules, and it is the instrument's measurement surface that
 * the claims module reads, not incidental bindings. The cycle it makes is
 * deliberate; the claims module's header records why it is safe and
 * deterministic.
 */
export {
  BLOCK_HANDLE,
  CARET_LINE,
  caretInFirstBlock,
  clearRichTextDocument,
  CONVERT_MENU_NATURAL,
  CONVERT_MENU_ROWS,
  DROPZONE,
  hitAreaLine,
  IMAGE_MEASURE,
  IMAGE_PANEL,
  judgeRowBox,
  judgeRowFit,
  LAYOUT,
  MEASURE,
  measureBlockMenus,
  measureConvertMenu,
  measureFileMenu,
  measureRowFit,
  measureSlashMenu,
  measureTableControl,
  measureUploadBlock,
  openSection,
  PINNED_ROW,
  placeCaretInBody,
  PREVIEW_MAX_SHARE,
  readCarriers,
  READING_MEASURE,
  readOutgoing,
  readPresence,
  RESULT_ROW,
  ROW_BOX,
  selectImageOnce,
  SELECTION_CLEARANCE,
  selectRatio,
  selectTab,
  selectTextOnce,
  SLASH_MENU_CAP,
  SLASH_MENU_VIEWPORT_GUARD,
  SPAN_RESOLUTION,
  STICKY,
  typeLongDocument,
  waitForElement,
};
