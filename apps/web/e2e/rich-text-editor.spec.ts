import { readFile } from "node:fs/promises";

import { expect, test, type Download, type Page } from "@playwright/test";

import {
  BODY_PLACEHOLDER,
  TITLE_PLACEHOLDER,
  altField,
  answerImportDialog,
  applySlashCommand,
  beginBlockDrag,
  blockAlignItem,
  blockAlignMenu,
  blockBottomPoint,
  blockConvertItem,
  blockConvertMenu,
  blockDropLine,
  blockHandle,
  blockMenu,
  blockMenuItem,
  blockTexts,
  bodyParagraph,
  canvas,
  caretBlock,
  clearDocument,
  codeLanguageField,
  codeLanguageRow,
  deleteImage,
  dismissImagePicker,
  documentBlocks,
  downloadFromFileMenu,
  dragBlockHandle,
  dropImage,
  dropImages,
  editor,
  fileMenu,
  fileMenuItem,
  fileMenuItems,
  fileTrigger,
  hidePage,
  holdUpload,
  imagePanel,
  imagePanelControl,
  imagesInCanvas,
  importDialog,
  importFromFileMenu,
  insertAbove,
  insertAboveGroup,
  insertAboveItem,
  insertAboveMenu,
  insertImageFromToolbar,
  insertDefaultTable,
  linkField,
  notAnImage,
  open,
  openAltPopover,
  openBlockAlignMenu,
  openBlockConvertMenu,
  openCodeLanguageForm,
  openInsertAboveMenu,
  oversizedPng,
  paintedPlaceholder,
  pasteImage,
  pngFile,
  pointAt,
  pressAt,
  pressBlockAlignItem,
  pressBlockMenuItem,
  pressTableMenuItem,
  refusalNotice,
  replaceImage,
  replacementPng,
  requestImageFromInsertAbove,
  retrySave,
  saveStatus,
  selectBodyText,
  selectImage,
  selectUpIntoTitleBlock,
  selectionControl,
  selectionConvertMenu,
  selectionConvertTrigger,
  selectionToolbar,
  setAltText,
  slashItem,
  slashMenu,
  slashMenuGroup,
  slashMenuItems,
  slashMenuLabels,
  storedDraft,
  tableMenu,
  tableMenuItem,
  tableTrigger,
  textOf,
  titleBlock,
  toolbarControl,
  uploadBlocks,
  uploadStatus,
  waitForHandleToNameBlock,
  waitForHandleToNameCaret,
  widthPreset,
  writeInBody,
  writeInTitle,
} from "./rich-text-editor-page";
import { BLOB_HOST } from "./server-environment";

/**
 * The Rich Text Editor: the page and its placeholders (#206), the toolbar and the
 * command table (#207), the three ways to write without leaving the keyboard (#208),
 * the two exports (#210), the local draft with its save status (#209), the import
 * (#211), the images and tables that travel with the document (#216, #217), the
 * two formats that carry them (#219), the same two formats read back (#220), the
 * block handle and its menu (#229), the sixth mark with block alignment
 * (#230), the block's own actions with the rail's insert button (#236), a code
 * block's language (#237), what the handle names inside a table, a code block
 * and a nested list (#239), the body paragraph a press at its coordinates after
 * 清空 must leave the caret in (#241), and the pictures a draft saved before #270
 * migrates when it opens (#280).
 *
 * What this holds is the document's *external* behaviour: the two sentences an
 * empty document paints, the text a visitor typed read back out of the browser,
 * what each control does to the blocks and marks a screen reader can see, the
 * bytes of the files the file menu downloads, the record the browser keeps, and the
 * document an imported file produces. It does not read TipTap's state, React's
 * state or any serialiser: the exported file is judged by its own text, the
 * filename by the rule's arithmetic, the draft through the page's own IndexedDB,
 * and the imported document by the blocks the canvas renders.
 *
 * Every toolbar press goes through `pressAt`, which measures the control and
 * clicks its centre: a control that looks right and is dead to the mouse is the
 * failure this file exists to catch, and a keyboard path would never see it. The
 * slash menu is the exception that proves the rule — it is a keyboard surface, so it
 * is driven by keys and only its rows are pressed when a row has to be checked.
 */

/**
 * The five inline marks the #207 slice introduced, in the order the selection
 * toolbar offers them, with the element TipTap's mark renders as.
 *
 * Spelled out rather than read from the command table: the table is the other side
 * of this assertion, and an expectation derived from the code under test would
 * agree with it whether or not it is right. 高亮 is the sixth mark (#230) and has
 * its own case, because its claim includes the reload as well as the toggle.
 */
const MARKS = [
  { element: "strong", label: "加粗" },
  { element: "em", label: "斜体" },
  { element: "u", label: "下划线" },
  { element: "s", label: "删除线" },
  { element: "code", label: "行内代码" },
] as const;

/**
 * The twelve conversion rows, in the command table's order, as a screen reader
 * hears them: 正文, 标题 1–6, the three lists, 引用 and 代码块.
 *
 * Shared by the block menu's #235 case and the selection row's #286 one, because
 * both count the same list. Spelled out on purpose rather than read from the table:
 * an expectation derived from the module under test would agree with it either way.
 */
const CONVERSION_LABELS = [
  "正文",
  "标题 1",
  "标题 2",
  "标题 3",
  "标题 4",
  "标题 5",
  "标题 6",
  "项目符号列表",
  "编号列表",
  "任务列表",
  "引用",
  "代码块",
];

/** `YYYY-MM-DD` on this machine's own calendar day, the day the name carries. */
function todayStamp(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/** The downloaded file's bytes, as the text the page wrote. */
async function readDownload(download: Download): Promise<string> {
  const path = await download.path();
  if (path === null) throw new Error("the download produced no file to read");

  return readFile(path, "utf8");
}

/** A file for the import, in Playwright's in-memory form. */
function fileOf(name: string, mimeType: string, contents: string) {
  return { buffer: Buffer.from(contents, "utf8"), mimeType, name };
}

/**
 * The Markdown fixture: one of each construct the Tool exports.
 *
 * Written as lines rather than one template literal because the fixture contains
 * backticks and fences, and a fixture is easier to read as the lines a reader
 * sees than as an escape puzzle.
 */
const MARKDOWN_FIXTURE = [
  "# 导入测试",
  "",
  "一段**加粗**、*斜体*、~~删除线~~、`代码`与[链接](https://example.com/docs)的段落。",
  "",
  "- 第一项",
  "  - 嵌套项",
  "- 第二项",
  "",
  "1. 编号一",
  "2. 编号二",
  "",
  "- [x] 已完成",
  "- [ ] 未完成",
  "",
  "> 引用一句。",
  "",
  "```ts",
  "const answer = 42;",
  "```",
  "",
  "---",
  "",
].join("\n");

/**
 * The HTML fixture: a complete document with the material an import must drop.
 *
 * The `<head>` carries a title, a stylesheet and a script; the body repeats the
 * Markdown fixture's blocks in HTML, including the standalone export's task-list
 * shape, so the two imports are judged by the same blocks.
 */
const HTML_FIXTURE = [
  "<!doctype html>",
  '<html lang="zh-CN"><head>',
  "<title>忽略的标题</title>",
  "<style>p { color: red }</style>",
  "<script>window.__htmlImportPwned = true</script>",
  "</head><body><article>",
  "<h1>HTML 导入</h1>",
  '<p>一段<strong>加粗</strong>、<em>斜体</em>、<s>删除线</s>、<code>代码</code>与<a href="https://example.com/html">链接</a>的段落。</p>',
  "<ul><li>第一项<ul><li>嵌套项</li></ul></li><li>第二项</li></ul>",
  "<ol><li>编号一</li><li>编号二</li></ol>",
  '<ul class="task-list"><li class="task-list-item"><input type="checkbox" checked disabled>已完成</li>',
  '<li class="task-list-item"><input type="checkbox" disabled>未完成</li></ul>',
  "<blockquote>引用一句。</blockquote>",
  '<pre><code class="language-js">const answer = 42;</code></pre>',
  "<hr>",
  "</article></body></html>",
].join("");

/**
 * The image and the table as an imported file carries them (#220, #270).
 *
 * The PNG is the same file the insert tests hand the page, encoded the way a saved
 * document may carry a picture: a `data:` URL. Since #270 new pictures are stored
 * and the document holds their path, but a document written before that still has
 * its bytes inline, and the node keeps accepting them (#270's decision 15) — so
 * this fixture is the readable-past half of the change, not a path an insert
 * produces any more. The fixtures are a table and an image in each of the two
 * formats, which is also what makes "the imported document exports back" a claim
 * about both writers rather than about one.
 */
const PNG_DATA_URL = `data:image/png;base64,${pngFile().buffer.toString("base64")}`;

const MARKDOWN_BLOCKS_FIXTURE = [
  "# 图文导入",
  "",
  "| 项目 | 数量 |",
  "| --- | --- |",
  "| 甲 | 1 |",
  "| 乙 | 2 |",
  "",
  `![照片](${PNG_DATA_URL})`,
  "",
].join("\n");

const HTML_BLOCKS_FIXTURE = [
  "<!doctype html>",
  '<html lang="zh-CN"><head>',
  "<title>忽略的标题</title>",
  "<style>table { color: red }</style>",
  "<script>window.__htmlBlocksPwned = true</script>",
  "</head><body><article>",
  "<h1>图文导入</h1>",
  "<table><thead><tr><th>项目</th><th>数量</th></tr></thead>",
  "<tbody><tr><td>甲</td><td>1</td></tr><tr><td>乙</td><td>2</td></tr></tbody></table>",
  `<p><img src="${PNG_DATA_URL}" alt="照片" onerror="alert(1)" style="width: 50%"></p>`,
  "</article></body></html>",
].join("");

test("an empty document shows both placeholders, and the first keystroke replaces the body one", async ({
  page,
}) => {
  await open(page);

  // The document starts as a title block and one paragraph, both empty. The
  // placeholders are painted rather than typed, so they are read off `::before`:
  // they are not in the document, and nothing in it says 无标题 yet.
  await expect(titleBlock(page)).toHaveText("");
  await expect(bodyParagraph(page)).toHaveText("");
  expect(await paintedPlaceholder(titleBlock(page))).toBe(TITLE_PLACEHOLDER);
  expect(await paintedPlaceholder(bodyParagraph(page))).toBe(BODY_PLACEHOLDER);

  await writeInBody(page, "今天写一点东西。");

  expect(await textOf(bodyParagraph(page))).toBe("今天写一点东西。");
  expect(await paintedPlaceholder(bodyParagraph(page))).toBeNull();

  // The title is a block of its own and is still empty, so its placeholder stays:
  // the two sentences are not one empty-state message that the first keystroke hides.
  expect(await textOf(titleBlock(page))).toBe("");
  expect(await paintedPlaceholder(titleBlock(page))).toBe(TITLE_PLACEHOLDER);
});

test("a real keyboard writes into the document, and the text survives a re-render", async ({
  page,
}) => {
  await open(page);

  await writeInBody(page, "第一段。");
  expect(await textOf(bodyParagraph(page))).toBe("第一段。");

  /*
   * A page-wide change between the typing and the reading: the scheme switch moves
   * every colour on the page and re-renders the shell around the editor. The
   * document is not part of that render's state, so it has nothing to be reset from
   * — which is the property this step is about.
   */
  await page.getByRole("button", { name: /切换到/ }).click();

  /*
   * Then the document itself renders again, around a second block: the title is
   * typed into, the paragraph above is redrawn with it, and the paragraph is still
   * exactly what was typed before. A document held in props or re-seeded from the
   * initial content would come back empty here.
   */
  await writeInTitle(page, "第一篇");

  expect(await textOf(titleBlock(page))).toBe("第一篇");
  expect(await textOf(bodyParagraph(page))).toBe("第一段。");
  expect(await paintedPlaceholder(titleBlock(page))).toBeNull();
  expect(await paintedPlaceholder(bodyParagraph(page))).toBeNull();
});

test("the block menu names the block and turns a paragraph into headings 1-6 and back", async ({
  page,
}) => {
  await open(page);
  await writeInBody(page, "块测试。");

  /*
   * All six levels, 4–6 included (#234): the three new rows are the same gesture as
   * the first three, so a level that names its block but does not convert it — or
   * converts it and leaves 转换为's marker on the wrong row — has to be red here
   * rather than in the surface that draws it.
   *
   * Since #251 the state readout is 转换为's `aria-current`, not a 块类型 trigger's
   * name: the trigger left the row with the rest of its formatting commands, and the
   * row in force now marks the type of the block the handle names. `转换为` is opened
   * through the handle at its coordinates, and the row is converted at its own.
   */
  for (const level of [1, 2, 3, 4, 5, 6] as const) {
    await bodyParagraph(page).click();
    await openBlockConvertMenu(page);
    await pressAt(page, blockConvertItem(page, `标题 ${level}`));

    await expect(canvas(page).locator(`h${level}`).filter({ hasText: "块测试。" })).toBeVisible();

    // The row in force is the one the block says it is, and only that one.
    await openBlockConvertMenu(page);
    await expect(blockConvertItem(page, `标题 ${level}`)).toHaveAttribute("aria-current", "true");
    await pressAt(page, blockConvertItem(page, "正文"));

    await expect(canvas(page).locator("p").filter({ hasText: "块测试。" })).toBeVisible();
  }
});

/**
 * 对齐's submenu through the one component that draws it (#238, #249, #251).
 *
 * The "current value" menus used to close differently from 转换为, and that is the
 * behaviour this case moves rather than preserves: they were Radix popovers that
 * handed the focus back to their trigger on *every* close, so choosing a row pulled
 * the caret out of the document and into the toolbar, while 转换为 already followed
 * `rules.md`'s rule. Now the surfaces share it — **a commit leaves the focus where
 * the command put it, an outside press leaves it where the visitor put it, and
 * Escape returns it to the trigger** — and they share the keys and the marker that
 * came with being one surface: the first row takes the focus on open, the arrows
 * walk the rows, and `aria-current` marks the row in force and only that row.
 *
 * #249 moved 对齐 off the toolbar and into 块操作 as a second submenu; #251 removed
 * the 块类型 popover with the row's formatting commands, so 对齐 is the one value
 * menu left to walk. Its own extra key — ArrowLeft, the one way back into its
 * parent — is asserted here too, because the close rule is one rule for both
 * submenus.
 *
 * The rows are pressed at their coordinates like every other control in this file,
 * because a menu row that is right and dead to the pointer is the failure this idiom
 * exists to catch.
 */
test("the 对齐 submenu names its value, walks with the arrows and closes by one rule", async ({
  page,
}) => {
  await open(page);
  await writeInBody(page, "当前值菜单。");

  await openBlockAlignMenu(page);

  // The rows are the command table's `align` group: three, in its order, and the
  // value the named block carries is the one in force.
  await expect(blockAlignMenu(page).getByRole("menuitem")).toHaveCount(3);
  await expect(blockAlignItem(page, "左")).toBeFocused();
  await expect(blockAlignItem(page, "左")).toHaveAttribute("aria-current", "true");
  await expect(blockAlignItem(page, "居中")).not.toHaveAttribute("aria-current", "true");
  await expect(blockAlignItem(page, "右")).not.toHaveAttribute("aria-current", "true");

  // The arrows walk its rows, and Escape closes only the submenu: 块操作 stays open
  // and the focus goes back to the row that opened it — the same fourth path 转换为
  // has, applied to the second submenu.
  await page.keyboard.press("ArrowDown");
  await expect(blockAlignItem(page, "居中")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(blockAlignMenu(page)).toHaveCount(0);
  await expect(blockMenu(page)).toBeVisible();
  await expect(blockMenuItem(page, "对齐")).toBeFocused();

  // ArrowRight opens it again; ArrowLeft is the submenu's other way back into the
  // parent, and it is the row's `aria-expanded` that says which submenu is open.
  await page.keyboard.press("ArrowRight");
  await expect(blockAlignItem(page, "左")).toBeFocused();
  await expect(blockMenuItem(page, "对齐")).toHaveAttribute("aria-expanded", "true");
  await expect(blockMenuItem(page, "转换为")).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("ArrowLeft");
  await expect(blockAlignMenu(page)).toHaveCount(0);
  await expect(blockMenuItem(page, "对齐")).toBeFocused();

  // A second Escape is the root's own close, back to the handle.
  await page.keyboard.press("Escape");
  await expect(blockMenu(page)).toHaveCount(0);
  await expect(blockHandle(page)).toBeFocused();

  // A commit — a row pressed — is the command's: both menus close and the focus
  // stays in the canvas, where `runCommandOnBlock`'s chain put it.
  await pressAt(page, blockHandle(page));
  await pressAt(page, blockMenuItem(page, "对齐"));
  await pressAt(page, blockAlignItem(page, "居中"));
  await expect(blockMenu(page)).toHaveCount(0);
  await expect(blockAlignMenu(page)).toHaveCount(0);
  await expect(editor(page)).toBeFocused();
  await expect(bodyParagraph(page)).toHaveCSS("text-align", "center");
});

test("a bulleted list nests, and a task item can be checked", async ({ page }) => {
  await open(page);
  await bodyParagraph(page).click();
  // Since #251 the three lists have their resting entrance here, in the slash menu:
  // `/` at the start of the paragraph, the label as the filter, and the row pressed
  // at its coordinates. The old pinned-toolbar press is the same command through the
  // surface that now owns it.
  await applySlashCommand(page, "项目符号列表");
  await page.keyboard.type("第一项");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.type("嵌套项");

  const list = canvas(page).locator("ul").first();
  await expect(list.locator("li").first()).toContainText("第一项");
  await expect(list.locator("ul li")).toContainText("嵌套项");

  // The same document, emptied through the file menu and used again: 清空 is the
  // only way to get a clean document without a reload, so the task list is proved
  // on the state the menu produces.
  await pressAt(page, fileTrigger(page));
  await pressAt(page, fileMenuItem(page, "清空"));

  await bodyParagraph(page).click();
  await applySlashCommand(page, "任务列表");
  await page.keyboard.type("买菜");

  const item = canvas(page).locator('ul[data-type="taskList"] li').first();
  const checkbox = canvas(page).locator('input[type="checkbox"]');

  await expect(item).toHaveAttribute("data-checked", "false");
  await checkbox.check();
  await expect(checkbox).toBeChecked();
  await expect(item).toHaveAttribute("data-checked", "true");
});

test("quote, code block and rule insert their block, and the file menu clears the document", async ({
  page,
}) => {
  await open(page);

  await writeInBody(page, "引用一句。");
  // 引用, 代码块 and 分隔线 left the row in #251 and are slash commands now. The
  // trigger opens at a line start, so the caret goes there first; the label filters
  // the menu and the row is pressed at its coordinates.
  await page.keyboard.press("Home");
  await applySlashCommand(page, "引用");
  await expect(canvas(page).locator("blockquote")).toContainText("引用一句。");

  await pressAt(page, fileTrigger(page));
  await pressAt(page, fileMenuItem(page, "清空"));

  await expect(canvas(page).locator("blockquote")).toHaveCount(0);
  expect(await paintedPlaceholder(bodyParagraph(page))).toBe(BODY_PLACEHOLDER);

  await bodyParagraph(page).click();
  await applySlashCommand(page, "代码块");
  await page.keyboard.type("const answer = 42;");
  await expect(canvas(page).locator("pre")).toContainText("const answer = 42;");

  await pressAt(page, fileTrigger(page));
  await pressAt(page, fileMenuItem(page, "清空"));

  await bodyParagraph(page).click();
  await applySlashCommand(page, "分隔线");
  await expect(canvas(page).locator("hr")).toHaveCount(1);
});

/**
 * The press half of the clear path (#241).
 *
 * The case above proves a keystroke typed after 清空 reaches the body, and that is
 * the real proof: the character can only land where the press put the caret. What
 * the press itself has to show is that the editing surface took the focus, and that
 * is the assertion below — 清空 already leaves the document's selection in the body,
 * so `caretBlock` alone returns the body for a press that never reached the page. The
 * #241 probe records the same two states: after 清空 `document.activeElement` is the
 * 文件 button, and after a press at the paragraph's coordinates it is the editable.
 *
 * The press goes through the gate's own coordinate idiom — the point `boundingBox()`
 * gives, not `locator.click()` — because the reported defect was a mouse press that
 * left the caret in the title while the keyboard path worked.
 */
test("a press on the empty body paragraph after 清空 focuses the editor, and the character lands there", async ({
  page,
}) => {
  await open(page);
  await writeInTitle(page, "清空前的标题");
  await writeInBody(page, "清空前的正文。");

  await clearDocument(page);

  // 清空's own end state, waited for as a transition rather than as the menu's
  // absence: Radix returns the focus to the trigger after the popover unmounts, and
  // a press issued while that is still in flight can land on `<body>`.
  await expect(fileTrigger(page)).toBeFocused();

  await pressAt(page, bodyParagraph(page));

  // The press is what moves the focus into the editing surface; 清空 leaves it on the
  // 文件 button. Asserted before the key, so a failure names the press rather than
  // only the block the character happened to reach.
  await expect(editor(page)).toBeFocused();

  await page.keyboard.type("甲");

  expect(await blockTexts(page)).toEqual(["", "甲"]);
});

test("the link action sets, edits and removes a link on selected text", async ({ page }) => {
  await open(page);
  await writeInBody(page, "示例文字。");
  await selectBodyText(page);

  // The floating toolbar is the link action's one surface since #251: the pinned
  // row lost its formatting commands, and the link needs a selection to act on, so
  // the row that only exists beside one is where it lives now.
  await pressAt(page, selectionControl(page, "链接"));
  await expect(linkField(page)).toBeVisible();
  await linkField(page).fill("https://example.com");
  await pressAt(page, page.getByRole("button", { name: "应用", exact: true }));

  await expect(canvas(page).locator('a[href="https://example.com"]')).toHaveText("示例文字。");

  // Reopening on the link's own text prefills the field with the address that is
  // already there, which is what makes the second pass an edit rather than a set.
  await selectBodyText(page);
  await pressAt(page, selectionControl(page, "链接"));
  await expect(linkField(page)).toHaveValue("https://example.com");
  await linkField(page).fill("https://example.org/edited");
  await pressAt(page, page.getByRole("button", { name: "应用", exact: true }));

  await expect(canvas(page).locator('a[href="https://example.org/edited"]')).toHaveText(
    "示例文字。",
  );

  await selectBodyText(page);
  await pressAt(page, selectionControl(page, "链接"));
  await pressAt(page, page.getByRole("button", { name: "移除", exact: true }));

  await expect(canvas(page).locator("a")).toHaveCount(0);
});

/*
 * `Mod-K` with a caret (#253's review of #251).
 *
 * #251 moved the link action into the toolbar that follows a selection, and that row
 * is not in the document while the selection is empty — so the shortcut did nothing
 * at a caret, including a caret inside a link whose address the field would have
 * prefilled. The request now mounts the row in its link-only state, anchored at the
 * caret's own rectangle, and this case asserts both states a writer reaches: a bare
 * caret, and a caret inside an existing link.
 */
test("Mod-K opens the address field at a caret, and prefills it inside a link", async ({
  page,
}) => {
  await open(page);
  await writeInBody(page, "链接的字。");

  // A bare caret: the row that follows a selection is not on the page at all, so the
  // shortcut has to be the thing that brings the field up. End collapses the caret a
  // press on a block can leave as a one-character selection (measured: the click lands
  // on the paragraph's last character and selects it), so the state below is the
  // caret the review names rather than a selection that would pass for one.
  await bodyParagraph(page).click();
  await page.keyboard.press("End");
  await expect(selectionToolbar(page)).toHaveCount(0);
  await page.keyboard.press("Control+k");
  await expect(linkField(page)).toBeVisible();
  await expect(linkField(page)).toHaveValue("");

  // 应用 on a caret leaves the words alone and arms the mark for what is typed next,
  // which is the other half of "the field works at a caret" rather than only opening.
  // The row leaves with its field: it was mounted by one request, not kept as a
  // toolbar with no subject.
  await linkField(page).fill("https://example.com/caret");
  await pressAt(page, page.getByRole("button", { name: "应用", exact: true }));
  await expect(selectionToolbar(page)).toHaveCount(0);
  await page.keyboard.type("接着写");
  await expect(canvas(page).locator('a[href="https://example.com/caret"]')).toHaveText("接着写");

  // A caret inside the link: the field is the link's address, and it arrives
  // prefilled without the words being selected first — the case the review named.
  // End again collapses what the press on the link leaves behind.
  await canvas(page).locator("a").click();
  await page.keyboard.press("End");
  await page.keyboard.press("Control+k");
  await expect(linkField(page)).toHaveValue("https://example.com/caret");
});

test("undo and redo work from the keyboard and from the toolbar", async ({ page }) => {
  await open(page);
  await writeInBody(page, "撤销测试。");
  await expect(bodyParagraph(page)).toHaveText("撤销测试。");

  await page.keyboard.press("Control+z");
  await expect(bodyParagraph(page)).toHaveText("");

  await page.keyboard.press("Control+Shift+z");
  await expect(bodyParagraph(page)).toHaveText("撤销测试。");

  await pressAt(page, toolbarControl(page, "撤销"));
  await expect(bodyParagraph(page)).toHaveText("");

  await pressAt(page, toolbarControl(page, "重做"));
  await expect(bodyParagraph(page)).toHaveText("撤销测试。");
});

/**
 * Story 9's shortcuts, the ones the Tool did not get from TipTap for free.
 *
 * The marks, undo/redo, the headings (`Mod-Alt-1`–`3`) and the lists
 * (`Mod-Shift-7`/`8`/`9`) are StarterKit's own keyboard shortcuts, so the gate
 * presses one of each where the claim is that the editor wires them; the link action
 * is the one command with no chain, and `Mod-K` is the Tool's own key for it. Every
 * press here is a real key on the focused canvas: a shortcut that only worked from
 * a control would be the bug this test exists for.
 */
test("the keyboard shortcuts reach a mark, a heading, a list and the link action", async ({
  page,
}) => {
  await open(page);
  await writeInBody(page, "快捷测试。");
  await selectBodyText(page);

  await page.keyboard.press("Control+b");
  await expect(bodyParagraph(page).locator("strong")).toHaveText("快捷测试。");

  // The link is the command whose behaviour is a field, so its shortcut has to
  // open that field rather than run a chain. The address is then applied through
  // the page's own 应用 button, at its coordinates.
  await page.keyboard.press("Control+k");
  await expect(linkField(page)).toBeVisible();
  await linkField(page).fill("https://example.com/keyboard");
  await pressAt(page, page.getByRole("button", { name: "应用", exact: true }));
  await expect(canvas(page).locator('a[href="https://example.com/keyboard"]')).toHaveText(
    "快捷测试。",
  );

  await clearDocument(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("标题快捷键");
  await page.keyboard.press("Control+Alt+1");
  await expect(canvas(page).locator("h1").filter({ hasText: "标题快捷键" })).toBeVisible();

  await clearDocument(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("列表快捷键");
  await page.keyboard.press("Control+Shift+8");
  await expect(canvas(page).locator("ul li").first()).toHaveText("列表快捷键");
});

/**
 * The slash menu: `/` at a line start or immediately after whitespace, filtered by
 * typing, moved with the arrow keys, applied with Enter and closed with Escape.
 *
 * The rows are the command table's block commands, so the count and the first row
 * are asserted against what a visitor sees rather than against the table: a table
 * that grew an extra row without the menu drawing it would be invisible here, which
 * is why the count is spelled out (fifteen: 正文, 标题 1–6, three lists, 引用,
 * 代码块, 分隔线, 图片 and 表格).
 */
test("the slash menu filters by typing, moves with the arrow keys and applies with Enter", async ({
  page,
}) => {
  await open(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("/");

  await expect(slashMenu(page)).toBeVisible();
  await expect(slashMenuItems(page)).toHaveCount(15);
  await expect(slashMenuItems(page).first()).toHaveText("正文");

  // The fifteen rows are two labelled groups (#248): the twelve conversions
  // first, the three inserts after, each announced as a group.
  await expect(slashMenuGroup(page, "转换为").getByRole("menuitem")).toHaveCount(12);
  await expect(slashMenuGroup(page, "插入").getByRole("menuitem")).toHaveCount(3);

  await page.keyboard.type("标题");
  await expect(slashMenuItems(page)).toHaveCount(6);
  // 标题 matches only conversions, so the 插入 heading is not drawn.
  await expect(slashMenuGroup(page, "转换为").getByRole("menuitem")).toHaveCount(6);
  await expect(slashMenuGroup(page, "插入")).toHaveCount(0);
  await expect(slashItem(page, "标题 1")).toHaveAttribute("aria-current", "true");

  await page.keyboard.press("ArrowDown");
  await expect(slashItem(page, "标题 2")).toHaveAttribute("aria-current", "true");
  await expect(slashItem(page, "标题 1")).not.toHaveAttribute("aria-current", "true");

  await page.keyboard.press("Enter");

  await expect(slashMenu(page)).toBeHidden();
  await expect(canvas(page).locator("h2")).toHaveCount(1);
  // The typed `/标题` was the filter and not content: it is not in the document.
  await expect(canvas(page)).not.toContainText("/");
});

/**
 * Tab is the menu's second apply key (#300).
 *
 * The reference applies the highlighted row with Tab as well as with Enter; this
 * Tool only answered Enter, so Tab moved the focus out of the editing surface
 * while the menu stayed open. The claim is the whole of what Enter does — the
 * typed `/query` is removed, the command acts and the menu closes — plus the two
 * things Tab could do instead: move the focus out of the editor and insert a tab
 * character. The keystroke after the focus reading is the proof that the focus is
 * the editor's: it can only land in the converted block from a caret the editing
 * surface still holds.
 */
test("Tab applies the highlighted slash command and leaves the focus in the editor", async ({
  page,
}) => {
  await open(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("/");

  await expect(slashMenu(page)).toBeVisible();

  // The second heading row, reached the way the arrow keys reach it.
  await page.keyboard.type("标题");
  await expect(slashMenuItems(page)).toHaveCount(6);
  await page.keyboard.press("ArrowDown");
  await expect(slashItem(page, "标题 2")).toHaveAttribute("aria-current", "true");

  await page.keyboard.press("Tab");

  await expect(slashMenu(page)).toBeHidden();
  const heading = canvas(page).locator("h2");
  await expect(heading).toHaveCount(1);
  // The query was the filter and not content, and Tab inserted no tab character:
  // the heading is the empty block the conversion produced.
  expect(await heading.textContent()).toBe("");
  await expect(canvas(page)).not.toContainText("/");

  // The focus never left the editing surface, and it is in the converted block
  // rather than merely on the canvas.
  await expect(editor(page)).toBeFocused();
  expect((await caretBlock(page))?.tag).toBe("H2");

  // The receiver the next keystroke needs is a caret the editor holds, so this
  // character is the focus claim's proof rather than a second assertion of it.
  await page.keyboard.type("接着写");
  await expect(heading).toHaveText("接着写");
});

test("a query that matches only an insert leaves 插入 alone, with no empty 转换为 heading", async ({
  page,
}) => {
  await open(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("/");

  await expect(slashMenu(page)).toBeVisible();

  // 分隔线 is one of the three insert rows: the conversion group survives no row,
  // so its heading is gone rather than drawn empty.
  await page.keyboard.type("分隔线");
  await expect(slashMenuItems(page)).toHaveCount(1);
  await expect(slashMenuGroup(page, "转换为")).toHaveCount(0);
  await expect(slashMenuGroup(page, "插入").getByRole("menuitem")).toHaveText("分隔线");
});

test("Escape closes the slash menu, and the slash it opened on stays text", async ({ page }) => {
  await open(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("/");

  await expect(slashMenu(page)).toBeVisible();

  await page.keyboard.press("Escape");

  await expect(slashMenu(page)).toBeHidden();
  await expect(bodyParagraph(page)).toHaveText("/");
  await expect(canvas(page).locator("h1")).toHaveCount(1);
});

/**
 * A query that matches nothing closes the menu instead of drawing an empty box (#296).
 *
 * The reference closes at once, and the suggestion session stays open, so the typo
 * is recoverable: one backspace back to a query that matches brings the session's
 * menu back without retyping the slash. `标题a` matches no row because the six
 * headings are called 标题 1–6 and none of their keywords holds the latin letter;
 * `标题` matches all six.
 */
test("a query that matches no row closes the menu, and a backspace into a match brings it back", async ({
  page,
}) => {
  await open(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("/");

  await expect(slashMenu(page)).toBeVisible();
  await expect(slashMenuItems(page)).toHaveCount(15);

  await page.keyboard.type("标题a");
  await expect(slashMenu(page)).toBeHidden();
  // No empty-state sentence stands in for the rows that matched nothing.
  await expect(page.getByText("没有匹配的命令")).toHaveCount(0);

  // One backspace leaves `标题`, which matches six headings: the session was
  // still open, so the menu comes back without the slash being retyped.
  await page.keyboard.press("Backspace");
  await expect(slashMenu(page)).toBeVisible();
  await expect(slashMenuItems(page)).toHaveCount(6);

  // Escape is still the session's own exit: it drops the menu and leaves the
  // typed `/query` as text.
  await page.keyboard.press("Escape");
  await expect(slashMenu(page)).toBeHidden();
  await expect(bodyParagraph(page)).toHaveText("/标题");
});

/**
 * Put the caret immediately after the space in "前面 后面", with the keyboard.
 *
 * End then two ArrowLefts crosses the paragraph's last two characters (后面), so the
 * caret sits between the space and 后: the slash typed next is mid-line and after
 * whitespace, which is the position the new trigger is about. The words on both
 * sides then stay observable through whatever the chosen row does.
 */
async function caretAfterMidLineSpace(page: Page): Promise<void> {
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
}

/**
 * The state every mid-line case starts from: a paragraph reading "前面 后面", the
 * caret between its space and 后, and the trigger typed with `query` as the filter.
 *
 * The words on both sides stay observable through whatever the chosen row does, and
 * typing the query in the same breath as the trigger is what a writer does.
 */
async function openMidLineSlash(page: Page, query = ""): Promise<void> {
  await writeInBody(page, "前面 后面");
  await caretAfterMidLineSpace(page);
  await page.keyboard.type(`/${query}`);
  await expect(slashMenu(page)).toBeVisible();
}

/**
 * The trigger's new position (#295): a slash after whitespace mid-line opens the
 * menu, filters, moves and applies as it does at a line start.
 *
 * The conversion is the case that says what "转换为" means: choosing 标题 2 acts on
 * the caret's block, not on the typed range, so the words before the slash and the
 * words after the caret stay in the converted line. The words after the caret were
 * typed before the trigger, which is why the caret is placed in the middle instead
 * of ending the line with text.
 */
test("a slash after a space mid-line opens the menu, and 转换为 converts the whole line", async ({
  page,
}) => {
  await open(page);
  await openMidLineSlash(page);

  await expect(slashMenuItems(page)).toHaveCount(15);

  await page.keyboard.type("标题");
  await expect(slashMenuItems(page)).toHaveCount(6);
  await page.keyboard.press("ArrowDown");
  await expect(slashItem(page, "标题 2")).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("Enter");

  await expect(slashMenu(page)).toBeHidden();
  await expect(canvas(page).locator("h2")).toHaveText("前面 后面");
  await expect(canvas(page)).not.toContainText("/");
});

/**
 * Escape and a space remain the session's own exits at the new position.
 *
 * Escape leaves `/标题` in the document and a space after the query ends the match,
 * so ordinary typing is never eaten — the two behaviours the trigger change must
 * not cost, asserted where the trigger now opens rather than only at a line start.
 */
test("Escape and a space leave the slash as text when the trigger is mid-line", async ({
  page,
}) => {
  await open(page);
  await openMidLineSlash(page, "标题");

  await page.keyboard.press("Escape");
  await expect(slashMenu(page)).toBeHidden();
  await expect(bodyParagraph(page)).toHaveText("前面 /标题后面");

  await clearDocument(page);
  await openMidLineSlash(page, "标题");

  await page.keyboard.type(" ");
  await expect(slashMenu(page)).toBeHidden();
  await expect(bodyParagraph(page)).toHaveText("前面 /标题 后面");
});

/**
 * A hard break starts a line too (#295's fourth user story).
 *
 * The paragraph's second line has no character before it: the leaf node that ends
 * the previous line contributes no text, so the predicate reads `""` and the rule
 * needs no second branch. The slash is left as text afterwards so the case ends in
 * the document the trigger found.
 */
test("a slash after a hard break inside a paragraph opens the menu", async ({ page }) => {
  await open(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("第一行");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("/");

  await expect(slashMenu(page)).toBeVisible();
  await expect(slashMenuItems(page)).toHaveCount(15);

  await page.keyboard.press("Escape");
  await expect(slashMenu(page)).toBeHidden();
  expect(await textOf(bodyParagraph(page))).toBe("第一行/");
});

/**
 * The insert rows insert at the caret rather than replacing the line.
 *
 * 分隔线, 表格 and 图片 are the three rows whose command produces a new node; applied
 * mid-line they split the paragraph around it, so the words before the slash and
 * the words after the caret both survive. The assertion is the finished document's
 * blocks, not the command that made them, and the 图片 row carries the real picker
 * because it is the row whose construct arrives in two steps.
 */
test("a mid-line insert row puts its node at the caret and keeps the words on both sides", async ({
  page,
}) => {
  await open(page);

  const inserts = [
    { query: "分隔线", node: canvas(page).locator("hr") },
    { query: "表格", node: canvas(page).locator("table") },
  ] as const;

  // The two rows whose construct is one step: the trigger and its filter, Enter,
  // then the sentence the insert splits around the caret.
  for (const insert of inserts) {
    await openMidLineSlash(page, insert.query);
    await expect(slashMenuItems(page)).toHaveCount(1);
    await page.keyboard.press("Enter");

    await expect(slashMenu(page)).toBeHidden();
    await expect(insert.node).toHaveCount(1);
    expect(await blockTexts(page)).toEqual(["", "前面", "", "后面"]);

    await clearDocument(page);
  }

  await openMidLineSlash(page, "图片");
  await expect(slashMenuItems(page)).toHaveCount(1);

  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  await (await chooser).setFiles(pngFile("中线.png"));

  await expect(imagesInCanvas(page)).toHaveCount(1);
  expect(await blockTexts(page)).toEqual(["", "前面", "", "后面"]);
});

/**
 * The rows the menu offers in each block (#299), spelled out rather than derived.
 *
 * The table's order is the list's order in every context, because the filter runs
 * after the table's own predicates; a context's set is the rows whose command can
 * act at that caret. The fifteen-row list is the whole table — a top-level
 * paragraph, a quote's paragraph and a cell's paragraph keep all of it — while a
 * heading loses the three list rows by decision (#298: a dispatched list command
 * would clear the heading to a paragraph first, which is not the conversion the row
 * names) and a list item's first paragraph loses the six headings, 引用 and 代码块
 * (a list item's first child must be a paragraph).
 */
const ALL_SLASH_ROWS = [
  "正文",
  "标题 1",
  "标题 2",
  "标题 3",
  "标题 4",
  "标题 5",
  "标题 6",
  "项目符号列表",
  "编号列表",
  "任务列表",
  "引用",
  "代码块",
  "分隔线",
  "图片",
  "表格",
];

const HEADING_SLASH_ROWS = [
  "正文",
  "标题 1",
  "标题 2",
  "标题 3",
  "标题 4",
  "标题 5",
  "标题 6",
  "引用",
  "代码块",
  "分隔线",
  "图片",
  "表格",
];

const LIST_ITEM_SLASH_ROWS = [
  "正文",
  "项目符号列表",
  "编号列表",
  "任务列表",
  "分隔线",
  "图片",
  "表格",
];

/**
 * The document title is the first vertical exclusion (#299): the first top-level
 * heading, the same rule `documentTitle` reads — not "the first top-level node if
 * it is a heading".
 *
 * The rows that would turn it into a list or a quote are withheld, and the title is
 * the page's own `<title>`/filename source: converting it would remove the
 * document's name and the export would fall back to 文档/无标题. The case types its
 * own space first, so the prefix rule would allow the slash and only the block's
 * type can refuse it — a line-start test would pass even if the block filter had
 * been removed.
 */
test("the document title keeps the slash as text", async ({ page }) => {
  await open(page);

  await titleBlock(page).click();
  await page.keyboard.type("标题 /");
  await expect(slashMenu(page)).toBeHidden();
  expect(await textOf(titleBlock(page))).toBe("标题 /");
});

/**
 * The title is the first top-level heading, not the first top-level block (#298).
 *
 * A document whose first block is a paragraph still has a title: the heading that
 * follows it. Converting that heading is the harm the exclusion exists to prevent —
 * the document would lose the name its export and the page's `<title>` come from —
 * so the slash there stays text. The state is reached through the page's own
 * gestures: the title block becomes 正文 through the block handle's 转换为, and the
 * next block becomes the document's first heading with the `##` input rule. The scan
 * is what this case proves: the old `$from.index(0) === 0` fact would open the menu
 * at index 1.
 */
test("a heading after a leading paragraph is the title and keeps the slash as text", async ({
  page,
}) => {
  await open(page);

  // The title block stops being a heading through the page's own 转换为 menu.
  await titleBlock(page).hover();
  await openBlockConvertMenu(page);
  await pressAt(page, blockConvertItem(page, "正文"));
  await expect(documentBlocks(page).nth(0)).toHaveJSProperty("tagName", "P");

  // The next block becomes the document's first heading. `documentTitle` reads the
  // first top-level heading anywhere, so this is now the document's title.
  await documentBlocks(page).nth(1).click();
  await page.keyboard.type("## 新标题");
  await expect(documentBlocks(page).nth(1)).toHaveJSProperty("tagName", "H2");

  // A space first, so the prefix rule would allow the slash; only the title rule
  // can keep it text at index 1.
  await page.keyboard.type(" /");
  await expect(slashMenu(page)).toBeHidden();
  expect(await textOf(documentBlocks(page).nth(1))).toBe("新标题 /");
});

/**
 * The code block is the second vertical exclusion (#299): a slash inside code is
 * code, not a command gesture.
 *
 * The caret reaches the code block through the page's own `/代码块` row, and the
 * slash is typed after a space so the prefix rule would allow it.
 */
test("a code block keeps the slash as text", async ({ page }) => {
  await open(page);
  await bodyParagraph(page).click();
  await applySlashCommand(page, "代码块");
  await page.keyboard.type("const ");
  await page.keyboard.type("/");
  await expect(canvas(page).locator("pre")).toHaveText("const /");
  await expect(slashMenu(page)).toBeHidden();
});

/**
 * A body heading opens the menu, with the rows a heading can take (#299).
 *
 * The three list rows are absent by decision rather than because the command cannot
 * act (#298): a dispatched list command would clear the heading to a paragraph
 * first, which is not the conversion the row names. 正文, the six heading rows, 引用,
 * 代码块 and the three inserts stay. 正文 is applied: the heading becomes a paragraph
 * and the slash is gone.
 */
test("a body heading opens the menu without the list rows, and 正文 turns the heading into a paragraph", async ({
  page,
}) => {
  await open(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("## 正文标题");
  await page.keyboard.type(" /");

  await expect(slashMenu(page)).toBeVisible();
  expect(await slashMenuLabels(page)).toEqual(HEADING_SLASH_ROWS);
  await expect(slashMenuGroup(page, "转换为").getByRole("menuitem")).toHaveCount(9);
  await expect(slashMenuGroup(page, "插入").getByRole("menuitem")).toHaveCount(3);
  // Absent, not disabled: the rows a heading cannot take are not drawn at all.
  await expect(slashItem(page, "项目符号列表")).toHaveCount(0);
  await expect(slashItem(page, "编号列表")).toHaveCount(0);
  await expect(slashItem(page, "任务列表")).toHaveCount(0);

  await page.keyboard.type("正文");
  await expect(slashMenuItems(page)).toHaveCount(1);
  await page.keyboard.press("Enter");

  await expect(slashMenu(page)).toBeHidden();
  await expect(canvas(page).locator("h2")).toHaveCount(0);
  expect(await textOf(bodyParagraph(page))).toBe("正文标题");
});

/**
 * A list item's first paragraph opens the menu with its own subset (#299).
 *
 * The six heading rows, 引用 and 代码块 cannot replace a list item's first child
 * (the schema requires a paragraph there), so they are absent rather than deleting
 * the query and writing nothing; 正文, the three list rows and the three inserts
 * stay. 编号列表 is applied and converts the enclosing bullet list, which is the
 * change that row names.
 */
test("a list item's first paragraph opens the menu without the heading, quote or code-block rows", async ({
  page,
}) => {
  await open(page);
  await bodyParagraph(page).click();
  await applySlashCommand(page, "项目符号列表");
  await page.keyboard.type("列表字");
  await page.keyboard.type(" /");

  await expect(slashMenu(page)).toBeVisible();
  expect(await slashMenuLabels(page)).toEqual(LIST_ITEM_SLASH_ROWS);
  await expect(slashMenuGroup(page, "转换为").getByRole("menuitem")).toHaveCount(4);
  await expect(slashMenuGroup(page, "插入").getByRole("menuitem")).toHaveCount(3);
  await expect(slashItem(page, "标题 1")).toHaveCount(0);
  await expect(slashItem(page, "引用")).toHaveCount(0);
  await expect(slashItem(page, "代码块")).toHaveCount(0);

  await page.keyboard.type("编号列表");
  await expect(slashMenuItems(page)).toHaveCount(1);
  await page.keyboard.press("Enter");

  await expect(slashMenu(page)).toBeHidden();
  await expect(canvas(page).locator("ol li")).toHaveText("列表字");
  await expect(canvas(page).locator("ul")).toHaveCount(0);
});

/**
 * A quote's paragraph opens the whole menu, and a conversion acts inside the quote
 * (#299). 引用 itself is offered as a toggle: pressing it would lift the paragraph
 * out of the quote, so the row does act here.
 */
test("a quote's paragraph opens the whole menu, and 标题 2 converts the quoted line", async ({
  page,
}) => {
  await open(page);
  await bodyParagraph(page).click();
  await applySlashCommand(page, "引用");
  await page.keyboard.type("引用字");
  await page.keyboard.type(" /");

  await expect(slashMenu(page)).toBeVisible();
  expect(await slashMenuLabels(page)).toEqual(ALL_SLASH_ROWS);
  await expect(slashMenuGroup(page, "转换为").getByRole("menuitem")).toHaveCount(12);
  await expect(slashMenuGroup(page, "插入").getByRole("menuitem")).toHaveCount(3);

  await page.keyboard.type("标题");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");

  await expect(slashMenu(page)).toBeHidden();
  await expect(canvas(page).locator("blockquote h2")).toHaveText("引用字");
});

/**
 * A table cell's paragraph opens the whole menu, and a conversion acts inside the
 * cell (#299). The Markdown export flattens a cell's blocks to words by the Tool's
 * existing cell rule; the HTML export keeps them, which is why the conversion is
 * offered rather than special-cased.
 */
test("a table cell's paragraph opens the whole menu, and 标题 2 converts the cell's line", async ({
  page,
}) => {
  await open(page);
  await insertDefaultTable(page);
  await page.keyboard.type("格");
  await page.keyboard.type(" /");

  await expect(slashMenu(page)).toBeVisible();
  expect(await slashMenuLabels(page)).toEqual(ALL_SLASH_ROWS);
  await expect(slashMenuGroup(page, "转换为").getByRole("menuitem")).toHaveCount(12);
  await expect(slashMenuGroup(page, "插入").getByRole("menuitem")).toHaveCount(3);

  await page.keyboard.type("标题");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");

  await expect(slashMenu(page)).toBeHidden();
  await expect(canvas(page).locator("table h2")).toHaveText("格");
});

/**
 * The empty match also covers rows the caret's block cannot take (#299).
 *
 * `l` matches 引用, 代码块, 分隔线 and 表格 at a heading's caret; `li` matches only
 * 项目符号列表, which a heading does not offer, so the resolved filter is empty and
 * the menu goes at once. Backspace returns to `l`, whose four rows are offered
 * again — the session never ended, so the slash is not retyped.
 */
test("a query that matches no applicable row closes the menu in a nested context", async ({
  page,
}) => {
  await open(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("## 正文标题");
  await page.keyboard.type(" /l");

  await expect(slashMenu(page)).toBeVisible();
  expect(await slashMenuLabels(page)).toEqual(["引用", "代码块", "分隔线", "表格"]);

  await page.keyboard.type("i");
  await expect(slashMenu(page)).toBeHidden();
  await expect(page.getByText("没有匹配的命令")).toHaveCount(0);

  await page.keyboard.press("Backspace");
  await expect(slashMenu(page)).toBeVisible();
  expect(await slashMenuLabels(page)).toEqual(["引用", "代码块", "分隔线", "表格"]);
});

/**
 * Tables (#217, #250), driven the way a visitor drives them.
 *
 * Since #250 insertion has one entrance — the slash menu's 表格 row, which applies
 * the documented 3 × 3 (`TABLE_DEFAULT_SIZE`) — and the toolbar's 表格 control
 * exists only while the caret is inside a table. The control is absent rather than
 * disabled outside a table, because a disabled control with no reason is the dead
 * end this Tool has a rule against (重试 is the precedent for a control that exists
 * in one state). What is asserted is the table the canvas then holds — rows, header
 * cells, cells and their text — not TipTap's state, so a row that opened a different
 * size would fail here.
 */
test("the 表格 control is absent outside a table, and the slash menu inserts the documented 3 × 3", async ({
  page,
}) => {
  await open(page);

  // Outside a table there is no control at all: not a second surface, not a
  // disabled one — absent.
  await expect(tableTrigger(page)).toHaveCount(0);

  await insertDefaultTable(page);

  const table = canvas(page).locator("table");
  await expect(table).toHaveCount(1);
  await expect(table.locator("tr")).toHaveCount(3);
  await expect(table.locator("tr").first().locator("th")).toHaveCount(3);
  await expect(table.locator("td")).toHaveCount(6);

  // Inside the table the control appears under the same name, with one state: it is
  // a menu trigger now and unconditionally.
  const trigger = tableTrigger(page);
  await expect(trigger).toHaveCount(1);
  await expect(trigger).toHaveAttribute("aria-haspopup", "menu");
  await expect(trigger).toHaveAttribute("aria-label", "表格");
});

test("typing in a cell edits that cell", async ({ page }) => {
  await open(page);
  await insertDefaultTable(page);

  const cell = canvas(page).locator("table th").nth(1);
  await cell.click();
  await page.keyboard.type("单元格内容");

  await expect(cell).toHaveText("单元格内容");
});

test("inside a table 表格 opens the seven-row menu and each row and column action does what it says", async ({
  page,
}) => {
  await open(page);
  await insertDefaultTable(page);

  const table = canvas(page).locator("table");
  const rows = table.locator("tr");
  const firstRowCells = table.locator("tr").first().locator("th, td");

  await pressAt(page, tableTrigger(page));
  await expect(tableMenu(page)).toBeVisible();
  await expect(tableMenu(page).getByRole("menuitem")).toHaveCount(7);

  // The menu is already open, so its first row is pressed where it stands; every
  // later action reopens it, because choosing a row closes it.
  await pressAt(page, tableMenuItem(page, "上方插入行"));
  await expect(rows).toHaveCount(4);

  await pressTableMenuItem(page, "下方插入行");
  await expect(rows).toHaveCount(5);

  await pressTableMenuItem(page, "左侧插入列");
  await expect(firstRowCells).toHaveCount(4);

  await pressTableMenuItem(page, "右侧插入列");
  await expect(firstRowCells).toHaveCount(5);

  await pressTableMenuItem(page, "删除行");
  await expect(rows).toHaveCount(4);

  await pressTableMenuItem(page, "删除列");
  await expect(firstRowCells).toHaveCount(4);

  /*
   * 删除表格 is the one action that ends the table's existence, and the paragraph
   * is part of it: a document that was the title and one table must not end with no
   * block to type into. The keystroke after the deletion is what proves the caret
   * is in that paragraph rather than in the title block, and the control's absence
   * is what proves it exists only in one state.
   */
  await pressTableMenuItem(page, "删除表格");
  await expect(table).toHaveCount(0);
  await expect(tableTrigger(page)).toHaveCount(0);

  await expect(bodyParagraph(page)).toHaveText("");
  await page.keyboard.type("删除表格后继续写。");
  await expect(bodyParagraph(page)).toHaveText("删除表格后继续写。");
});

/**
 * The 表格 menu is a menu to assistive technology (#262).
 *
 * It already announced itself and already listed seven rows; what it could not do was
 * be walked without a pointer. This case is the behaviour the primitive owns: a
 * keyboard opens it, focus lands on the first row, the arrows walk, and Escape closes
 * back to the trigger. The pointer path through the same rows is the case above.
 */
test("the 表格 menu takes focus on its first row, walks with the arrows and closes back to its trigger", async ({
  page,
}) => {
  await open(page);
  await insertDefaultTable(page);

  const trigger = tableTrigger(page);
  await trigger.focus();
  await page.keyboard.press("Enter");

  const menu = tableMenu(page);
  await expect(menu).toBeVisible();

  const rows = menu.getByRole("menuitem");
  await expect(rows).toHaveCount(7);
  await expect(rows.nth(0)).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await expect(rows.nth(1)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(rows.nth(0)).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

/**
 * The slash menu's half of the table insert: it has no second step, so 表格 applies
 * the documented 3 × 3 (`TABLE_DEFAULT_SIZE`) rather than opening a picker. Since
 * #250 this row is the only entrance that inserts a table, and the control outside
 * a table does not exist.
 *
 * It also deletes the table it just made, so the contract is read after the action
 * rather than only as an insert assertion: after 删除表格 exactly one empty paragraph
 * is left and the caret types into it. The table lands beside the empty body paragraph
 * rather than over it, so this is not `deleteTableLeavingParagraph`'s no-paragraph
 * branch (the note below says why that shape cannot rest in this editor); it is the
 * outcome the ticket promises, asserted on the document the insert produced.
 */
test("the slash menu lists 表格, inserts a 3 × 3 table, and 删除表格 leaves one paragraph", async ({
  page,
}) => {
  await open(page);
  await expect(tableTrigger(page)).toHaveCount(0);
  await bodyParagraph(page).click();
  await page.keyboard.type("/");

  await expect(slashItem(page, "表格")).toHaveCount(1);

  await page.keyboard.type("表格");
  await expect(slashMenuItems(page)).toHaveCount(1);
  await expect(slashItem(page, "表格")).toHaveAttribute("aria-current", "true");

  await page.keyboard.press("Enter");

  await expect(slashMenu(page)).toBeHidden();
  const table = canvas(page).locator("table");
  await expect(table).toHaveCount(1);
  await expect(table.locator("tr")).toHaveCount(3);
  await expect(table.locator("tr").first().locator("th")).toHaveCount(3);
  await expect(table.locator("td")).toHaveCount(6);

  /*
   * The caret is put into the table before the menu opens, the way the case above
   * does it: 表格 exists only while the selection is inside a table
   * (`useEditorCommandState`'s `inTable`), so its appearance here is the state
   * change and not a second flag.
   *
   * What is asserted after 删除表格 is the outcome, not which code produced it. The
   * empty body paragraph the slash menu typed into is still in the document — the
   * table goes in beside it, not over it — so this case does not reach
   * `deleteTableLeavingParagraph`'s "no paragraph at all" branch either. A document
   * cannot rest in that shape: StarterKit's trailing-node plugin keeps an empty
   * paragraph at the end, and ProseMirror puts the block beside an empty text block
   * rather than replacing it. The outcome is what the ticket promises, though: exactly
   * one empty paragraph, and the caret types into it. A repair that mistook this for a
   * document without a paragraph would leave a second one behind, and a caret left in
   * the title would lose the first keystroke.
   */
  const paragraphs = editor(page).locator(":scope > p");

  await table.locator("th").first().click();
  await expect(tableTrigger(page)).toHaveCount(1);
  await pressTableMenuItem(page, "删除表格");

  await expect(table).toHaveCount(0);
  await expect(tableTrigger(page)).toHaveCount(0);
  await expect(paragraphs).toHaveCount(1);
  await expect(bodyParagraph(page)).toHaveText("");
  await page.keyboard.type("删除表格后继续写。");
  await expect(bodyParagraph(page)).toHaveText("删除表格后继续写。");
});

test("each Markdown block rule makes its block", async ({ page }) => {
  await open(page);

  const headings = [
    { typed: "# 一级标题", level: 1 },
    { typed: "## 二级标题", level: 2 },
    { typed: "### 三级标题", level: 3 },
    // Levels 4–6 (#234) are the blocks a visitor could type before any row named
    // them: the input rule has always made them, so it is the same rule under test
    // and the level is the one thing that used to be unnameable.
    { typed: "#### 四级标题", level: 4 },
    { typed: "##### 五级标题", level: 5 },
    { typed: "###### 六级标题", level: 6 },
  ] as const;

  for (const heading of headings) {
    await clearDocument(page);
    await bodyParagraph(page).click();
    await page.keyboard.type(heading.typed);

    await expect(
      canvas(page).locator(`h${heading.level}`).filter({ hasText: "级标题" }),
    ).toHaveCount(1);
  }

  await clearDocument(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("- 第一项");
  await expect(canvas(page).locator("ul li").first()).toHaveText("第一项");

  await clearDocument(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("1. 第一条");
  await expect(canvas(page).locator("ol li").first()).toHaveText("第一条");

  await clearDocument(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("> 引用一句");
  await expect(canvas(page).locator("blockquote")).toContainText("引用一句");

  await clearDocument(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("```");
  await page.keyboard.type(" ");
  await page.keyboard.type("const answer = 42;");
  await expect(canvas(page).locator("pre")).toContainText("const answer = 42;");

  await clearDocument(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("---");
  await expect(canvas(page).locator("hr")).toHaveCount(1);
});

test("each Markdown mark rule marks its words", async ({ page }) => {
  await open(page);

  const marks = [
    { typed: "**加粗**", element: "strong", text: "加粗" },
    { typed: "*斜体*", element: "em", text: "斜体" },
    { typed: "~~删除~~", element: "s", text: "删除" },
    { typed: "`代码`", element: "code", text: "代码" },
  ] as const;

  for (const mark of marks) {
    await clearDocument(page);
    await bodyParagraph(page).click();
    await page.keyboard.type(mark.typed);

    await expect(canvas(page).locator(`p ${mark.element}`)).toHaveText(mark.text);
    // The delimiters were the rule rather than the content.
    await expect(bodyParagraph(page)).toHaveText(mark.text);
  }
});

/**
 * The other half of an input rule: the characters that *begin* one but make no rule
 * are ordinary text.
 *
 * A rule that ate a paragraph beginning with `-` or `#` would be a bug a person
 * would find with their first sentence, and the regular expressions only fire on a
 * complete construct (a space after `#`, a closing delimiter). This holds the whole
 * list of near-misses, because "it did not eat mine" is not a check.
 */
test("a paragraph that begins with the same characters but makes no rule stays text", async ({
  page,
}) => {
  await open(page);

  const nearMisses = [
    "#没有空格",
    ">没有空格",
    "-没有空格",
    "1.没有空格",
    "`未闭合",
    "**未闭合",
  ] as const;

  for (const typed of nearMisses) {
    await clearDocument(page);
    await bodyParagraph(page).click();
    await page.keyboard.type(typed);

    await expect(bodyParagraph(page)).toHaveText(typed);
    await expect(slashMenu(page)).toBeHidden();
  }
});

/**
 * A slash glued to a character is a slash: the trigger opens at a line start or
 * after whitespace, never by guessing about the script on either side (#295).
 *
 * A letter, a scheme's colon and slashes, a digit pair and a Chinese character each
 * keep it as text, and a match that did open would fail the absence assertion. `//`
 * is the one transient case: a paragraph's first `/` opens the menu and the second
 * closes it, so its assertion is the end state — the text `//` and no menu — rather
 * than an absence observed straight after the trigger.
 */
test("a slash glued to a character stays text", async ({ page }) => {
  await open(page);

  for (const typed of ["and/or", "https://", "12/06", "一段话/后面"]) {
    await clearDocument(page);
    await bodyParagraph(page).click();
    await page.keyboard.type(typed);

    await expect(bodyParagraph(page)).toHaveText(typed);
    await expect(slashMenu(page)).toBeHidden();
  }

  // Both slashes of `//`, typed where a writer starts a paragraph: the first opens
  // the menu, the second is the glued character that closes it again.
  await clearDocument(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("//");

  await expect(bodyParagraph(page)).toHaveText("//");
  await expect(slashMenu(page)).toBeHidden();
});

/**
 * The toolbar that follows a selection: the six marks and the link, from the same
 * command table, applied at the row's own coordinates.
 *
 * Since #251 this is the marks' only resting surface: the pinned row lost them with
 * the rest of its formatting commands, so the behaviour they used to be asserted
 * through there is asserted once, here. The row's `aria-pressed` is the state at the
 * cursor, so a button that only looks pressed cannot pass, and the second press
 * removes the mark.
 *
 * Where the row sits — above the words when there is room, below them otherwise,
 * never across them — is the hit-area Instrument's claim
 * (`selection-toolbar-clearance` in `apps/web/scripts/touch-targets.mjs`): that is a
 * geometry reading, and the site's tier rule puts those in `scripts/`. This file
 * holds what the surface does.
 */
test("the selection toolbar offers the six marks and the link, and each mark toggles", async ({
  page,
}) => {
  await open(page);
  await writeInBody(page, "选中这一段话。");
  await selectBodyText(page);

  const bar = selectionToolbar(page);
  await expect(bar).toBeVisible();

  for (const label of ["加粗", "斜体", "下划线", "删除线", "行内代码", "高亮", "链接"]) {
    await expect(selectionControl(page, label)).toBeVisible();
  }

  for (const mark of MARKS) {
    await selectBodyText(page);
    const control = selectionControl(page, mark.label);

    await pressAt(page, control);
    await expect(control).toHaveAttribute("aria-pressed", "true");
    await expect(bodyParagraph(page).locator(mark.element)).toHaveCount(1);

    await pressAt(page, control);
    await expect(control).toHaveAttribute("aria-pressed", "false");
    await expect(bodyParagraph(page).locator(mark.element)).toHaveCount(0);
  }

  // A caret is not a selection: this row is for a selection only. The click goes to
  // the title block rather than to the paragraph that is selected: a mousedown
  // *inside* a selection is where ProseMirror starts a drag, and whether it also
  // collapses the caret there is not what this line is about — clicking a different
  // block is.
  await titleBlock(page).click();
  await expect(bar).toBeHidden();
});

test.describe("转换为 in the selection row (#286)", () => {
  /*
   * One case, beside the selection toolbar's existing one: the control is reached
   * the way every control of this row is — a real press at its coordinates — and
   * what it does to the document is read back from the blocks, not from the editor.
   * The menu portals to the body, so it is found by the role and name a screen
   * reader announces rather than as a child of the row.
   */
  test("the leading control opens the twelve conversions, marks the one in force and converts the selection", async ({
    page,
  }) => {
    await open(page);
    await writeInBody(page, "选中这一段话。");
    await selectBodyText(page);

    const trigger = selectionConvertTrigger(page);
    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-haspopup", "menu");

    const menu = selectionConvertMenu(page);
    const currentRow = menu.locator('[aria-current="true"]');

    // 正文 is the body paragraph's construct, and it is the only marked row.
    await pressAt(page, trigger);
    await expect(menu).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(menu.getByRole("menuitem")).toHaveText(CONVERSION_LABELS);
    await expect(menu.getByRole("menuitem", { name: "正文", exact: true })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(currentRow).toHaveCount(1);

    // 标题 2 turns the selected paragraph into an h2. The row is the selection's and
    // survives the commit; reopening the menu marks the construct the block now is.
    const block = documentBlocks(page).nth(1);
    await pressAt(page, menu.getByRole("menuitem", { name: "标题 2", exact: true }));
    await expect(menu).toHaveCount(0);
    await expect(block).toHaveJSProperty("tagName", "H2");
    await expect(selectionToolbar(page)).toBeVisible();

    await pressAt(page, trigger);
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "标题 2", exact: true })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(currentRow).toHaveCount(1);

    // 正文 is one press away: the heading turns back into a paragraph.
    await pressAt(page, menu.getByRole("menuitem", { name: "正文", exact: true }));
    await expect(menu).toHaveCount(0);
    await expect(block).toHaveJSProperty("tagName", "P");

    // A list row wraps the selection in a ul, and the row survives the wrapping.
    await pressAt(page, trigger);
    await pressAt(page, menu.getByRole("menuitem", { name: "项目符号列表", exact: true }));
    await expect(menu).toHaveCount(0);
    await expect(block).toHaveJSProperty("tagName", "UL");
    await expect(selectionToolbar(page)).toBeVisible();

    // Escape closes the menu and leaves the focus on the control it was opened from.
    await pressAt(page, trigger);
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");

    // The menu does not outlive the selection it acts on: a caret in another block
    // takes both the menu and the row away.
    await pressAt(page, trigger);
    await expect(menu).toBeVisible();
    await titleBlock(page).click();
    await expect(menu).toHaveCount(0);
    await expect(selectionToolbar(page)).toBeHidden();
  });

  /*
   * User story 5, the half no other case reaches: a selection whose blocks are not
   * all one construct marks no row (#286).
   *
   * The title block is the document's H1 and the body starts as a paragraph, so
   * converting the body to 标题 2 leaves two different heading levels above and
   * below the selection's two ends. Extending the selection across both blocks is
   * the visitor's own gesture — Home collapses it to the heading's first line and
   * Shift+ArrowUp takes the head into the title — and the menu still lists all
   * twelve rows, because the list is the table's and does not narrow: only the
   * `aria-current` marker is the library's answer, and with the selection covering
   * two constructs it names neither.
   */
  test("a selection across the title and the heading marks no row", async ({ page }) => {
    await open(page);
    await writeInBody(page, "选中这一段话。");
    await selectBodyText(page);

    const menu = selectionConvertMenu(page);
    await pressAt(page, selectionConvertTrigger(page));
    await expect(menu).toBeVisible();
    await pressAt(page, menu.getByRole("menuitem", { name: "标题 2", exact: true }));
    await expect(menu).toHaveCount(0);

    const body = documentBlocks(page).nth(1);
    await expect(body).toHaveJSProperty("tagName", "H2");
    await expect(selectionToolbar(page)).toBeVisible();

    // The conversion left the selection on the heading's words. Home collapses it
    // to the heading's first line and Shift+ArrowUp extends it into the title, so
    // the range now spans the H1 and the H2 without a pointer ever landing inside
    // the selection.
    await selectUpIntoTitleBlock(page);
    await expect(selectionToolbar(page)).toBeVisible();

    await pressAt(page, selectionConvertTrigger(page));
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem")).toHaveText(CONVERSION_LABELS);
    await expect(menu.locator('[aria-current="true"]')).toHaveCount(0);
  });
});

/**
 * The export, driven the way a visitor drives it and judged by the bytes.
 *
 * The document is typed and formatted through the page's own controls, and the
 * file is downloaded through the page's own menu, so what is read back is the
 * file the browser would save. The name is asserted against the rule's own
 * arithmetic rather than against `core/naming.ts`: an expectation derived from
 * the module under test would agree with it whether or not it is right.
 */
test("the file menu exports Markdown and a standalone HTML document, and names both", async ({
  page,
}) => {
  await open(page);
  await writeInTitle(page, "导出测试");
  await writeInBody(page, "第一段。");
  await selectBodyText(page);
  await pressAt(page, selectionControl(page, "加粗"));

  const markdown = await downloadFromFileMenu(page, "导出 Markdown");
  expect(markdown.suggestedFilename()).toBe(`导出测试-${todayStamp()}.md`);
  expect(await readDownload(markdown)).toBe("# 导出测试\n\n**第一段。**\n");

  const html = await downloadFromFileMenu(page, "导出 HTML");
  expect(html.suggestedFilename()).toBe(`导出测试-${todayStamp()}.html`);

  const standalone = await readDownload(html);
  expect(standalone.startsWith("<!doctype html>")).toBe(true);
  expect(standalone).toContain('<meta charset="utf-8">');
  expect(standalone).toContain("<title>导出测试</title>");
  expect(standalone).toContain("<h1>导出测试</h1>");
  expect(standalone).toContain("<p><strong>第一段。</strong></p>");
  // The stylesheet is in the file, so the download opens on its own elsewhere.
  expect(standalone).toContain("<style>");
  expect(standalone.trimEnd().endsWith("</html>")).toBe(true);
});

test("the file menu takes focus on its first row, walks with the arrows, and runs a row with Enter", async ({
  page,
}) => {
  await open(page);

  const trigger = fileTrigger(page);
  await trigger.focus();
  await page.keyboard.press("Enter");

  const menu = fileMenu(page);
  await expect(menu).toBeVisible();

  const rows = fileMenuItems(page);
  await expect(rows).toHaveText(["导入", "导出 Markdown", "导出 HTML", "清空"]);
  await expect(rows.nth(0)).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await expect(rows.nth(1)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(rows.nth(0)).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();

  // Enter runs the row it is on rather than only closing the layer: the download
  // the row starts is the evidence, and it arrives without a pointer moving.
  await page.keyboard.press("Enter");
  await expect(menu).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(rows.nth(1)).toBeFocused();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.keyboard.press("Enter"),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.md$/);
});

test("an untitled document exports under the dated fallback name", async ({ page }) => {
  await open(page);
  await writeInBody(page, "没有标题。");

  const markdown = await downloadFromFileMenu(page, "导出 Markdown");
  expect(markdown.suggestedFilename()).toBe(`文档-${todayStamp()}.md`);
  expect(await readDownload(markdown)).toBe("没有标题。\n");

  const html = await downloadFromFileMenu(page, "导出 HTML");
  expect(html.suggestedFilename()).toBe(`文档-${todayStamp()}.html`);
  expect(await readDownload(html)).toContain("<title>无标题</title>");
});

/**
 * The export of a document that is not text (#219, #270).
 *
 * An image and a table are inserted through the page's own controls, and the two
 * files are downloaded through the file menu and read back as bytes. The picture
 * is uploaded on its way in (#270), so the document holds the same-origin path the
 * route answered, and the two writers turn that path into the store's absolute
 * public URL — an exported file that pointed at this origin would show nothing
 * once it was opened somewhere else. The image's width is the one difference
 * between the formats: the HTML file carries it as the node's inline style, while
 * GFM has no syntax for it, so it is dropped in the Markdown file and only there.
 */
test("an image and a table export in both formats, with the width only in the HTML", async ({
  page,
}) => {
  await open(page);
  await writeInTitle(page, "图文导出");
  await writeInBody(page, "一段正文。");

  await insertImageFromToolbar(page, pngFile("照片.png"));
  await expect(imagesInCanvas(page)).toHaveCount(1);

  // The document's own spelling of the picture, which the exports have to turn
  // into the store's absolute form. Read from the canvas rather than assumed: the
  // pathname is the store's random one.
  const src = await imagesInCanvas(page).first().getAttribute("src");
  if (src === null) throw new Error("the picture has no source to export");
  const pathname = src.replace("/api/images/", "");

  // The documented 3 × 3, through the one entrance (#250): the words go in two of
  // its three columns, and the third is empty in both files.
  await insertDefaultTable(page);
  const table = canvas(page).locator("table");
  await expect(table).toHaveCount(1);

  // The table is written through its own cells, so the exported rows carry words
  // rather than an empty grid that would satisfy a shape-only assertion.
  const header = table.locator("th");
  await header.nth(0).click();
  await page.keyboard.type("项目");
  await header.nth(1).click();
  await page.keyboard.type("数量");

  const body = table.locator("td");
  await body.nth(0).click();
  await page.keyboard.type("甲");
  await body.nth(1).click();
  await page.keyboard.type("1");

  const markdown = await downloadFromFileMenu(page, "导出 Markdown");
  expect(markdown.suggestedFilename()).toBe(`图文导出-${todayStamp()}.md`);

  const markdownBytes = await readDownload(markdown);
  expect(markdownBytes).toContain(`![照片](https://${BLOB_HOST}/${pathname})`);
  // Short is the point: the file carries an address, never the picture's bytes.
  expect(markdownBytes, "the export stores no data URL").not.toContain("data:");
  expect(markdownBytes).not.toContain("base64");
  expect(markdownBytes).toContain("| 项目 | 数量 |  |");
  expect(markdownBytes).toContain("| --- | --- | --- |");
  expect(markdownBytes).toContain("| 甲 | 1 |  |");
  // The documented degradation: GFM has no width, so the Markdown file cannot be
  // mistaken for one that kept it.
  expect(markdownBytes).not.toContain("width");
  expect(markdownBytes).not.toContain("<img");

  const html = await downloadFromFileMenu(page, "导出 HTML");
  expect(html.suggestedFilename()).toBe(`图文导出-${todayStamp()}.html`);

  const standalone = await readDownload(html);
  expect(standalone).toContain(`<img src="https://${BLOB_HOST}/${pathname}"`);
  expect(standalone).toContain('alt="照片"');
  expect(standalone).toContain('style="width: 100%"');
  expect(standalone).toContain("<thead>");
  expect(standalone).toContain("<tbody>");
  expect(standalone).toContain("<th>项目</th>");
  expect(standalone).toContain("<th>数量</th>");
  expect(standalone).toContain("<td>甲</td>");
  expect(standalone).toContain("<td>1</td>");
});

/**
 * An image and a table inserted through the page's own surfaces coexist (#216/#217,
 * #250).
 *
 * The image insert deliberately leaves a `NodeSelection` on the picture — that is how
 * a second insert appends — and #217's bug was a table insert that treated that
 * selection as content to replace, so the picture vanished and the export carried
 * nothing but the grid. Since #250 the grid picker is gone and both remaining table
 * entrances arrive with a caret, so the selected-node state is no longer reachable
 * from the page; what this case keeps is the outcome the bug took away — both blocks
 * are in the canvas, and the files prove they are the same document.
 */
test("an image and a table inserted through the page's surfaces keep both blocks", async ({
  page,
}) => {
  await open(page);
  await writeInTitle(page, "图文并存");
  await writeInBody(page, "一段正文。");

  await insertImageFromToolbar(page, pngFile("照片.png"));
  await expect(imagesInCanvas(page)).toHaveCount(1);

  const src = await imagesInCanvas(page).first().getAttribute("src");
  if (src === null) throw new Error("the picture has no source to export");
  const pathname = src.replace("/api/images/", "");

  await insertDefaultTable(page);
  await expect(imagesInCanvas(page)).toHaveCount(1);
  await expect(canvas(page).locator("table")).toHaveCount(1);

  const markdown = await readDownload(await downloadFromFileMenu(page, "导出 Markdown"));
  expect(markdown).toContain(`![照片](https://${BLOB_HOST}/${pathname})`);
  expect(markdown).toContain("|  |  |  |");
  expect(markdown).toContain("| --- | --- | --- |");

  const standalone = await readDownload(await downloadFromFileMenu(page, "导出 HTML"));
  expect(standalone).toContain(`<img src="https://${BLOB_HOST}/${pathname}"`);
  expect(standalone).toContain('alt="照片"');
  expect(standalone).toContain("<table>");
  expect(standalone).toContain("<thead>");
});

/**
 * The import, driven the way a visitor drives it (#211).
 *
 * The file goes in through the file menu's 导入 row, and the document is judged
 * by the blocks the canvas renders rather than by JSON: the importer's own output
 * is TipTap's `setContent`, so the canvas is where the claim is true. The fixture
 * holds one of each construct this Tool exports, which is also what makes a
 * missing block a failure rather than a shorter document.
 */
test("the file menu imports a Markdown file, and the imported document exports again", async ({
  page,
}) => {
  await open(page);
  await importFromFileMenu(page, fileOf("导入.md", "text/markdown", MARKDOWN_FIXTURE));

  // An empty draft is replaced without asking: there is nothing to lose.
  expect(await importDialog(page).count()).toBe(0);

  await expect(canvas(page).locator("h1")).toHaveText("导入测试");

  const paragraph = canvas(page).locator("p").first();
  await expect(paragraph.locator("strong")).toHaveText("加粗");
  await expect(paragraph.locator("em")).toHaveText("斜体");
  await expect(paragraph.locator("s")).toHaveText("删除线");
  await expect(paragraph.locator("code")).toHaveText("代码");
  await expect(paragraph.locator('a[href="https://example.com/docs"]')).toHaveText("链接");

  const bullet = canvas(page).locator("ul").first();
  await expect(bullet.locator(":scope > li")).toHaveCount(2);
  await expect(bullet.locator(":scope > li").first().locator("ul > li")).toHaveText("嵌套项");
  await expect(canvas(page).locator("ol > li")).toHaveCount(2);

  const tasks = canvas(page).locator('ul[data-type="taskList"] > li');
  await expect(tasks).toHaveCount(2);
  await expect(tasks.first()).toHaveAttribute("data-checked", "true");
  await expect(tasks.nth(1)).toHaveAttribute("data-checked", "false");

  await expect(canvas(page).locator("blockquote")).toHaveText("引用一句。");
  await expect(canvas(page).locator("pre code")).toHaveText("const answer = 42;");
  await expect(canvas(page).locator("pre code")).toHaveClass(/language-ts/);
  await expect(canvas(page).locator("hr")).toHaveCount(1);

  // The imported document is editable and exports like any other: the caret goes
  // into the imported paragraph and the words it adds come back in the file.
  await paragraph.click();
  await page.keyboard.press("End");
  await page.keyboard.type("补充。");
  await expect(paragraph).toContainText("补充。");

  const exported = await downloadFromFileMenu(page, "导出 Markdown");
  expect(exported.suggestedFilename()).toBe(`导入测试-${todayStamp()}.md`);
  expect(await readDownload(exported)).toContain("补充。");
});

test("the file menu imports an HTML file, and its head, script and style do not survive", async ({
  page,
}) => {
  await open(page);
  await importFromFileMenu(page, fileOf("导入.html", "text/html", HTML_FIXTURE));

  await expect(canvas(page).locator("h1")).toHaveText("HTML 导入");

  const paragraph = canvas(page).locator("p").first();
  await expect(paragraph.locator("strong")).toHaveText("加粗");
  await expect(paragraph.locator("em")).toHaveText("斜体");
  await expect(paragraph.locator("s")).toHaveText("删除线");
  await expect(paragraph.locator("code")).toHaveText("代码");
  await expect(paragraph.locator('a[href="https://example.com/html"]')).toHaveText("链接");

  const bullet = canvas(page).locator("ul").first();
  await expect(bullet.locator(":scope > li")).toHaveCount(2);
  await expect(bullet.locator(":scope > li").first().locator("ul > li")).toHaveText("嵌套项");
  await expect(canvas(page).locator("ol > li")).toHaveCount(2);

  const tasks = canvas(page).locator('ul[data-type="taskList"] > li');
  await expect(tasks).toHaveCount(2);
  await expect(tasks.first()).toHaveAttribute("data-checked", "true");

  await expect(canvas(page).locator("blockquote")).toHaveText("引用一句。");
  await expect(canvas(page).locator("pre code")).toHaveText("const answer = 42;");
  await expect(canvas(page).locator("pre code")).toHaveClass(/language-js/);
  await expect(canvas(page).locator("hr")).toHaveCount(1);

  // Nothing from the head or a script survives, in the document or in the page.
  expect(await page.evaluate("window.__htmlImportPwned")).toBeUndefined();
  await expect(canvas(page).locator("script")).toHaveCount(0);
  await expect(canvas(page).locator("style")).toHaveCount(0);
  await expect(canvas(page).locator("title")).toHaveCount(0);

  const exported = await downloadFromFileMenu(page, "导出 HTML");
  expect(exported.suggestedFilename()).toBe(`HTML 导入-${todayStamp()}.html`);
  expect(await readDownload(exported)).toContain("<h1>HTML 导入</h1>");
});

/**
 * The image and the table through the import (#220), in both formats.
 *
 * The file goes in through the file menu's own 导入 row, and the document is judged
 * by the blocks the canvas renders: a real table with a header row and body rows, a
 * real image whose `src` is the document's own bytes. The round trip is the last
 * step of each case — the imported document is exported again and the bytes have to
 * still carry the table and the picture, which is the claim that the two parsers and
 * the two writers agree.
 */
test("a Markdown file with a table and a data image imports as those blocks, and re-exports", async ({
  page,
}) => {
  await open(page);
  await importFromFileMenu(page, fileOf("图文.md", "text/markdown", MARKDOWN_BLOCKS_FIXTURE));

  const table = canvas(page).locator("table");
  await expect(table).toBeVisible();
  await expect(table.locator("tr")).toHaveCount(3);
  await expect(table.locator("th")).toHaveCount(2);
  await expect(table.locator("th").first()).toHaveText("项目");
  await expect(table.locator("td")).toHaveCount(4);
  await expect(table.locator("td").first()).toHaveText("甲");
  await expect(table.locator("td").last()).toHaveText("2");

  const image = imagesInCanvas(page);
  await expect(image).toHaveCount(1);
  expect(await image.getAttribute("src")).toBe(PNG_DATA_URL);
  expect(await image.getAttribute("alt")).toBe("照片");

  // The imported document exports again with the same structure: the table as GFM
  // and the picture as the one line GFM has for it.
  const exported = await downloadFromFileMenu(page, "导出 Markdown");
  const bytes = await readDownload(exported);

  expect(bytes).toContain("| 项目 | 数量 |");
  expect(bytes).toContain("| --- | --- |");
  expect(bytes).toContain("| 甲 | 1 |");
  expect(bytes).toContain(`![照片](${PNG_DATA_URL})`);
});

test("an HTML file with a table and a data image imports as those blocks, and re-exports", async ({
  page,
}) => {
  await open(page);
  await importFromFileMenu(page, fileOf("图文.html", "text/html", HTML_BLOCKS_FIXTURE));

  const table = canvas(page).locator("table");
  await expect(table).toBeVisible();
  await expect(table.locator("th")).toHaveCount(2);
  await expect(table.locator("th").first()).toHaveText("项目");
  await expect(table.locator("td")).toHaveCount(4);
  await expect(table.locator("td").first()).toHaveText("甲");

  const image = imagesInCanvas(page);
  await expect(image).toHaveCount(1);
  expect(await image.getAttribute("src")).toBe(PNG_DATA_URL);
  expect(await image.getAttribute("alt")).toBe("照片");
  // The width is part of the document, and the HTML export carries it; the
  // sanitiser's whitelist is what lets that one value through and nothing else.
  expect(await image.getAttribute("style")).toContain("width: 50%");
  expect(await image.getAttribute("onerror"), "an event handler is not carried").toBeNull();

  expect(await page.evaluate("window.__htmlBlocksPwned")).toBeUndefined();

  const exported = await downloadFromFileMenu(page, "导出 HTML");
  const standalone = await readDownload(exported);

  expect(standalone).toContain("<table>");
  expect(standalone).toContain("<th>项目</th>");
  expect(standalone).toContain("<td>甲</td>");
  expect(standalone).toContain(`<img src="${PNG_DATA_URL}" alt="照片" style="width: 50%">`);
});

/**
 * A remote image is not a picture this page can draw (#215, #220, #270): the CSP
 * allows `img-src 'self'`, and a foreign host is not one of this Tool's two
 * spellings either, so the importers keep the alt text as text — in both formats,
 * and without failing the import. The store's own host would become a picture;
 * any other host stays what it was.
 */
test("a remote image in an imported file is dropped and its alt text stays as text", async ({
  page,
}) => {
  await open(page);
  await importFromFileMenu(
    page,
    fileOf(
      "远程.md",
      "text/markdown",
      ["# 远程图片", "", "前文 ![远程照片](https://example.com/photo.png) 后文"].join("\n"),
    ),
  );

  await expect(imagesInCanvas(page)).toHaveCount(0);
  await expect(canvas(page).locator("p").first()).toContainText("远程照片");

  await importFromFileMenu(
    page,
    fileOf(
      "远程.html",
      "text/html",
      '<h1>远程图片</h1><p>前文<img src="https://example.com/photo.png" alt="远程照片">后文</p>',
    ),
  );
  await expect(importDialog(page)).toBeVisible();
  await answerImportDialog(page, "替换");

  await expect(imagesInCanvas(page)).toHaveCount(0);
  await expect(canvas(page).locator("p").first()).toContainText("远程照片");
});

/**
 * The admission an imported data image meets is the one an inserted file meets
 * (#220): the eleventh image is refused with the sentence a visitor already knows,
 * and its alt text is what the document keeps in its place. The document never
 * holds more than ten, because the import does not get to keep what an insert could
 * not have put there.
 */
test("an import over ten images keeps ten and says the count's sentence", async ({ page }) => {
  await open(page);

  const fixture = [
    "# 十一张",
    "",
    ...Array.from({ length: 11 }, (_, index) => `![第${index + 1}张](${PNG_DATA_URL})`),
  ].join("\n\n");

  await importFromFileMenu(page, fileOf("十一张.md", "text/markdown", fixture));

  await expect(imagesInCanvas(page)).toHaveCount(10);
  await expect(refusalNotice(page)).toHaveText("一份文档最多放十张图片。");
  // The refused image's alt text is where the picture would have been.
  await expect(canvas(page)).toContainText("第11张");
  await expect(canvas(page).locator('img[alt="第11张"]')).toHaveCount(0);
});

/**
 * The confirmation, both ways: cancelling leaves the draft exactly as it was, and
 * confirming replaces it. The draft is written through the page's own controls, so
 * "untouched" means the same blocks the visitor typed, not a JSON comparison.
 */
test("a non-empty draft asks before an import replaces it, and cancelling changes nothing", async ({
  page,
}) => {
  await open(page);
  await writeInTitle(page, "原标题");
  await writeInBody(page, "原稿。");

  await importFromFileMenu(page, fileOf("导入.md", "text/markdown", MARKDOWN_FIXTURE));
  await expect(importDialog(page)).toBeVisible();
  await expect(importDialog(page)).toContainText("替换当前文档？");

  await answerImportDialog(page, "取消");
  await expect(importDialog(page)).toHaveCount(0);
  expect(await textOf(titleBlock(page))).toBe("原标题");
  expect(await textOf(bodyParagraph(page))).toBe("原稿。");

  await importFromFileMenu(page, fileOf("导入.md", "text/markdown", MARKDOWN_FIXTURE));
  await expect(importDialog(page)).toBeVisible();
  await answerImportDialog(page, "替换");
  await expect(importDialog(page)).toHaveCount(0);

  await expect(canvas(page).locator("h1")).toHaveText("导入测试");
  await expect(canvas(page).locator("p").first()).toContainText("加粗");
});

/**
 * The paste path, with the sanitiser the import uses.
 *
 * The paste is a real `ClipboardEvent` carrying `text/html`, dispatched on the
 * editable the same way the browser's paste handler receives one; ProseMirror's
 * own listener is what reads it. The script in the pasted paragraph must not run
 * and must not reach the document.
 */
test("pasted HTML is sanitised, so a script in it does not survive", async ({ page }) => {
  await open(page);
  await bodyParagraph(page).click();

  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData(
      "text/html",
      "<p>粘贴的<strong>内容</strong><script>window.__pastePwned = true</script></p>",
    );
    const event = new ClipboardEvent("paste", {
      bubbles: true,
      cancelable: true,
      clipboardData: data,
    });
    document.querySelector('[contenteditable="true"]')?.dispatchEvent(event);
  });

  await expect(bodyParagraph(page)).toContainText("粘贴的内容");
  await expect(bodyParagraph(page).locator("strong")).toHaveText("内容");
  expect(await page.evaluate("window.__pastePwned")).toBeUndefined();
  await expect(canvas(page).locator("script")).toHaveCount(0);
});

/**
 * Images (#216, #270): the three ways in, and what choosing a file does.
 *
 * The files are real — a 1×1 PNG's own bytes go in through the page's controls —
 * and since #270 the picture is *uploaded*: choosing a file puts a block where the
 * picture will be, the bytes are read, normalised and sent to this origin's own
 * write route, and the block becomes an `image` node whose `src` is the path the
 * route answered. The load-bearing claims are that the source is a same-origin
 * `/api/images/` path rather than the file's bytes, that the stored draft holds the
 * path and no `data:` URL, and that a reload still shows the picture — which is
 * what proves the bytes are in the store rather than in this page's memory.
 *
 * The block is transient by design, so the upload request is held before the file
 * is chosen: the state a visitor on a slow connection sees is the state this reads,
 * and the local fake store would otherwise finish before the block could be seen.
 * The request is not stubbed — it is the real one, released once the block has been
 * read.
 */
test("choosing a file uploads it, and the draft and a reload both keep the picture", async ({
  page,
}) => {
  await open(page);
  await bodyParagraph(page).click();

  const upload = await holdUpload(page);
  await insertImageFromToolbar(page, pngFile("照片.png"));

  // The block is the document's place for the picture, inserted before the file is
  // read (#270's fourth decision). Its stage word is what a slow connection shows.
  const block = uploadBlocks(page).first();
  await expect(block).toBeVisible();
  await expect(uploadStatus(block)).toHaveText("上传中");
  await expect(block.getByRole("button", { name: "取消上传", exact: true })).toBeVisible();

  upload.release();

  // Wait for the picture, not for the block to vanish: the block is transient, and
  // an absence would be satisfied before it was ever drawn.
  const image = imagesInCanvas(page).first();
  await expect(image).toBeVisible();

  const src = await image.getAttribute("src");
  if (src === null) throw new Error("the picture has no source");
  expect(src, "the document stores the route's same-origin path, not the file's bytes").toMatch(
    /^\/api\/images\/[^/]+$/,
  );
  expect(new URL(src, page.url()).origin, "the picture is loaded from this origin").toBe(
    new URL(page.url()).origin,
  );
  expect(await image.getAttribute("alt")).toBe("照片");
  // The width is the document's own attribute, not the picture's pixels: the box
  // that share of the measure becomes is the hit-area Instrument's `image-measure`
  // reading, which puts a stored picture against the 720px measure.
  expect(await image.getAttribute("style")).toContain("width: 100%");

  /*
   * The saved draft is the state a reload receives, and the status word is not it:
   * the block's own insertion already saved once, so "已保存到本机" can be true of a
   * record that holds the block and not the picture. Wait for the record itself.
   */
  await expect
    .poll(async () => JSON.stringify((await storedDraft(page))?.document))
    .toContain(`"src":"${src}"`);

  const stored = await storedDraft(page);
  const document = JSON.stringify(stored?.document);
  expect(document, "the node is in the draft's JSON").toContain('"type":"image"');
  expect(document, "the document holds a path, not the bytes").not.toContain("data:");
  expect(document).not.toContain("base64");
  expect(document).toContain('"width":100');
  expect(document).toContain('"alt":"照片"');

  await page.reload();
  await expect(editor(page)).toBeVisible();
  await expect(imagesInCanvas(page)).toHaveCount(1);
  expect(await imagesInCanvas(page).first().getAttribute("src")).toBe(src);
  expect(await imagesInCanvas(page).first().getAttribute("alt")).toBe("照片");
});

test("a dropped image is inserted, and its file name becomes the alt text", async ({ page }) => {
  await open(page);
  // The drop carries bytes, not a caret, so the caret is where a visitor's would be
  // when they drag a file into a document they are writing.
  await bodyParagraph(page).click();
  await dropImage(page, pngFile("拖进来的.png"));

  await expect(imagesInCanvas(page)).toHaveCount(1);
  expect(await imagesInCanvas(page).first().getAttribute("src")).toMatch(/^\/api\/images\//);
  expect(await imagesInCanvas(page).first().getAttribute("alt")).toBe("拖进来的");
});

test("a pasted image file is inserted", async ({ page }) => {
  await open(page);
  await bodyParagraph(page).click();

  await pasteImage(page, pngFile("截图.png"));

  await expect(imagesInCanvas(page)).toHaveCount(1);
  expect(await imagesInCanvas(page).first().getAttribute("src")).toMatch(/^\/api\/images\//);
  expect(await imagesInCanvas(page).first().getAttribute("alt")).toBe("截图");
});

/**
 * Two of the three refusals, each with the sentence its own rule owns (#270).
 *
 * Since #275 a chosen file's refusal is shown by the block that was waiting for it,
 * not by the notice line above the canvas: the verdict belongs where the picture was
 * going to be, and the block stays as the document's record of the choice. The
 * third rule is the document's — the eleventh image — and the count case below is
 * the one a fixture can reach.
 */
test("a refused file leaves its block with the rule's own sentence", async ({ page }) => {
  await open(page);
  await bodyParagraph(page).click();

  await insertImageFromToolbar(page, notAnImage());
  const refused = uploadBlocks(page).first();
  await expect(refused).toBeVisible();
  await expect(uploadStatus(refused)).toHaveText("只支持 JPEG、PNG、WebP 和 GIF 图片。");
  // A refusal is not a dead end: the block offers the file again.
  await expect(refused.getByRole("button", { name: "换一个文件", exact: true })).toBeVisible();
  await expect(imagesInCanvas(page)).toHaveCount(0);
  // The sentence is the block's, not the shared line an import or a replacement uses.
  await expect(refusalNotice(page)).toHaveCount(0);

  await insertImageFromToolbar(page, oversizedPng());
  const oversized = uploadBlocks(page).nth(1);
  await expect(uploadStatus(oversized)).toHaveText(
    "图片太大了：JPEG、PNG、WebP 不超过 5 MB，GIF 不超过 2 MB。",
  );
  await expect(imagesInCanvas(page)).toHaveCount(0);

  // A file the rules take becomes its own picture; the refusals stay as the
  // document's record of what was chosen, so neither sentence is cleared.
  await insertImageFromToolbar(page, pngFile("可以.png"));
  await expect(imagesInCanvas(page)).toHaveCount(1);
  await expect(uploadBlocks(page)).toHaveCount(2);
  await expect(uploadStatus(uploadBlocks(page).first())).toHaveText(
    "只支持 JPEG、PNG、WebP 和 GIF 图片。",
  );
});

test("the eleventh image is refused with the document's own sentence", async ({ page }) => {
  await open(page);

  for (let index = 0; index < 10; index += 1) {
    await dropImage(page, pngFile(`第${index + 1}张.png`));
    await expect(imagesInCanvas(page)).toHaveCount(index + 1);
  }

  await insertImageFromToolbar(page, pngFile("第十一张.png"));

  // The refused file keeps a block where the picture would have been, and the ten
  // pictures already stored are untouched.
  await expect(uploadStatus(uploadBlocks(page).first())).toHaveText("一份文档最多放十张图片。");
  await expect(imagesInCanvas(page)).toHaveCount(10);
});

/**
 * One drop carrying two files (#216's admission, #215's fix, #270's reservation).
 *
 * The two are admitted one after the other, so the second file's admission reads
 * the document the first one changed: nine images in the document, a drop of two,
 * and the tenth is taken while the eleventh is refused. Both admissions computed
 * before either insert would have seen nine, let both files through, and left the
 * document holding eleven — which is the state this case would find, not the
 * count below. An upload block counts as a reservation for the same reason: the
 * second file is measured while the first picture's place is already in the
 * document.
 */
test("two files dropped together are admitted one after the other", async ({ page }) => {
  await open(page);

  for (let index = 0; index < 9; index += 1) {
    await dropImage(page, pngFile(`第${index + 1}张.png`));
    await expect(imagesInCanvas(page)).toHaveCount(index + 1);
  }

  await dropImages(page, [pngFile("第十张.png"), pngFile("第十一张.png")]);

  await expect(imagesInCanvas(page)).toHaveCount(10);
  await expect(uploadStatus(uploadBlocks(page).first())).toHaveText("一份文档最多放十张图片。");
});

/**
 * The slash menu's 图片 row, and the two-step it takes to run.
 *
 * 图片 is interface-shaped like the link: it has no TipTap chain, so `runCommand`
 * answers `false` and the surface that owns the file input opens it. The proof is
 * the chooser the menu's Enter raises and the node that arrives from it; the typed
 * `/图片` is the filter, so it must not be left in the document.
 */
test("the slash menu lists 图片, and applying it opens the same insert", async ({ page }) => {
  await open(page);
  await bodyParagraph(page).click();
  await page.keyboard.type("/图片");

  await expect(slashMenuItems(page)).toHaveCount(1);
  await expect(slashItem(page, "图片")).toHaveAttribute("aria-current", "true");

  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  await (await chooser).setFiles(pngFile("菜单.png"));

  await expect(slashMenu(page)).toBeHidden();
  await expect(imagesInCanvas(page)).toHaveCount(1);
  expect(await imagesInCanvas(page).first().getAttribute("alt")).toBe("菜单");
  await expect(canvas(page)).not.toContainText("/图片");
});

/**
 * The image panel (#218): the four controls an image gets while it is selected.
 *
 * The panel exists only while the selection is an image, and the insert is itself a
 * way into that state: the insert leaves the picture selected (#216's transaction,
 * deliberately, so a second insert appends), so the first case starts on the panel
 * the visitor is already looking at and then takes the selection away. The other
 * cases press the picture, because that is how a visitor selects one later. What is
 * asserted is the document's own answer — the `style` the image is drawn with, the
 * `alt` a screen reader reads, whether the node is still there, and the JSON the
 * draft stores — never the panel's internals. The panel is transient, so the hit-area
 * Instrument does not declare it; these presses at coordinates are what proves its
 * controls are reachable.
 *
 * Since #284 the picture's selection is also the proof that the *other* surface is
 * absent: a node selection has no words, so the row of marks belongs to no state it
 * can be in, and the panel is the only bar over the picture. Both ways into the
 * state are asserted, because they are two different presses that used to draw the
 * same pair of bars.
 */
test("selecting an image shows the panel, and a text selection hides it", async ({ page }) => {
  await open(page);
  await bodyParagraph(page).click();
  await insertImageFromToolbar(page, pngFile("面板.png"));

  await expect(imagesInCanvas(page)).toHaveCount(1);

  // The insert leaves the picture selected, so the panel is already the state the
  // visitor is in. Asserting that is the honest premise: the picture on screen is the
  // one the panel is drawn for, and a case that waited for it to be hidden here would
  // be asserting a state the page never reaches.
  await expect(imagePanel(page)).toBeVisible();
  // The state the owner reported (#284): one bar over the picture, not two. The row
  // of marks is not in the document at all while a node is selected.
  await expect(selectionToolbar(page)).toHaveCount(0);

  /*
   * A caret somewhere else is no longer an image selection, and the panel is gone
   * rather than hidden: a row of invisible buttons is a row of targets that answer
   * nowhere. The caret goes into the paragraph after the picture rather than into
   * the title, because the panel is drawn above the picture by design and the title
   * is one of the blocks that floating bar can legitimately cover.
   */
  await canvas(page).locator("p").last().click();
  await expect(imagePanel(page)).toHaveCount(0);

  // Pressing the picture again is how a visitor selects one, and the panel comes back
  // with each control and the width the document holds.
  await selectImage(page);

  await expect(imagePanel(page)).toBeVisible();
  // The second way into the same state: the press itself (#284).
  await expect(selectionToolbar(page)).toHaveCount(0);
  await expect(imagePanelControl(page, "替换")).toBeVisible();
  await expect(imagePanelControl(page, "替代文本")).toBeVisible();
  await expect(imagePanelControl(page, "删除")).toBeVisible();
  for (const percent of [25, 50, 75]) {
    await expect(widthPreset(page, percent)).toBeVisible();
  }
  // 100 % is the width a fresh image already has, so its preset says so.
  await expect(widthPreset(page, 100)).toHaveAttribute("aria-checked", "true");
});

/**
 * The other atom the same rule covers (#284).
 *
 * An upload block is a node too, and the insert leaves it selected — which is how
 * the formatting row came to sit on the block's own 换一个文件 button (measured at
 * 375×667 in #270's round). The selected class is asserted first, so the absence
 * below is read in the state this case claims to be in rather than beside a caret,
 * which would make the assertion pass without proving anything.
 */
test("a refused upload block draws no formatting row either", async ({ page }) => {
  await open(page);
  await bodyParagraph(page).click();

  await insertImageFromToolbar(page, notAnImage());
  const refused = uploadBlocks(page).first();
  await expect(refused).toBeVisible();
  await expect(refused).toHaveClass(/ProseMirror-selectednode/);
  await expect(selectionToolbar(page)).toHaveCount(0);
});

test("each width preset writes the image's own style and the stored width", async ({ page }) => {
  await open(page);
  await bodyParagraph(page).click();
  await insertImageFromToolbar(page, pngFile("宽度.png"));
  // The picture is the state the next step needs: the upload is asynchronous, and
  // the save status can already be 已保存 for the block the choice inserted.
  await expect(imagesInCanvas(page)).toHaveCount(1);

  await selectImage(page);
  await expect(imagePanel(page)).toBeVisible();

  const image = imagesInCanvas(page).first();

  for (const percent of [50, 25, 75]) {
    await pressAt(page, widthPreset(page, percent));

    /*
     * The style is read as a substring rather than compared whole: ProseMirror
     * writes it through `style.cssText`, so the browser serialises it back with its
     * own spacing and a trailing semicolon. The percentage is the claim; the
     * serialisation is the browser's.
     *
     * What the picture's box is at that percentage is not read here: how a share of
     * the measure becomes pixels is geometry, and geometry lives in the hit-area
     * Instrument (`docs/adr/0012-playwright-for-the-browser-gate.md`). The gate
     * proves what the document carries — the style the node renders and the draft's
     * `width`.
     */
    expect(await image.getAttribute("style")).toContain(`width: ${percent}%`);
    await expect(widthPreset(page, percent)).toHaveAttribute("aria-checked", "true");
  }

  // The node's attribute is document content, so the draft carries the last preset.
  await expect(saveStatus(page)).toHaveText("未保存");
  await expect(saveStatus(page)).toHaveText("已保存到本机");
  expect(JSON.stringify((await storedDraft(page))?.document)).toContain('"width":75');

  await page.reload();
  expect(await imagesInCanvas(page).first().getAttribute("style")).toContain("width: 75%");
});

/**
 * The width presets are one group, and the group answers the keyboard (#263).
 *
 * A radio group's arrows change the choice rather than only moving the focus, and the
 * change does not take the focus with it: two presses in a row have to land, which is
 * what a single press could not prove. Pressing the chosen one asks the group to clear
 * its value, which is not a width a picture can have, so the picture keeps it.
 */
test("the width group changes the choice with the arrow keys and keeps it on a second press", async ({
  page,
}) => {
  await open(page);
  await bodyParagraph(page).click();
  await insertImageFromToolbar(page, pngFile("宽度键盘.png"));
  await expect(imagesInCanvas(page)).toHaveCount(1);
  await selectImage(page);

  const image = imagesInCanvas(page).first();
  await expect(widthPreset(page, 100)).toHaveAttribute("aria-checked", "true");

  await widthPreset(page, 100).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(widthPreset(page, 75)).toHaveAttribute("aria-checked", "true");
  expect(await image.getAttribute("style")).toContain("width: 75%");

  await page.keyboard.press("ArrowLeft");
  await expect(widthPreset(page, 50)).toHaveAttribute("aria-checked", "true");
  expect(await image.getAttribute("style")).toContain("width: 50%");

  await page.keyboard.press("Enter");
  await expect(widthPreset(page, 50)).toHaveAttribute("aria-checked", "true");
  expect(await image.getAttribute("style")).toContain("width: 50%");
});

test("替代文本 sets the alt, and a reload keeps it", async ({ page }) => {
  await open(page);
  await bodyParagraph(page).click();
  await insertImageFromToolbar(page, pngFile("照片.png"));
  await expect(imagesInCanvas(page).first()).toHaveAttribute("alt", "照片");
  await expect(saveStatus(page)).toHaveText("已保存到本机");

  await selectImage(page);
  await openAltPopover(page);

  // The field opens holding what the document says now, so reopening is an edit.
  await expect(altField(page)).toHaveValue("照片");

  await altField(page).fill("一只在海边的猫");
  await pressAt(page, page.getByRole("button", { name: "应用", exact: true }));

  await expect(imagesInCanvas(page).first()).toHaveAttribute("alt", "一只在海边的猫");

  await expect(saveStatus(page)).toHaveText("未保存");
  await expect(saveStatus(page)).toHaveText("已保存到本机");
  expect(JSON.stringify((await storedDraft(page))?.document)).toContain('"alt":"一只在海边的猫"');

  await page.reload();
  await expect(imagesInCanvas(page)).toHaveCount(1);
  await expect(imagesInCanvas(page).first()).toHaveAttribute("alt", "一只在海边的猫");
});

test("删除 removes the image, and undo brings it back", async ({ page }) => {
  await open(page);
  await bodyParagraph(page).click();
  await insertImageFromToolbar(page, pngFile("要删掉的.png"));
  await expect(imagesInCanvas(page)).toHaveCount(1);

  await selectImage(page);
  await deleteImage(page);

  await expect(imagesInCanvas(page)).toHaveCount(0);
  await expect(imagePanel(page)).toHaveCount(0);

  await pressAt(page, toolbarControl(page, "撤销"));

  await expect(imagesInCanvas(page)).toHaveCount(1);
  expect(await imagesInCanvas(page).first().getAttribute("alt")).toBe("要删掉的");
  expect(await imagesInCanvas(page).first().getAttribute("style")).toContain("width: 100%");
});

test("替换 swaps the picture and keeps the alt text and the width", async ({ page }) => {
  await open(page);
  await bodyParagraph(page).click();
  await insertImageFromToolbar(page, pngFile("第一张.png"));
  await expect(imagesInCanvas(page)).toHaveCount(1);

  const image = imagesInCanvas(page).first();
  const before = await image.getAttribute("src");
  if (before === null) throw new Error("the picture has no source");

  /*
   * The visitor's own description and width go on first. A replacement has to
   * carry them over, and the default width and the file-name alt could not tell a
   * rewrite that dropped them apart from one that kept them.
   */
  await expect(imagePanel(page)).toBeVisible();
  await setAltText(page, "一只猫");
  await pressAt(page, widthPreset(page, 50));
  await expect(image).toHaveAttribute("alt", "一只猫");
  expect(await image.getAttribute("style")).toContain("width: 50%");

  // A file the rules refuse: the sentence names the rule, and the picture keeps
  // its source, its alt and its width.
  await replaceImage(page, notAnImage());
  await expect(refusalNotice(page)).toHaveText("只支持 JPEG、PNG、WebP 和 GIF 图片。");
  expect(await image.getAttribute("src")).toBe(before);
  await expect(image).toHaveAttribute("alt", "一只猫");
  expect(await image.getAttribute("style")).toContain("width: 50%");

  // A file the rules take: the source becomes the stored path for the new bytes,
  // and the alt text and width stay, because correcting a picture is not retyping
  // the visitor's description of it.
  await replaceImage(page, replacementPng());
  await expect.poll(async () => image.getAttribute("src")).not.toBe(before);
  expect(await image.getAttribute("src"), "a replacement is a stored path").toMatch(
    /^\/api\/images\//,
  );
  await expect(image).toHaveAttribute("alt", "一只猫");
  expect(await image.getAttribute("style")).toContain("width: 50%");
  // A file the rules take clears the sentence the refused one left.
  await expect(refusalNotice(page)).toHaveCount(0);
  // One image, not two: a replacement is not an insert.
  await expect(imagesInCanvas(page)).toHaveCount(1);
});

/**
 * The block handle, the block menu and drag-to-reorder (#229).
 *
 * The pure module (`core/block.ts`) holds the arithmetic and the words; these
 * cases are what only a browser can answer: that a real pointer press opens the
 * menu, that the rows act on the block the handle names rather than on the caret's,
 * that a real drag reorders the document as one undo step, that Escape during a
 * drag changes nothing, and that a press moving less than the drag threshold is
 * still a press. The handle's geometry — 44×44, clear of the text, inside the
 * viewport — is the hit-area Instrument's `block-handle-clearance`.
 */
async function writeThreeBlocks(page: Page): Promise<void> {
  await open(page);
  await writeInTitle(page, "第一块");
  await writeInBody(page, "第二块");
  await page.keyboard.press("Enter");
  await page.keyboard.type("第三块");
  await expect.poll(() => blockTexts(page)).toEqual(["第一块", "第二块", "第三块"]);
}

test("块手柄 opens 块操作, and each end's row says which end it is", async ({ page }) => {
  await writeThreeBlocks(page);

  const handle = blockHandle(page);
  await expect(handle).toHaveAttribute("aria-haspopup", "menu");
  await expect(handle).toHaveAttribute("aria-expanded", "false");

  // The pointer is moved off the content column first, so the handle is beside the
  // block holding the caret rather than beside the last block the pointer crossed.
  await page.mouse.move(2, 2);

  // A pointer press on the handle opens the menu: the radix layer and the pressed
  // control are one gesture, not a keyboard escape hatch.
  await pressAt(page, handle);
  await expect(blockMenu(page)).toBeVisible();
  await expect(handle).toHaveAttribute("aria-expanded", "true");
  await expect(blockMenu(page).getByRole("menuitem")).toHaveText([
    "上移",
    "下移",
    "删除",
    "复制块",
    "拷贝文字",
    "清除格式",
    "转换为",
    "对齐",
  ]);

  // 转换为 and 对齐 are the two rows that open a submenu, not the rows themselves:
  // 转换为 carries the table's conversion list (#235) and 对齐 the alignment values
  // (#249), each in this card's second column. The row says it has a menu and
  // whether that menu is open, which is what a screen reader reads before the press
  // and after it.
  const convert = blockMenuItem(page, "转换为");
  await expect(convert).toHaveAttribute("aria-haspopup", "menu");
  await expect(convert).toHaveAttribute("aria-expanded", "false");
  await expect(blockMenuItem(page, "对齐")).toHaveAttribute("aria-haspopup", "menu");
  await expect(blockMenuItem(page, "对齐")).toHaveAttribute("aria-expanded", "false");

  // The caret is in the last block, so 下移 is disabled and says which end it is.
  // The sentence is carried on the row for the pointer (`title`) and for a screen
  // reader (`aria-describedby`), and the gate spells it out rather than reading
  // the component's constant.
  const down = blockMenuItem(page, "下移");
  await expect(down).toBeDisabled();
  await expect(down).toHaveAttribute("title", "这已经是最后一个块，不能再下移。");
  const describedBy = await down.getAttribute("aria-describedby");
  expect(describedBy, "a disabled row carries the reason a screen reader reads").not.toBeNull();
  await expect(page.locator(`[id="${describedBy}"]`)).toHaveText(
    "这已经是最后一个块，不能再下移。",
  );

  // Escape closes it.
  await page.keyboard.press("Escape");
  await expect(blockMenu(page)).toHaveCount(0);

  // The first block's 上移 is the other end, and it is the handle's block that
  // decides: the caret is put in the title, and the sentence names that end.
  await titleBlock(page).click();
  await pressAt(page, blockHandle(page));
  await expect(blockMenuItem(page, "上移")).toBeDisabled();
  await expect(blockMenuItem(page, "上移")).toHaveAttribute(
    "title",
    "这已经是第一个块，不能再上移。",
  );
});

test("the block menu's rows act on the block the handle names, not on the caret", async ({
  page,
}) => {
  await writeThreeBlocks(page);

  // The caret stays in 第三块 from here on; the handle is moved to another block
  // by hovering it, which is how a visitor acts on a block without clicking into
  // it. If a row acted on the caret's block, the order below would differ.
  await documentBlocks(page).nth(1).hover();
  await pressAt(page, blockHandle(page));
  await pressAt(page, blockMenuItem(page, "上移"));
  await expect.poll(() => blockTexts(page)).toEqual(["第二块", "第一块", "第三块"]);

  // 下移 acts on the named block too: hovering 第二块 (now first) moves it back
  // below the title.
  await documentBlocks(page).nth(0).hover();
  await pressAt(page, blockHandle(page));
  await pressAt(page, blockMenuItem(page, "下移"));
  await expect.poll(() => blockTexts(page)).toEqual(["第一块", "第二块", "第三块"]);

  // 转换为 is the table's own conversion list, applied to the named block. The
  // caret is still in 第三块; the handle is moved to 第二块 (index 1), and that is
  // what turns into a heading 2 — neither the caret's block nor the title changes
  // type.
  await documentBlocks(page).nth(1).hover();
  await pressAt(page, blockHandle(page));
  await pressAt(page, blockMenuItem(page, "转换为"));
  await expect(blockConvertMenu(page)).toBeVisible();
  await pressAt(page, blockConvertItem(page, "标题 2"));
  await expect(documentBlocks(page).nth(1)).toHaveJSProperty("tagName", "H2");
  await expect(documentBlocks(page).nth(2)).toHaveJSProperty("tagName", "P");
  expect(await blockTexts(page)).toEqual(["第一块", "第二块", "第三块"]);

  // 删除 acts on the named block: hovering 第二块 and pressing 删除 removes that
  // paragraph, not the block the caret is in.
  await documentBlocks(page).nth(1).hover();
  await pressAt(page, blockHandle(page));
  await pressAt(page, blockMenuItem(page, "删除"));
  await expect.poll(() => blockTexts(page)).not.toContain("第二块");
  await expect.poll(() => blockTexts(page)).toContain("第三块");
});

/**
 * The hover names a block in the document it was taken in (#268).
 *
 * The state is reached the way a visitor reaches it: a caret in the document, the
 * pointer resting on a block that was never clicked, then the document emptied from
 * the keyboard with the pointer still where it is. The block the pointer was over
 * starts nowhere in the new document, so a snapshot of that position would build
 * 块操作 with nothing in it — the defect this case is for. What the fix promises is
 * the surviving paragraph's menu instead: its six actions, its two submenus, and
 * 转换为 marking 正文 as the block the pointer is now over.
 */
test("a pointer resting on a block the document empties opens that block's menu", async ({
  page,
}) => {
  await open(page);
  await writeInTitle(page, "标题");
  await writeInBody(page, "第一段");

  // A second paragraph, so the block under the pointer is not the first one: the
  // first block keeps position 0 in every document, so a stale position of 0 would
  // still start a block after the clear and the old snapshot would look right.
  await page.keyboard.press("Enter");
  await page.keyboard.type("第二段");
  await expect.poll(() => blockTexts(page)).toEqual(["标题", "第一段", "第二段"]);

  // The pointer rests on the last block and is never clicked there: a click would
  // put the caret in it, and this case is about the hover rather than the caret.
  await documentBlocks(page).nth(2).hover();
  await expect.poll(async () => (await caretBlock(page))?.index).toBe(2);

  // Empty it from the keyboard with the pointer still over the block that goes
  // away. ProseMirror leaves one empty paragraph, so the document does have a block
  // to name: the block under the pointer's last y is that paragraph.
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await expect.poll(() => blockTexts(page)).toEqual([""]);

  // The rail follows the document: it is drawn beside the surviving paragraph
  // before the press, which is the state the press has to receive.
  await waitForHandleToNameBlock(page, documentBlocks(page).nth(0));

  // A press at the handle's own coordinates: measured after the scroll, on whole
  // pixels, and checked against the viewport by `pressAt`'s own arithmetic.
  await pressAt(page, blockHandle(page));
  await expect(blockMenu(page)).toBeVisible();

  // The menu is the paragraph's, not an empty card: before #268 the snapshot's
  // position started no block, so the card opened with no rows at all.
  await expect(blockMenu(page).getByRole("menuitem")).toHaveText([
    "上移",
    "下移",
    "删除",
    "复制块",
    "拷贝文字",
    "清除格式",
    "转换为",
    "对齐",
  ]);

  // And the row that names the block's own type names the paragraph the pointer is
  // over now, rather than the block the stale position belonged to.
  await pressAt(page, blockMenuItem(page, "转换为"));
  await expect(blockConvertItem(page, "正文")).toHaveAttribute("aria-current", "true");
});

/**
 * Drag-to-reorder.
 *
 * The drag is a real mouse down, a move and an up from the handle's coordinates.
 * During the drag the source block says it is the one moving and a 2px ink line
 * is drawn at the drop boundary; on release the order changes in one transaction,
 * so a single 撤销 puts it back.
 */
test("dragging 块手柄 reorders the document, and one undo restores it", async ({ page }) => {
  await writeThreeBlocks(page);

  // The source is 第二块 (index 1); its handle is reached by hovering it. The drop
  // point is near the bottom of 第三块, which is past that block's midpoint, so the
  // boundary is the end of the document.
  await dragBlockHandle(page, documentBlocks(page).nth(1), await blockBottomPoint(page, 2));

  await expect.poll(() => blockTexts(page)).toEqual(["第一块", "第三块", "第二块"]);
  await expect(blockDropLine(page)).toHaveCount(0);
  await expect(page.locator(".block-dragging")).toHaveCount(0);

  // One 撤销, not two: the move was a single transaction with its own history
  // group.
  await pressAt(page, toolbarControl(page, "撤销"));
  await expect.poll(() => blockTexts(page)).toEqual(["第一块", "第二块", "第三块"]);
});

test("Escape during a drag changes nothing, and a press under 4px opens the menu", async ({
  page,
}) => {
  await writeThreeBlocks(page);

  const source = documentBlocks(page).nth(1);
  const to = await blockBottomPoint(page, 2);

  await beginBlockDrag(page, source, to);

  // The two transient marks of the gesture: the source block is the one being
  // moved, and a 2px ink line says where it will land.
  await expect(source).toHaveClass(/block-dragging/u);
  await expect(blockDropLine(page)).toBeVisible();

  // Escape cancels, and the release that follows must change nothing.
  await page.keyboard.press("Escape");
  await expect(blockDropLine(page)).toHaveCount(0);
  await page.mouse.move(to.x, to.y + 20);
  await page.mouse.up();
  await expect.poll(() => blockTexts(page)).toEqual(["第一块", "第二块", "第三块"]);
  await expect(page.locator(".block-dragging")).toHaveCount(0);

  // A press that moves less than the 4px threshold is still a press: it opens the
  // menu rather than starting a drag, so nothing reorders and the menu appears.
  await documentBlocks(page).nth(1).hover();
  const start = await pointAt(page, blockHandle(page));
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 2, start.y);
  await page.mouse.up();

  await expect(blockMenu(page)).toBeVisible();
  await expect.poll(() => blockTexts(page)).toEqual(["第一块", "第二块", "第三块"]);
});

/**
 * A document long enough to scroll, whose first body block is tall.
 *
 * The import path builds it: typing thirty blocks with a keyboard would cost the
 * case nothing but seconds, and the trick is the shape, not how it was written. The
 * tall block is what makes the scroll case below unambiguous — the pointer can sit
 * in the middle of one block while the page scrolls under it, so the line has one
 * reason to move and it is the page's.
 */
async function writeScrollingDocument(page: Page): Promise<void> {
  const tall = "这是一段很长的话。".repeat(80);
  const rest = Array.from({ length: 30 }, (_unused, index) => `第 ${index + 1} 段。`);
  const markdown = ["# 长文档", "", tall, "", ...rest.flatMap((line) => [line, ""])].join("\n");

  await open(page);
  await importFromFileMenu(page, fileOf("长文档.md", "text/markdown", markdown));
  await expect.poll(() => blockTexts(page)).toHaveLength(32);
}

/**
 * User story 27: the drop line follows the document when the page scrolls under a
 * still pointer.
 *
 * The handle is placed by a layout pass the reposition hook re-runs on every scroll;
 * the line's top used to be written only while the pointer moved, so a wheel or
 * PageDown mid-drag left the 2px line at the viewport coordinate it was drawn at —
 * across the wrong gap. This case starts a real drag over a tall block, scrolls the
 * page without moving the pointer, and reads the line again. The claim is the
 * comparison ("it followed the document"), not a number: where the line has to land
 * is the hit-area instrument's business, and the numbers stay there.
 */
test("the drop line follows the page when it scrolls under a still drag", async ({ page }) => {
  await writeScrollingDocument(page);

  const target = documentBlocks(page).nth(1);
  await target.hover();

  const box = await target.boundingBox();
  if (box === null) throw new Error("the tall block has no geometry to drag against");

  // A point well above the tall block's own midpoint, so a small scroll keeps the
  // pointer inside the same block and the same gap under it.
  const pointer = { x: box.x + box.width / 2, y: box.y + 60 };
  const viewport = page.viewportSize();
  if (
    viewport !== null &&
    (pointer.x < 0 || pointer.y < 0 || pointer.x >= viewport.width || pointer.y >= viewport.height)
  ) {
    throw new Error(
      `the drag point is at ${Math.round(pointer.x)},${Math.round(pointer.y)}, outside the ${viewport.width}×${viewport.height} viewport, so a point there would be dropped rather than fail`,
    );
  }

  await beginBlockDrag(page, target, pointer);

  const line = blockDropLine(page);
  await expect(line).toBeVisible();
  const before = await line.boundingBox();
  if (before === null) throw new Error("the drop line has no geometry to read");

  const scrolled = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, 60);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrolled);

  // The pointer has not moved and the drag is still live: if the line's own place
  // on the page is the one it kept, it is glued to the screen rather than to the
  // document, and it is now drawn across the wrong gap.
  await expect
    .poll(async () => Math.round((await line.boundingBox())?.y ?? before.y))
    .not.toBe(Math.round(before.y));
  await expect(line).toBeVisible();

  await page.mouse.up();
  await expect(line).toHaveCount(0);
});

test("Tab reaches 块手柄, and Enter or Space opens the menu", async ({ page }) => {
  await open(page);

  const handle = blockHandle(page);
  if (!(await handle.evaluate((element) => element instanceof HTMLButtonElement))) {
    throw new Error("the handle is no longer a button, so it cannot be reached by Tab");
  }

  // A real Tab walk, not `.focus()`: `focus()` also succeeds on a `tabindex="-1"`
  // element, so it would prove nothing about the tab order the ticket promises. The
  // walk is bounded, and the bounded count is the assertion: a handle that is not in
  // the order never arrives.
  let steps = 0;
  let sawInsertAbove = false;
  while (steps < 60 && !(await handle.evaluate((element) => element === document.activeElement))) {
    await page.keyboard.press("Tab");
    steps += 1;
    if (
      !sawInsertAbove &&
      (await insertAbove(page).evaluate((element) => element === document.activeElement))
    ) {
      sawInsertAbove = true;
    }
  }
  expect(steps, "the number of Tab presses that reached 块手柄").toBeLessThan(60);
  await expect(handle).toBeFocused();
  // The rail's other button is the step before the handle (#236): both are real
  // buttons in the document's own tab order, not a roving `tabindex`.
  expect(sawInsertAbove, "在上方插入 is in the tab order before 块手柄").toBe(true);

  await page.keyboard.press("Enter");
  await expect(blockMenu(page)).toBeVisible();
  // The first row that can be pressed takes the focus: the caret is in the first
  // block, where 上移 is the disabled one.
  await expect(blockMenuItem(page, "下移")).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(blockMenu(page)).toHaveCount(0);

  // The menu's absence is not the state this step needs: Radix hands the focus back
  // to the handle one frame after the popover unmounts, so pressing Space right after
  // "the menu is gone" can land on `<body>` and do nothing (measured on #235: `<body>`
  // at +0ms, the handle at +16ms). Waiting for the focus is the state transition; the
  // absence was the wrong signal, and this is the site's own "wait for a transition,
  // not for an absence" rule.
  await expect(handle).toBeFocused();

  // Space is the other key user story 11 promises. A `<button>` reports Space as a
  // click on release, which is why this proves the menu's own toggle rather than a
  // key the component listens for.
  await page.keyboard.press("Space");
  await expect(blockMenu(page)).toBeVisible();
  await expect(blockMenuItem(page, "下移")).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(blockMenu(page)).toHaveCount(0);
});

/*
 * The conversion menu (#235).
 *
 * 转换为 is the block menu's second menu, holding every construct a block can
 * become. Its rows are the command table's `convertsBlock` filter, so the gate
 * presses the twelve the ticket names, in the table's order. (The ticket calls the
 * set thirteen and then names twelve; the twelfth is 代码块, and a thirteenth
 * would have to be a construct no command replaces in place. The twelve are what
 * exists.)
 *
 * Every press happens at the row's own coordinates, with the caret in the title
 * block and the handle moved to the body block by hovering it: a row that quietly
 * acted on the caret would turn the title into the heading and fail the tag
 * assertion, which is the bug the existing block-menu case was written for.
 */
test.describe("the conversion menu (#235)", () => {
  /** The rows and the block each one produces from a paragraph. */
  const CONVERSIONS = [
    { label: "正文", tag: "P" },
    { label: "标题 1", tag: "H1" },
    { label: "标题 2", tag: "H2" },
    { label: "标题 3", tag: "H3" },
    { label: "标题 4", tag: "H4" },
    { label: "标题 5", tag: "H5" },
    { label: "标题 6", tag: "H6" },
    { label: "项目符号列表", tag: "UL" },
    { label: "编号列表", tag: "OL" },
    { dataType: "taskList", label: "任务列表", tag: "UL" },
    { label: "引用", tag: "BLOCKQUOTE" },
    { label: "代码块", tag: "PRE" },
  ] as const;

  test("转换为 lists the table's conversion commands and each row converts the named block", async ({
    page,
  }) => {
    await open(page);

    for (const [index, conversion] of CONVERSIONS.entries()) {
      await clearDocument(page);

      // Wait for the clear to be the document the next keystroke lands in, then
      // reach the body with the keyboard rather than with a press: this case is
      // about the conversion rows, and the press into an empty paragraph after 清空
      // is held by its own case (#241). The body's own text is the signal — the
      // old one still has the previous row's words in it.
      await expect(bodyParagraph(page)).toHaveText("");
      await titleBlock(page).click();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.type(`第 ${index + 1} 段。`);

      // 正文 is the one row that changes nothing on a paragraph, so that case
      // starts from a heading; the rest convert a paragraph.
      if (conversion.label === "正文") await page.keyboard.press("Control+Alt+2");

      // The caret is in the title from here on; the handle names the body because
      // the pointer is hovered over it.
      await titleBlock(page).click();
      await documentBlocks(page).nth(1).hover();
      await openBlockConvertMenu(page);

      if (index === 0) {
        // The row opens a second named menu: seven rows in 块操作 (the six actions
        // and 转换为), twelve in 转换为, in the command table's order. The parent
        // stays open under it.
        await expect(blockMenu(page)).toBeVisible();
        await expect(blockMenuItem(page, "转换为")).toHaveAttribute("aria-expanded", "true");
        await expect(blockConvertMenu(page).getByRole("menuitem")).toHaveText(CONVERSION_LABELS);
      }

      const target = documentBlocks(page).nth(1);
      await pressAt(page, blockConvertItem(page, conversion.label));

      await expect(target, conversion.label).toHaveJSProperty("tagName", conversion.tag);
      if ("dataType" in conversion) {
        await expect(target, conversion.label).toHaveAttribute("data-type", conversion.dataType);
      }
      await expect(blockMenu(page), conversion.label).toHaveCount(0);
      await expect(blockConvertMenu(page), conversion.label).toHaveCount(0);
      await expect(editor(page), conversion.label).toBeFocused();
      await expect(titleBlock(page)).toHaveJSProperty("tagName", "H1");
    }
  });

  test("the arrow keys and Tab reach 转换为, and Escape closes only the submenu", async ({
    page,
  }) => {
    await open(page);
    await writeInBody(page, "一段。");
    await page.keyboard.press("Enter");
    await page.keyboard.type("二段。");
    await titleBlock(page).click();
    await documentBlocks(page).nth(1).hover();

    // A real Tab walk: the handle is in the tab order, Enter opens 块操作, and Tab
    // walks the root rows to 转换为. The handle names the first body block,
    // which is neither the first nor the last block, so 下移 is enabled and the
    // root menu has all seven rows (#236 added the block's own three actions).
    await blockHandle(page).focus();
    await page.keyboard.press("Enter");
    await expect(blockMenu(page)).toBeVisible();
    await expect(blockMenuItem(page, "上移")).toBeFocused();

    const convertFocused = (): Promise<boolean> =>
      blockMenuItem(page, "转换为").evaluate((element) => element === document.activeElement);

    let steps = 0;
    while (steps < 10 && !(await convertFocused())) {
      await page.keyboard.press("Tab");
      steps += 1;
    }
    expect(steps, "the number of Tab presses that reached 转换为").toBeLessThan(10);
    await expect(blockMenuItem(page, "转换为")).toBeFocused();

    // Enter opens the submenu and puts the keyboard in its first row.
    await page.keyboard.press("Enter");
    await expect(blockConvertMenu(page)).toBeVisible();
    await expect(blockMenuItem(page, "转换为")).toHaveAttribute("aria-expanded", "true");
    await expect(blockConvertItem(page, "正文")).toBeFocused();

    // ArrowDown moves through the rows; ArrowLeft leaves the submenu into the
    // parent, with the focus back on 转换为 and 块操作 still open.
    await page.keyboard.press("ArrowDown");
    await expect(blockConvertItem(page, "标题 1")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(blockConvertMenu(page)).toHaveCount(0);
    await expect(blockMenu(page)).toBeVisible();
    await expect(blockMenuItem(page, "转换为")).toBeFocused();

    // ArrowRight opens it again; Escape closes the submenu and leaves the parent
    // open, then a second Escape is the root's own close, back to the handle.
    await page.keyboard.press("ArrowRight");
    await expect(blockConvertItem(page, "正文")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(blockConvertMenu(page)).toHaveCount(0);
    await expect(blockMenu(page)).toBeVisible();
    await expect(blockMenuItem(page, "转换为")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(blockMenu(page)).toHaveCount(0);
    await expect(blockHandle(page)).toBeFocused();

    // The arrows reach 转换为 and Enter applies a row from the keyboard: the
    // caret is still in the title and the handle still names the body, so 标题 4
    // converts the body and the caret comes back to the canvas.
    await page.keyboard.press("Enter");
    await expect(blockMenuItem(page, "上移")).toBeFocused();
    for (let index = 0; index < 6; index += 1) await page.keyboard.press("ArrowDown");
    await expect(blockMenuItem(page, "转换为")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    for (let index = 0; index < 4; index += 1) await page.keyboard.press("ArrowDown");
    await expect(blockConvertItem(page, "标题 4")).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(blockMenu(page)).toHaveCount(0);
    await expect(blockConvertMenu(page)).toHaveCount(0);
    await expect(documentBlocks(page).nth(1)).toHaveJSProperty("tagName", "H4");
    await expect(documentBlocks(page).nth(0)).toHaveJSProperty("tagName", "H1");
    await expect(editor(page)).toBeFocused();
  });
});

test.describe("the conversion menu at 390px (#235)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  /*
   * A menu taller than the viewport is a menu that hides rows, which is why the
   * conversion list is a second menu rather than twelve flat rows. With both
   * open, every row of both is measurable inside the 390×844 viewport — the same
   * guard `pointAt` makes before it presses one. The last press proves the pointer
   * can land on a row at the bottom.
   *
   * Page width is not read here: `horizontal-overflow` in `apps/web/scripts/touch-targets.mjs`
   * owns that reading, and it opens these two menus before taking it.
   */
  test("every row of both menus is reachable", async ({ page }) => {
    await open(page);
    await writeInBody(page, "一段。");
    await titleBlock(page).click();
    await documentBlocks(page).nth(1).hover();
    await openBlockConvertMenu(page);
    await expect(blockMenu(page)).toBeVisible();
    await expect(blockConvertMenu(page)).toBeVisible();

    const rows = [
      ...(await blockMenu(page).getByRole("menuitem").all()),
      ...(await blockConvertMenu(page).getByRole("menuitem").all()),
    ];
    expect(rows, "both menus' rows are drawn while the submenu is open").toHaveLength(20);

    /*
     * Reachable, not all visible at once: the card caps itself to the space the
     * popover has and scrolls inside that cap, so a row near the bottom is reached
     * the same way `pointAt` reaches any control — by scrolling it into view
     * first. What this asserts is that the scroll can put each row inside the
     * viewport, which is what a coordinate press needs.
     */
    for (const row of rows) {
      const label = (await row.textContent())?.trim() ?? "";
      await row.scrollIntoViewIfNeeded();
      const box = await row.boundingBox();
      if (box === null) throw new Error(`${label} has no geometry at 390px`);

      expect(box.x, label).toBeGreaterThanOrEqual(0);
      expect(box.y, label).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, label).toBeLessThanOrEqual(390);
      expect(box.y + box.height, label).toBeLessThanOrEqual(844);
    }

    // The bottom row is pressed at its coordinates: reachable is a pointer claim,
    // not only a measurement.
    await pressAt(page, blockConvertItem(page, "代码块"));
    await expect(documentBlocks(page).nth(1)).toHaveJSProperty("tagName", "PRE");
    await expect(blockMenu(page)).toHaveCount(0);
  });
});

/**
 * One top-level node's outline name, from the draft's JSON as `unknown`.
 *
 * The stored record's `document` is deliberately not given a type by the page
 * object (an expectation derived from the code under test would agree with a
 * renamed field), so the walk reads the two fields it needs and answers an empty
 * name rather than throwing on a shape it does not recognise.
 */
function outlineOf(node: unknown): string {
  if (typeof node !== "object" || node === null || !("type" in node)) return "";
  if (typeof node.type !== "string") return "";
  if (node.type !== "heading") return node.type;

  const attrs =
    "attrs" in node && typeof node.attrs === "object" && node.attrs !== null ? node.attrs : null;
  const level = attrs !== null && "level" in attrs ? Number(attrs.level) : 1;

  return `h${Number.isInteger(level) ? level : 1}`;
}

/** The saved draft's top-level outline, as `h1,h2,paragraph`. */
async function storedOutline(page: Page): Promise<string> {
  const record = await storedDraft(page);
  const document = record?.document;
  const content =
    typeof document === "object" &&
    document !== null &&
    "content" in document &&
    Array.isArray(document.content)
      ? document.content
      : [];

  return content.map(outlineOf).join(",");
}

/**
 * The block menu's actions and the insert button (#236).
 *
 * 块操作 grew the block's own actions — 复制块, 拷贝文字, 清除格式 — and the two
 * rows a node type adds: 下载图片 on an image and 清空表格内容 on a table. 在上方
 * 插入 is the rail's second control: it opens the command table's own 插入内容
 * menu, and a construct chosen there lands above the block the handle names.
 *
 * Every press is at a coordinate, as the rest of this page's controls are, and
 * every row acts on the block the handle names rather than on the caret's: the
 * caret is deliberately put in another block in these cases, because that is what
 * tells the two apart. The geometry of the pair — both controls 44×44, clear of
 * the block's text, inside the viewport — is the hit-area Instrument's
 * `block-handle-clearance`, not this file's.
 */
test.describe("the block menu's actions and 在上方插入 (#236)", () => {
  /*
   * 拷贝文字's success is invisible, so one case reads the clipboard back through
   * the browser's own API. The permission is the browser's, granted per context:
   * without it `readText` rejects and the case would prove nothing about the page.
   */
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("复制块 duplicates the named block after itself, and one 撤销 removes it", async ({
    page,
  }) => {
    await open(page);
    await writeInTitle(page, "第一块");
    await writeInBody(page, "第二块");
    await page.keyboard.press("Enter");
    await page.keyboard.type("第三块");

    // 第二块 gets a node type and a mark the copy has to carry too, so the
    // duplicate is compared by what it is rather than by its words alone.
    await bodyParagraph(page).click();
    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+End");
    await pressAt(page, selectionControl(page, "加粗"));
    await page.keyboard.press("Control+Alt+2");
    await expect(documentBlocks(page).nth(1)).toHaveJSProperty("tagName", "H2");

    // The caret is put in the title, and the pointer names 第二块: the row has to
    // act on the named block, not on the caret's.
    await titleBlock(page).click();
    await documentBlocks(page).nth(1).hover();
    await pressBlockMenuItem(page, "复制块");

    await expect.poll(() => blockTexts(page)).toEqual(["第一块", "第二块", "第二块", "第三块"]);
    for (const index of [1, 2]) {
      await expect(documentBlocks(page).nth(index), "the copy's node type").toHaveJSProperty(
        "tagName",
        "H2",
      );
      await expect(
        documentBlocks(page).nth(index).locator("strong"),
        "the copy's marks",
      ).toHaveText("第二块");
    }

    // One 撤销, and only the duplicate goes.
    await pressAt(page, toolbarControl(page, "撤销"));
    await expect.poll(() => blockTexts(page)).toEqual(["第一块", "第二块", "第三块"]);
  });

  test("拷贝文字 writes the named block's words, and a refusal is painted", async ({ page }) => {
    await writeThreeBlocks(page);

    await documentBlocks(page).nth(1).hover();
    await pressBlockMenuItem(page, "拷贝文字");

    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("第二块");
    await expect(refusalNotice(page)).toHaveCount(0);

    /*
     * The browser refuses the write: the sentence goes on the line an image
     * refusal already uses, and the document is untouched. `writeText` is replaced
     * on the clipboard object the page holds, which is the same seam the refused
     * draft write uses.
     */
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, "writeText", {
        configurable: true,
        value: () => Promise.reject(new DOMException("denied", "NotAllowedError")),
      });
    });

    await documentBlocks(page).nth(1).hover();
    await pressBlockMenuItem(page, "拷贝文字");

    await expect(refusalNotice(page)).toHaveText("浏览器拒绝了剪贴板写入，请手动选中文字复制。");
    await expect.poll(() => blockTexts(page)).toEqual(["第一块", "第二块", "第三块"]);
  });

  test("拷贝文字 is disabled on a block with no words, and says why", async ({ page }) => {
    await open(page);
    await clearDocument(page);
    await expect(bodyParagraph(page)).toHaveText("");

    // The title block is empty after 清空: it is the block the handle names.
    await titleBlock(page).hover();
    await pressAt(page, blockHandle(page));

    const row = blockMenuItem(page, "拷贝文字");
    await expect(row).toBeDisabled();
    await expect(row).toHaveAttribute("title", "这个块没有文字可复制。");

    const describedBy = await row.getAttribute("aria-describedby");
    expect(describedBy, "a disabled row carries the reason a screen reader reads").not.toBeNull();
    await expect(page.locator(`[id="${describedBy}"]`)).toHaveText("这个块没有文字可复制。");
  });

  test("清除格式 turns a styled block plain, and one 撤销 restores the type and the marks", async ({
    page,
  }) => {
    await open(page);
    await writeInTitle(page, "第一块");
    await writeInBody(page, "第二块");
    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+End");
    await pressAt(page, selectionControl(page, "加粗"));
    await page.keyboard.press("Control+Alt+2");
    await expect(documentBlocks(page).nth(1)).toHaveJSProperty("tagName", "H2");

    await titleBlock(page).click();
    await documentBlocks(page).nth(1).hover();
    await pressBlockMenuItem(page, "清除格式");

    const target = documentBlocks(page).nth(1);
    await expect(target).toHaveJSProperty("tagName", "P");
    await expect(target.locator("strong")).toHaveCount(0);
    await expect(documentBlocks(page).nth(0)).toHaveJSProperty("tagName", "H1");

    // One 撤销 restores the node type and the marks together.
    await pressAt(page, toolbarControl(page, "撤销"));
    await expect(target).toHaveJSProperty("tagName", "H2");
    await expect(target.locator("strong")).toHaveText("第二块");
  });

  test("下载图片 writes a stored picture's bytes and a data image's own bytes", async ({
    page,
  }) => {
    await open(page);
    await writeInTitle(page, "图片下载");
    await writeInBody(page, "一段正文。");

    // The row is the image type's own, and a stored picture carries it too.
    await insertImageFromToolbar(page, pngFile("照片.png"));
    await expect(imagesInCanvas(page)).toHaveCount(1);
    await imagesInCanvas(page).first().hover();
    await pressAt(page, blockHandle(page));
    await expect(blockMenuItem(page, "清空表格内容")).toHaveCount(0);
    await expect(blockMenuItem(page, "下载图片")).toBeVisible();

    /*
     * A stored picture's bytes come through the read route (#278), so this
     * download is the same GET the page drew the picture with: the file it writes
     * is the bytes the route serves, not a `data:` URL and not the file the
     * visitor chose. The filename carries the type the route answered, because
     * normalisation may have re-encoded the picture.
     */
    const [storedDownload] = await Promise.all([
      page.waitForEvent("download"),
      pressAt(page, blockMenuItem(page, "下载图片")),
    ]);
    const storedPath = await storedDownload.path();
    if (storedPath === null) throw new Error("the stored image download produced no file to read");
    const storedBytes = await readFile(storedPath);
    const storedSrc = await imagesInCanvas(page).first().getAttribute("src");
    expect(storedSrc).toMatch(/^\/api\/images\//);
    const served = await page.request.get(new URL(storedSrc ?? "", page.url()).toString());
    expect(served.ok(), "the read route serves the picture the document holds").toBe(true);
    expect(storedBytes.equals(await served.body()), "the file is the route's bytes").toBe(true);
    const storedType = (served.headers()["content-type"] ?? "").split(";")[0] ?? "";
    const storedExtension = storedType === "image/png" ? "png" : "webp";
    expect(storedDownload.suggestedFilename()).toBe(`照片-${todayStamp()}.${storedExtension}`);

    /*
     * The same row on a picture a document imported: a `data:` source is what a
     * saved document written before #270 carries (#270's decision 15), and the
     * download decodes it rather than fetching it. The two sources are one path
     * with one answer, which is why both are asserted in one case.
     */
    const fixture = ["# 图片下载", "", `![照片](${PNG_DATA_URL})`].join("\n");
    await importFromFileMenu(page, fileOf("下载.md", "text/markdown", fixture));
    await expect(importDialog(page)).toBeVisible();
    await answerImportDialog(page, "替换");
    await expect(imagesInCanvas(page)).toHaveCount(1);
    await expect(imagesInCanvas(page).first()).toHaveAttribute("alt", "照片");

    await imagesInCanvas(page).first().hover();
    await pressAt(page, blockHandle(page));

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      pressAt(page, blockMenuItem(page, "下载图片")),
    ]);

    const path = await download.path();
    if (path === null) throw new Error("the image download produced no file to read");
    const bytes = await readFile(path);
    const src = await imagesInCanvas(page).first().getAttribute("src");
    expect(src, "the node's own source is a data URL").toMatch(/^data:image\/png;base64,/);
    const payload = (src ?? "").split(",")[1] ?? "";
    expect(bytes.equals(Buffer.from(payload, "base64")), "the file is the node's bytes").toBe(true);
    expect(download.suggestedFilename()).toBe(`照片-${todayStamp()}.png`);

    // A block with no node row carries neither type-specific row.
    await titleBlock(page).click();
    await pressAt(page, blockHandle(page));
    await expect(blockMenuItem(page, "下载图片")).toHaveCount(0);
    await expect(blockMenuItem(page, "清空表格内容")).toHaveCount(0);
  });

  test("清空表格内容 empties every cell, keeps the frame, and one 撤销 restores it", async ({
    page,
  }) => {
    await open(page);
    await writeInTitle(page, "表格清空");
    await insertDefaultTable(page);

    const table = canvas(page).locator("table");
    await expect(table).toHaveCount(1);

    const cells = table.locator("th, td");
    await cells.nth(0).click();
    await page.keyboard.type("甲");
    await page.keyboard.press("Tab");
    await page.keyboard.type("乙");
    await expect.poll(() => cells.nth(0).textContent()).toBe("甲");

    await titleBlock(page).click();
    await table.hover();
    await pressAt(page, blockHandle(page));
    // The node's own row is the one its type adds: a table has no 下载图片.
    await expect(blockMenuItem(page, "下载图片")).toHaveCount(0);
    await pressAt(page, blockMenuItem(page, "清空表格内容"));

    await expect
      .poll(() => cells.evaluateAll((all) => all.map((cell) => cell.textContent ?? "")))
      .toEqual(["", "", "", "", "", "", "", "", ""]);
    await expect(table.locator("tr")).toHaveCount(3);
    await expect(table.locator("tr").first().locator("th")).toHaveCount(3);

    // One 撤销 brings every cell's contents back together.
    await pressAt(page, toolbarControl(page, "撤销"));
    await expect
      .poll(() => cells.evaluateAll((all) => all.map((cell) => cell.textContent ?? "")))
      .toContain("甲");
  });

  test("在上方插入 opens 插入内容 and the chosen construct lands above the named block", async ({
    page,
  }) => {
    await writeThreeBlocks(page);

    const plus = insertAbove(page);
    await expect(plus).toHaveAttribute("aria-haspopup", "menu");
    await expect(plus).toHaveAttribute("aria-expanded", "false");
    await expect(plus).toHaveClass(/touch-target/);

    // The caret stays in 第三块; the pointer names 第二块.
    await documentBlocks(page).nth(1).hover();
    await openInsertAboveMenu(page);

    await expect(insertAboveMenu(page)).toBeVisible();
    await expect(insertAbove(page)).toHaveAttribute("aria-expanded", "true");
    // The same rows `/` opens: the command table's block commands, not a second list.
    await expect(insertAboveMenu(page).getByRole("menuitem")).toHaveCount(15);
    // And the same two labelled groups, because it is the same component (#248).
    await expect(insertAboveGroup(page, "转换为").getByRole("menuitem")).toHaveCount(12);
    await expect(insertAboveGroup(page, "插入").getByRole("menuitem")).toHaveCount(3);

    await pressAt(page, insertAboveItem(page, "标题 2"));
    await expect(insertAboveMenu(page)).toHaveCount(0);

    await expect(documentBlocks(page)).toHaveCount(4);
    await expect(documentBlocks(page).nth(0)).toHaveJSProperty("tagName", "H1");
    await expect(
      documentBlocks(page).nth(1),
      "the construct above the named block",
    ).toHaveJSProperty("tagName", "H2");
    await expect(documentBlocks(page).nth(2), "the named block stays where it was").toHaveText(
      "第二块",
    );

    // The insert is a document change, so the draft records it: the outline the
    // store holds is h1 then the new h2, read after the debounce has closed.
    await expect.poll(() => storedOutline(page)).toBe("h1,h2,paragraph,paragraph");
  });

  test("the insert menu answers the arrow keys and Enter, as the slash menu does", async ({
    page,
  }) => {
    await writeThreeBlocks(page);
    await documentBlocks(page).nth(1).hover();
    await openInsertAboveMenu(page);
    await expect(insertAboveMenu(page)).toBeVisible();

    // The menu is the slash menu's own component: its first row takes the focus,
    // the arrows move the highlight (not the focus, which stays in the list), and
    // Enter applies the highlighted row.
    await expect(insertAboveItem(page, "正文")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(insertAboveItem(page, "标题 2")).toHaveAttribute("aria-current", "true");

    await page.keyboard.press("Enter");
    await expect(insertAboveMenu(page)).toHaveCount(0);
    await expect(documentBlocks(page).nth(1)).toHaveJSProperty("tagName", "H2");
    await expect(documentBlocks(page).nth(2)).toHaveText("第二块");

    /*
     * The other half of the key map (#300, #298's Out of Scope): only the `/` path
     * tells the shared component to answer Tab, so here the key is the browser's.
     * The focus leaves the menu and Radix's own focus-outside rule dismisses the
     * popover — the close is that dismissal, not an apply. The document is exactly
     * as it was, which is what an unconsumed key means.
     */
    await documentBlocks(page).nth(2).hover();
    await openInsertAboveMenu(page);
    await expect(insertAboveMenu(page)).toBeVisible();
    const before = await blockTexts(page);

    await page.keyboard.press("Tab");
    await expect(insertAboveMenu(page)).toHaveCount(0);
    expect(await blockTexts(page), "Tab applied nothing here").toEqual(before);
    await expect(documentBlocks(page)).toHaveCount(4);
  });

  test("dismissing 在上方插入 changes nothing", async ({ page }) => {
    await writeThreeBlocks(page);
    await documentBlocks(page).nth(1).hover();

    const before = await blockTexts(page);
    const types = await documentBlocks(page).evaluateAll((blocks) =>
      blocks.map((block) => block.tagName),
    );

    await openInsertAboveMenu(page);
    await expect(insertAboveMenu(page)).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(insertAboveMenu(page)).toHaveCount(0);

    // The focus is the state transition: Radix hands it back to the button on the
    // frame after the popover unmounts, and waiting for the absence would press
    // into a different document state than the one this asserts.
    await expect(insertAbove(page)).toBeFocused();

    await expect.poll(() => blockTexts(page)).toEqual(before);
    await expect(documentBlocks(page)).toHaveCount(3);
    expect(
      await documentBlocks(page).evaluateAll((blocks) => blocks.map((block) => block.tagName)),
      "no block was inserted and none was retyped",
    ).toEqual(types);
    expect(await editor(page).textContent(), "no stray slash was written").not.toContain("/");
  });

  /*
   * 图片 is the one row of 插入内容 whose construct arrives in two steps: the row
   * opens the picker, and the file is what lands (#242). So the row itself must
   * write nothing — a dismissal is a dismissal, as it is for every other row — and
   * the document the visitor had before the press is the document left after it.
   *
   * The draft is read as well as the blocks: a case that counted blocks would pass
   * while a save had already written the paragraph that was taken back. The record
   * is settled before the press (`已保存到本机`), so the same record afterwards is
   * the proof that the row produced no change at all.
   */
  test("dismissing the picker 在上方插入's 图片 opens changes nothing", async ({ page }) => {
    await writeThreeBlocks(page);
    await expect(saveStatus(page)).toHaveText("未保存");
    await expect(saveStatus(page)).toHaveText("已保存到本机");
    const stored = await storedDraft(page);
    expect(stored, "the three blocks were written before the press").not.toBeNull();

    const texts = await blockTexts(page);
    const types = await documentBlocks(page).evaluateAll((blocks) =>
      blocks.map((block) => block.tagName),
    );

    // The caret stays in 第三块 and the pointer names 第二块, so the row has a named
    // block it could have written above.
    await documentBlocks(page).nth(1).hover();
    await dismissImagePicker(await requestImageFromInsertAbove(page));

    /*
     * The state that follows the dismissal is the *canvas* holding the focus, read
     * after the layer is gone: the row leaves the caret where the visitor had it
     * instead of dropping the focus onto `<body>` with the row that unmounted.
     */
    await expect(insertAboveMenu(page)).toHaveCount(0);
    await expect(editor(page)).toBeFocused();

    await expect(documentBlocks(page)).toHaveCount(3);
    expect(
      await documentBlocks(page).evaluateAll((blocks) => blocks.map((block) => block.tagName)),
      "no block was inserted and none was retyped",
    ).toEqual(types);
    expect(await blockTexts(page)).toEqual(texts);
    expect(await editor(page).textContent(), "no stray slash was written").not.toContain("/");

    // The draft is the same record: the same timestamp (nothing was written) and the
    // same document. This is the half a block count cannot see.
    const after = await storedDraft(page);
    expect(after?.savedAt, "the dismissal wrote no draft").toBe(stored?.savedAt);
    expect(after?.document).toEqual(stored?.document);
  });

  /*
   * The same press, answered: the image is the block *above* the named one, because
   * that is what 在上方插入 means — and the draft keeps it, which is what makes the
   * image part of the document rather than a decoration of the canvas.
   */
  test("a file chosen after the same press lands above the named block and the draft saves it", async ({
    page,
  }) => {
    await writeThreeBlocks(page);

    await documentBlocks(page).nth(1).hover();
    await (await requestImageFromInsertAbove(page)).setFiles(pngFile("照片.png"));

    // The image is a block of the document, so it is one entry of the same list:
    // above 第二块, and neither 第二块 nor 第三块 moved.
    await expect(documentBlocks(page)).toHaveCount(4);
    await expect(documentBlocks(page).nth(0)).toHaveJSProperty("tagName", "H1");
    await expect(documentBlocks(page).nth(1), "the image above the named block").toHaveJSProperty(
      "tagName",
      "IMG",
    );
    await expect(documentBlocks(page).nth(2), "the named block stays where it was").toHaveText(
      "第二块",
    );
    await expect(documentBlocks(page).nth(3)).toHaveText("第三块");

    // The node's own attributes are the file's name and the path the route stored
    // it under; the bytes are no longer the document's (#270).
    const image = imagesInCanvas(page);
    await expect(image).toHaveCount(1);
    await expect(image).toHaveAttribute("alt", "照片");
    expect(await image.getAttribute("src"), "the picture is the stored one").toMatch(
      /^\/api\/images\//,
    );

    // The draft saves it: the outline is the image where it landed, and the record
    // carries the node's own width — a rewrite that dropped the attributes would
    // still satisfy a block count.
    await expect.poll(() => storedOutline(page)).toBe("h1,image,paragraph,paragraph");
    expect(JSON.stringify((await storedDraft(page))?.document)).toContain('"width":100');
  });

  /*
   * The toolbar's own 插入图片 is a different request, with no block in it (#242).
   * The caret is still where 第三块 left it, so the file the toolbar returns belongs
   * after that paragraph — where every toolbar insert goes — and not above the block
   * the dismissed row named, which is what a position remembered too long produces.
   * The two answers are three blocks apart.
   */
  test("a dismissal does not leave the next image with the named block's position", async ({
    page,
  }) => {
    await writeThreeBlocks(page);

    await documentBlocks(page).nth(1).hover();
    await dismissImagePicker(await requestImageFromInsertAbove(page));
    await expect(insertAboveMenu(page)).toHaveCount(0);

    // The dismissal did not move the caret: it is still at the end of 第三块.
    expect(await caretBlock(page)).toEqual({ index: 2, tag: "P", text: "第三块" });

    await insertImageFromToolbar(page, pngFile("工具.png"));

    // The image lands after the last paragraph, and StarterKit's `TrailingNode`
    // puts the empty block back after it: an insert at the caret.
    await expect(documentBlocks(page)).toHaveCount(5);
    await expect(documentBlocks(page).nth(1), "the named block was not displaced").toHaveText(
      "第二块",
    );
    await expect(documentBlocks(page).nth(2)).toHaveText("第三块");
    await expect(
      documentBlocks(page).nth(3),
      "the toolbar's image is at the caret",
    ).toHaveJSProperty("tagName", "IMG");
    await expect(imagesInCanvas(page)).toHaveAttribute("alt", "工具");
  });

  /*
   * A dismissal spends the destination it was asked for (#242). The hidden input
   * can also be opened on its own — a keyboard reaches it and Enter opens the
   * picker — and a file chosen that way is not the answer to a row that named a
   * block before the dismissal: it belongs at the caret, as every file the input
   * produces without a request does. The dismissal is the browser's own `cancel`
   * (the event the case above dispatches); without it the position would outlive
   * the dialog it was asked for.
   */
  test("a dismissal spends the destination, so a file picked from the input itself lands at the caret", async ({
    page,
  }) => {
    await writeThreeBlocks(page);

    await documentBlocks(page).nth(1).hover();
    const chooser = await requestImageFromInsertAbove(page);
    await dismissImagePicker(chooser);
    await expect(insertAboveMenu(page)).toHaveCount(0);

    // The caret is still in 第三块, at its end, and 第二块's own position is still
    // the destination the row asked for: nothing spent it but the dismissal.
    expect(await caretBlock(page)).toEqual({ index: 2, tag: "P", text: "第三块" });

    const again = page.waitForEvent("filechooser");
    await chooser.element().press("Enter");
    await (await again).setFiles(pngFile("键盘.png"));

    await expect(documentBlocks(page)).toHaveCount(5);
    await expect(
      documentBlocks(page).nth(1),
      "the dismissed row's block is not the target",
    ).toHaveText("第二块");
    await expect(documentBlocks(page).nth(3), "the image landed at the caret").toHaveJSProperty(
      "tagName",
      "IMG",
    );
    await expect(imagesInCanvas(page)).toHaveAttribute("alt", "键盘");
  });
});

/**
 * Put the pointer in the code block's upper half.
 *
 * `hover()` aims at an element's centre, and the handle names a block by the
 * midpoints the drop boundary uses: the centre of a one-line `pre`, measured with
 * its padding, can fall a pixel below the block's own midpoint and name the empty
 * paragraph after it. The upper edge is unambiguously this block.
 */
async function hoverCodeBlock(page: Page): Promise<void> {
  await canvas(page)
    .locator("pre")
    .hover({ position: { x: 8, y: 4 } });
}

/**
 * A code block's language (#237).
 *
 * The document has carried `language` since the export slice: both writers write it
 * — the Markdown fence's info string and the HTML `class="language-…"` — and both
 * readers read it, but a block typed on the canvas could never gain one. 代码语言 is
 * the row that adds the surface: one label, one input prefilled from the node's own
 * attribute, one 应用, and the empty string as the legal "no language". No list of
 * languages, no detector and no highlighting, and neither writer's format changes.
 *
 * The row names the value in force (`代码语言：ts`, or 代码语言：无), so the gate reads
 * its words before the field and after the round trip. Every press is at a
 * coordinate, as the rest of the page's controls are; the field is focused by a
 * press too, because setting a language is a pointer gesture before it is a form.
 */
test.describe("a code block's language (#237)", () => {
  test("代码语言 sets a language both exports carry, and the HTML imports again", async ({
    page,
  }) => {
    await open(page);
    await writeInTitle(page, "代码语言");
    await writeInBody(page, "const answer = 42;");

    // A paragraph's menu carries no language row. Converting the paragraph is what
    // adds it, and the plan decides that from the node the handle names.
    await bodyParagraph(page).hover();
    await pressAt(page, blockHandle(page));
    await expect(codeLanguageRow(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(blockHandle(page)).toBeFocused();

    // 代码块 is a slash command since #251: the caret goes to the paragraph's start
    // (a line start, which the trigger accepts), the trigger is typed and the row
    // pressed.
    await bodyParagraph(page).click();
    await page.keyboard.press("Home");
    await applySlashCommand(page, "代码块");
    await expect(canvas(page).locator("pre code")).toHaveText("const answer = 42;");

    // The row reads the node's own attribute; a block typed on the canvas has none.
    await pressAt(page, blockHandle(page));
    await expect(codeLanguageRow(page)).toHaveText("代码语言：无");

    // The field opens prefilled from that value — empty here because there is none
    // — and 应用 is pressed where it is drawn.
    await pressAt(page, codeLanguageRow(page));
    await expect(codeLanguageField(page)).toHaveValue("");
    await pressAt(page, codeLanguageField(page));
    await page.keyboard.type("  ts  ");
    await pressAt(page, page.getByRole("button", { name: "应用", exact: true }));

    // The value is document content, stored trimmed: the field's surrounding space
    // is not part of the language.
    await expect(saveStatus(page)).toHaveText("未保存");
    await expect(saveStatus(page)).toHaveText("已保存到本机");
    expect(JSON.stringify((await storedDraft(page))?.document)).toContain('"language":"ts"');

    // 应用 closes the form and the menu it was opened from: the commit is done.
    await expect(codeLanguageField(page)).toHaveCount(0);
    await expect(blockMenu(page)).toHaveCount(0);
    // The form has no close hand-back of its own; `setBlockLanguage` put the focus
    // in the canvas before the menus unmounted, and this is the rule's proof.
    await expect(editor(page)).toBeFocused();

    // A reload keeps it and the row names it, because the draft is the document.
    await page.reload();
    await expect(canvas(page).locator("pre code")).toHaveText("const answer = 42;");
    await hoverCodeBlock(page);
    await pressAt(page, blockHandle(page));
    await expect(codeLanguageRow(page)).toHaveText("代码语言：ts");
    await page.keyboard.press("Escape");
    await expect(blockHandle(page)).toBeFocused();

    // Both writers carry it, each in the form it already had: the fence's info
    // string and the `language-…` class.
    const markdown = await readDownload(await downloadFromFileMenu(page, "导出 Markdown"));
    expect(markdown).toContain("```ts\nconst answer = 42;\n```");

    const standalone = await readDownload(await downloadFromFileMenu(page, "导出 HTML"));
    expect(standalone).toContain('<pre><code class="language-ts">const answer = 42;</code></pre>');

    // The HTML file imports back with the language on the same block, through the
    // sanitiser the import slice already wrote.
    await clearDocument(page);
    await importFromFileMenu(page, fileOf("代码语言.html", "text/html", standalone));
    await expect(canvas(page).locator("pre code")).toHaveText("const answer = 42;");
    await hoverCodeBlock(page);
    await pressAt(page, blockHandle(page));
    await expect(codeLanguageRow(page)).toHaveText("代码语言：ts");
  });

  test("an empty field clears the language, and neither export carries one", async ({ page }) => {
    await open(page);
    await writeInTitle(page, "清空语言");
    await writeInBody(page, "const answer = 42;");
    await page.keyboard.press("Home");
    await applySlashCommand(page, "代码块");
    await expect(canvas(page).locator("pre code")).toHaveText("const answer = 42;");

    // Set one through the row first, so 应用 has something to remove.
    await openCodeLanguageForm(page);
    await codeLanguageField(page).fill("ts");
    await pressAt(page, page.getByRole("button", { name: "应用", exact: true }));
    await expect(saveStatus(page)).toHaveText("未保存");
    await expect(saveStatus(page)).toHaveText("已保存到本机");

    // Reopening is an edit, not a reset: the field holds what the node says now.
    await openCodeLanguageForm(page);
    await expect(codeLanguageField(page)).toHaveValue("ts");
    await codeLanguageField(page).fill("");
    await pressAt(page, page.getByRole("button", { name: "应用", exact: true }));
    await expect(saveStatus(page)).toHaveText("未保存");
    await expect(saveStatus(page)).toHaveText("已保存到本机");

    // The empty submit closed the form and the menu, as the filled one does.
    await expect(codeLanguageField(page)).toHaveCount(0);
    await expect(blockMenu(page)).toHaveCount(0);

    // The cleared attribute is absent rather than empty: the fence has no info
    // string and the code element no class, not `class=""` and not ` ``` `.
    await page.reload();
    await expect(canvas(page).locator("pre code")).toHaveText("const answer = 42;");
    await hoverCodeBlock(page);
    await pressAt(page, blockHandle(page));
    await expect(codeLanguageRow(page)).toHaveText("代码语言：无");
    await page.keyboard.press("Escape");
    await expect(blockHandle(page)).toBeFocused();

    const markdown = await readDownload(await downloadFromFileMenu(page, "导出 Markdown"));
    expect(markdown).toContain("```\nconst answer = 42;\n```");
    expect(markdown).not.toContain("```ts");
    expect(markdown).not.toContain("``` ");

    const standalone = await readDownload(await downloadFromFileMenu(page, "导出 HTML"));
    expect(standalone).toContain("<pre><code>const answer = 42;</code></pre>");
    expect(standalone).not.toContain('class="language-');
  });

  test("代码语言 is absent on the nodes that are not code blocks", async ({ page }) => {
    await open(page);
    await writeInTitle(page, "没有语言");
    await writeInBody(page, "一段正文。");

    await bodyParagraph(page).hover();
    await pressAt(page, blockHandle(page));
    await expect(blockMenu(page)).toBeVisible();
    await expect(codeLanguageRow(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(blockHandle(page)).toBeFocused();

    // An image carries the row its own type adds, and not this one.
    await insertImageFromToolbar(page, pngFile("照片.png"));
    await imagesInCanvas(page).first().hover();
    await pressAt(page, blockHandle(page));
    await expect(blockMenuItem(page, "下载图片")).toBeVisible();
    await expect(codeLanguageRow(page)).toHaveCount(0);
  });
});

/**
 * Park the pointer outside the page's content column, where no block is hovered.
 *
 * The handle names `hovered ?? caret`; the component clears the hover on the
 * content column's `pointerleave` (#229). A case about the caret has to take the
 * pointer off the column, or it would be proving the hover instead.
 */
async function parkPointerOffCanvas(page: Page): Promise<void> {
  await page.mouse.move(2, 2);
}

/**
 * Wait until the caller's caret has left the title block and 块手柄 names that block.
 *
 * Until #251 this read the row's 块类型 trigger: moving the caret from the heading
 * into a table cell, a code block or a list item changed that trigger's name, and
 * because the toolbar and the handle subscribe to the same editor transaction, the
 * changed name meant the handle's own render — and with it its placement — had
 * committed. The trigger left the row in #251, so the same state is read where it
 * now lives: the browser's selection names the block, and the handle is placed on
 * that block's top edge (`waitForHandleToNameCaret`). That is the state transition a
 * press at the handle's coordinates needs; where the handle is drawn is the
 * hit-area instrument's `block-handle-clearance`, not this file's.
 */
async function waitForCaretInBody(page: Page): Promise<void> {
  await expect.poll(async () => (await caretBlock(page))?.tag).not.toBe("H1");
  await waitForHandleToNameCaret(page);
}

/** The caret is back in the title block, which these cases move away from. */
async function expectTitleCaret(page: Page): Promise<void> {
  await expect.poll(async () => (await caretBlock(page))?.index).toBe(0);
}

/**
 * What the handle names inside a table, a code block and a nested list (#239).
 *
 * #229 established the contract for two sibling paragraphs: the handle names the
 * top-level block the caret is in, so 上移 / 下移 / 删除 act on that block and not on
 * a neighbour. The same contract was assumed — and never probed — for a caret
 * inside a construct that is not itself a top-level paragraph. These cases turn the
 * assumption into a claim, read through the menu: the type-specific row exists only
 * for the node the handle names (清空表格内容 on a table, 代码语言 on a code
 * block), so the row's presence is the menu's statement of which node was named.
 *
 * The caret is put into each construct from the heading with the pointer already
 * parked off the content column, so the handle cannot be following a hover — the
 * heading it came from carries 转换为 and neither node row, and a hover that named
 * it would fail on the row assertion rather than pass by accident.
 *
 * The nested-list answer is the open branch the V4 spec left: the plan function
 * names the **whole top-level list**, not the item. The case records it as a
 * claim — 删除 from an item two levels deep takes the nested item and its
 * top-level sibling away together, and one 撤销 restores the whole tree — and
 * `rules.md` says the same thing in one sentence.
 */
test.describe("what the handle names inside a table, a code block and a list (#239)", () => {
  /** The table document: a heading, a two-row table and a paragraph after it. */
  const TABLE_DOCUMENT = [
    "# 表格",
    "",
    "| 项目 | 数量 |",
    "| --- | --- |",
    "| 甲 | 1 |",
    "| 乙 | 2 |",
    "",
    "表后一段。",
    "",
  ].join("\n");

  /** Import the table document and wait for its three top-level blocks. */
  async function importTableDocument(page: Page): Promise<void> {
    await open(page);
    await importFromFileMenu(page, fileOf("表格.md", "text/markdown", TABLE_DOCUMENT));
    await expect.poll(() => blockTexts(page)).toEqual(["表格", "项目数量甲1乙2", "表后一段。"]);
  }

  test("a caret in a table cell names the table, and the table moves and deletes as one block", async ({
    page,
  }) => {
    await importTableDocument(page);

    // The caret starts in the heading, the pointer is parked off the content
    // column, and one ArrowDown moves the caret into the table's first cell. The
    // pointer never comes back to the canvas, so nothing but the caret can name the
    // block.
    await titleBlock(page).click();
    await expectTitleCaret(page);
    await parkPointerOffCanvas(page);
    await page.keyboard.press("ArrowDown");
    await waitForCaretInBody(page);

    const table = canvas(page).locator("table");
    await pressAt(page, blockHandle(page));
    // 清空表格内容 exists only for a table node, so this row is the menu's way of
    // naming the table: the heading the caret came from would carry 转换为 instead.
    await expect(blockMenuItem(page, "清空表格内容")).toBeVisible();

    // 上移 moves the whole table — every cell with it — above the heading, as one
    // block; the blocks around it keep their own text.
    await pressAt(page, blockMenuItem(page, "上移"));
    await expect.poll(() => blockTexts(page)).toEqual(["项目数量甲1乙2", "表格", "表后一段。"]);
    await expect(documentBlocks(page).nth(0).locator("table")).toHaveCount(1);
    await expect(documentBlocks(page).nth(1)).toHaveJSProperty("tagName", "H1");
    await expect(table.locator("td").first()).toHaveText("甲");

    // 下移 puts the whole table back below the heading.
    await pressAt(page, blockHandle(page));
    await pressAt(page, blockMenuItem(page, "下移"));
    await expect.poll(() => blockTexts(page)).toEqual(["表格", "项目数量甲1乙2", "表后一段。"]);
    await expect(documentBlocks(page).nth(0)).toHaveJSProperty("tagName", "H1");
    await expect(documentBlocks(page).nth(1).locator("table")).toHaveCount(1);

    // 删除 takes the table out in one transaction: the blocks around it stay, and
    // exactly one 撤销 brings the table back with its words.
    await pressAt(page, blockHandle(page));
    await pressAt(page, blockMenuItem(page, "删除"));
    await expect(canvas(page).locator("table")).toHaveCount(0);
    await expect(documentBlocks(page)).toHaveCount(2);
    await expect.poll(() => blockTexts(page)).toEqual(["表格", "表后一段。"]);

    await pressAt(page, toolbarControl(page, "撤销"));
    await expect(canvas(page).locator("table")).toHaveCount(1);
    await expect(documentBlocks(page)).toHaveCount(3);
    await expect(canvas(page).locator("table td").first()).toHaveText("甲");
  });

  test("a caret in a code block names it, and 删除 takes the fence and its words in one transaction", async ({
    page,
  }) => {
    await open(page);
    await writeInTitle(page, "代码");
    await writeInBody(page, "const answer = 42;");
    await page.keyboard.press("Home");
    await applySlashCommand(page, "代码块");
    await expect(canvas(page).locator("pre code")).toHaveText("const answer = 42;");

    // From the heading, with the pointer off the column, one ArrowDown puts the
    // caret in the fence.
    await titleBlock(page).click();
    await expectTitleCaret(page);
    await parkPointerOffCanvas(page);
    await page.keyboard.press("ArrowDown");
    await waitForHandleToNameCaret(page);

    await pressAt(page, blockHandle(page));
    // 代码语言 exists only for a code block: the row names the node and the value
    // in force, and a paragraph or a heading offers no such row.
    await expect(codeLanguageRow(page)).toHaveText("代码语言：无");

    await pressAt(page, blockMenuItem(page, "删除"));
    await expect(canvas(page).locator("pre")).toHaveCount(0);
    await expect(documentBlocks(page)).toHaveCount(2);
    await expect.poll(() => blockTexts(page)).toEqual(["代码", ""]);

    // One 撤销 restores the fence with its content, so the delete was one transaction.
    await pressAt(page, toolbarControl(page, "撤销"));
    await expect(canvas(page).locator("pre code")).toHaveText("const answer = 42;");
    await expect(documentBlocks(page)).toHaveCount(3);
  });

  test("a caret two levels deep in a list names the whole list, and one 撤销 restores it", async ({
    page,
  }) => {
    await open(page);
    await writeInTitle(page, "列表");
    await bodyParagraph(page).click();
    await applySlashCommand(page, "项目符号列表");

    /*
     * The command arrives through the slash menu since #251: the plugin deletes the
     * typed `/query`, runs the list command and focuses the editor. A character
     * typed in that gap could go to the trailing paragraph instead of the new item,
     * which is how this case failed once in CI (the list read `一项第二层第三项`
     * and the paragraph above held the missing `第`). The press has landed when the
     * caret is in the list's one item, so that is what this waits for before typing.
     */
    await expect.poll(() => caretBlock(page)).toEqual({ index: 1, tag: "UL", text: "" });
    await page.keyboard.type("第一项");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect.poll(() => caretBlock(page)).toEqual({ index: 1, tag: "UL", text: "第一项" });
    await page.keyboard.type("第二层");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Shift+Tab");
    /*
     * The un-nest is the state that changes the document's shape: before it the
     * nested list holds two items, after it only 第二层 is still nested and the new
     * item has moved out. Waiting for that count is the transition; typing on the
     * keystroke alone is the race above in another costume.
     */
    await expect(canvas(page).locator("ul ul li")).toHaveCount(1);
    await page.keyboard.type("第三项");
    await expect.poll(() => blockTexts(page)).toEqual(["列表", "第一项第二层第三项", ""]);

    /*
     * The caret comes from the heading with the pointer off the column. The first
     * ArrowDown lands in the list's first item; the second lands in the nested
     * item. Typing proves the depth by putting a character in that item's own text,
     * and Backspace takes it back out, so the document under test is unchanged.
     */
    await titleBlock(page).click();
    await expectTitleCaret(page);
    await parkPointerOffCanvas(page);
    await page.keyboard.press("ArrowDown");
    await waitForCaretInBody(page);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.type("X");
    await expect(canvas(page).locator("ul ul li")).toContainText("X");
    await page.keyboard.press("Backspace");
    await expect(canvas(page).locator("ul ul li")).toHaveText("第二层");

    await pressAt(page, blockHandle(page));
    // The plan the menu draws is the list's: a convertible construct with 转换为 and
    // no node row of its own.
    await expect(blockMenuItem(page, "转换为")).toBeVisible();
    await expect(blockMenuItem(page, "清空表格内容")).toHaveCount(0);
    await expect(blockMenuItem(page, "下载图片")).toHaveCount(0);
    await expect(codeLanguageRow(page)).toHaveCount(0);

    /*
     * The answer the ticket asks to record: the handle names the whole top-level
     * list, not the item the caret is in. 删除 therefore takes the nested item and
     * the top-level sibling away together — an item-scoped deletion would leave
     * 第三项 behind — and one 撤销 puts the whole tree back.
     */
    await pressAt(page, blockMenuItem(page, "删除"));
    await expect(canvas(page).locator("ul")).toHaveCount(0);
    await expect.poll(() => blockTexts(page)).toEqual(["列表", ""]);

    await pressAt(page, toolbarControl(page, "撤销"));
    await expect(canvas(page).locator("ul")).toHaveCount(2);
    await expect(canvas(page).locator("ul ul li")).toHaveText("第二层");
    await expect.poll(() => blockTexts(page)).toEqual(["列表", "第一项第二层第三项", ""]);
  });

  test("the type-specific row follows the named table, not the caret's heading", async ({
    page,
  }) => {
    await importTableDocument(page);

    // The caret is put in the heading, whose plan carries 转换为, and the pointer is
    // left over the table: this is the hover-one-block-while-the-caret-is-in-another
    // setup the #229 cases use, applied to a node that adds a row of its own.
    await titleBlock(page).click();
    await expectTitleCaret(page);
    await canvas(page).locator("table").hover();

    await pressAt(page, blockHandle(page));

    // The menu is exactly the six actions and the table's own row: no 转换为 from
    // the heading under the caret, no 对齐 (#249 — a table's type does not carry the
    // alignment attribute), and neither row the other node types add.
    await expect(blockMenu(page).getByRole("menuitem")).toHaveText([
      "上移",
      "下移",
      "删除",
      "复制块",
      "拷贝文字",
      "清除格式",
      "清空表格内容",
    ]);
    await expect(blockMenuItem(page, "下载图片")).toHaveCount(0);
    await expect(blockMenuItem(page, "对齐")).toHaveCount(0);
    await expect(codeLanguageRow(page)).toHaveCount(0);
    await expect(blockMenuItem(page, "转换为")).toHaveCount(0);
  });
});

test.describe("highlight and alignment (#230)", () => {
  /*
   * 高亮 is the sixth mark, and since #251 the selection toolbar is the only resting
   * surface that renders the mark group: the pinned row lost its formatting
   * commands, so the two-surface half of this case retired with it. The mark is a
   * mark — the fill is the site's token — so what this case reads is the element in
   * the canvas and the button's own `aria-pressed`, and then the same two facts
   * after a reload, because the mark is document content rather than a screen
   * effect.
   */
  test("高亮 toggles from the selection toolbar, and a reload keeps the mark", async ({ page }) => {
    await open(page);
    await writeInBody(page, "高亮这一段。");
    await selectBodyText(page);

    const floating = selectionControl(page, "高亮");
    await expect(floating).toHaveAttribute("aria-pressed", "false");

    await pressAt(page, floating);
    await expect(floating).toHaveAttribute("aria-pressed", "true");
    await expect(bodyParagraph(page).locator("mark")).toHaveText("高亮这一段。");

    await expect(saveStatus(page)).toHaveText("已保存到本机");
    await page.reload();
    await expect(editor(page)).toBeVisible();
    await expect(bodyParagraph(page).locator("mark")).toHaveText("高亮这一段。");
  });

  /*
   * 对齐's three rows (#230), on a paragraph and on every heading level (#234),
   * reached through the block handle since #249.
   *
   * The list's own no-`aria-current` assertion is part of the state claim: the value
   * in force is the one row that says it is current, and the block the handle names
   * is where it comes from — the caret is in the same block here, which is why a
   * caret-based reading would pass this half too. The loop over the six levels is the
   * ticket's "a paragraph and headings 1–6", read off each element's computed
   * alignment rather than off a class; the 撤销 step is the command's one transaction,
   * which the alignment trigger's popover already carried and the move did not change.
   */
  test("对齐 names the value in force, and sets it on a paragraph and on headings 1-6", async ({
    page,
  }) => {
    await open(page);
    await writeInBody(page, "对齐这一段。");

    const block = canvas(page)
      .locator("h1, h2, h3, h4, h5, h6, p")
      .filter({ hasText: "对齐这一段。" });

    // The handle names the block holding the caret, so the paragraph is where the
    // caret is put rather than where a text selection sits: the value 对齐 reads is
    // the block's own attribute, not the selection's.
    await block.click();
    await openBlockAlignMenu(page);
    await expect(blockAlignItem(page, "左")).toHaveAttribute("aria-current", "true");
    await expect(blockAlignItem(page, "居中")).not.toHaveAttribute("aria-current", "true");
    await expect(blockAlignItem(page, "右")).not.toHaveAttribute("aria-current", "true");

    await pressAt(page, blockAlignItem(page, "居中"));
    await expect(block).toHaveCSS("text-align", "center");

    // One 撤销 puts it back: the row ran `runCommandOnBlock`'s one chain, which is
    // one transaction, so the menu's row and the toolbar's undo are the same step.
    await pressAt(page, toolbarControl(page, "撤销"));
    expect(await block.getAttribute("style")).toBeNull();

    await openBlockAlignMenu(page);
    await pressAt(page, blockAlignItem(page, "居中"));
    await expect(block).toHaveCSS("text-align", "center");

    // Reopening names the value in force, and only it.
    await openBlockAlignMenu(page);
    await expect(blockAlignItem(page, "居中")).toHaveAttribute("aria-current", "true");
    await pressAt(page, blockAlignItem(page, "右"));
    await expect(block).toHaveCSS("text-align", "right");

    // 左 is the absence of the attribute, not a value the document stores.
    await openBlockAlignMenu(page);
    await pressAt(page, blockAlignItem(page, "左"));
    expect(await block.getAttribute("style")).toBeNull();

    for (const level of [1, 2, 3, 4, 5, 6] as const) {
      await block.click();

      // 左 before every level, so the 居中 press below is that level's own act:
      // converting a block copies the attributes it already had, and a heading that
      // arrived centered would make the press a no-op that still passes. Reading the
      // style back as absent is the other half — 左 is the absence of the attribute.
      await pressBlockAlignItem(page, "左");
      expect(await block.getAttribute("style"), `heading ${level} starts from 左`).toBeNull();

      // 标题 1–6 are made through the handle's 转换为 since #251: the row that used
      // to offer them in the toolbar is gone, and the conversion menu is where a
      // block's type is named and changed. The click re-places the pointer and the
      // caret on the block, so the handle names this block and no neighbour.
      await block.click();
      await openBlockConvertMenu(page);
      await pressAt(page, blockConvertItem(page, `标题 ${level}`));
      await expect(block).toHaveJSProperty("tagName", `H${level}`);

      await pressBlockAlignItem(page, "居中");

      await expect(block).toHaveJSProperty("tagName", `H${level}`);
      await expect(block).toHaveCSS("text-align", "center");
    }
  });

  /*
   * The block the handle names, not the block holding the caret (#249, proved since
   * #253's review).
   *
   * Every case above puts the caret and the pointer on the same block, so a reading
   * taken from the caret would pass them: the test says so itself, in the comment on
   * the first one. This case separates the two. The caret is in the first paragraph
   * and the pointer is over the second, and 对齐 has to change the second — the block
   * the handle names — while the first keeps no alignment at all. A menu that read
   * the caret would center the first paragraph and leave the second alone, which is
   * the exact inverse of what this asserts.
   */
  test("对齐 changes the block the handle names, not the block holding the caret", async ({
    page,
  }) => {
    await open(page);
    await writeInBody(page, "第一段，光标在这里。");
    await page.keyboard.press("Enter");
    await page.keyboard.type("第二段，手柄指这里。");

    const first = documentBlocks(page).nth(1);
    const second = documentBlocks(page).nth(2);
    await expect(first).toHaveText("第一段，光标在这里。");
    await expect(second).toHaveText("第二段，手柄指这里。");

    // The caret goes back to the first paragraph, then the pointer moves to the
    // second: the handle follows the pointer (`blockAtPointer`), and the wait is its
    // own position against the second block, so the presses below happen after the
    // render that moved it.
    await first.click();
    await second.hover();
    await waitForHandleToNameBlock(page, second);

    await openBlockAlignMenu(page);
    await pressAt(page, blockAlignItem(page, "居中"));

    await expect(second).toHaveCSS("text-align", "center");
    expect(await first.getAttribute("style"), "the caret's block was not touched").toBeNull();
  });

  /*
   * that reads the command table. The command table's `align` group carries a
   * `block` value outside the slash menu's set, and the 块类型 popover used to read
   * the same `block` group; #251 removed that popover with the row's formatting
   * commands, so the two surfaces left to prove the absence are the slash menu and
   * 转换为. What this case proves is the outcome each has to show: the slash menu is
   * the fifteen block commands, and 转换为 is the twelve conversion rows, with no
   * alignment offered by either.
   */
  test("alignment is offered by neither the slash menu nor 转换为", async ({ page }) => {
    await open(page);

    await bodyParagraph(page).click();
    await page.keyboard.type("/");
    await expect(slashMenu(page)).toBeVisible();
    await expect(slashMenuItems(page)).toHaveCount(15);

    const slashLabels = await slashMenuItems(page).evaluateAll((items) =>
      items.map((item) => (item.textContent ?? "").trim()),
    );
    expect(slashLabels).not.toContain("居中");
    expect(slashLabels).not.toContain("左");
    expect(slashLabels).not.toContain("右");

    await page.keyboard.press("Escape");

    // 转换为 is the third surface (#235): the command table's conversion rows, and
    // the same absence has to hold there, not only in the unit test.
    await bodyParagraph(page).click();
    await documentBlocks(page).nth(1).hover();
    await openBlockConvertMenu(page);
    await expect(blockConvertMenu(page)).toBeVisible();

    const convertLabels = await blockConvertMenu(page)
      .getByRole("menuitem")
      .evaluateAll((items) => items.map((item) => (item.textContent ?? "").trim()));
    expect(convertLabels).not.toContain("居中");
    expect(convertLabels).not.toContain("左");
    expect(convertLabels).not.toContain("右");

    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  });

  /*
   * The two exports, judged by their bytes (#230).
   *
   * The mark travels in both formats; the alignment travels in HTML and is the
   * documented degradation of Markdown, exactly as the image width is. The last
   * step imports the file the HTML export just wrote, so the round trip is proved
   * through the page's own import: the sanitiser kept `<mark>` and the canonical
   * style, and TipTap's parser read both back into the document.
   */
  test("the exports carry the mark, only the HTML carries alignment, and that file imports again", async ({
    page,
  }) => {
    await open(page);
    await writeInTitle(page, "格式导出");
    await writeInBody(page, "高亮居中。");

    await selectBodyText(page);
    await pressAt(page, selectionControl(page, "高亮"));
    await expect(bodyParagraph(page).locator("mark")).toHaveCount(1);

    await pressBlockAlignItem(page, "居中");
    await expect(bodyParagraph(page)).toHaveCSS("text-align", "center");

    const markdown = await readDownload(await downloadFromFileMenu(page, "导出 Markdown"));
    expect(markdown).toBe("# 格式导出\n\n<mark>高亮居中。</mark>\n");
    // Markdown has no block alignment: the words stay, the layout does not.
    expect(markdown).not.toContain("text-align");
    expect(markdown).not.toContain("style");

    const standalone = await readDownload(await downloadFromFileMenu(page, "导出 HTML"));
    expect(standalone).toContain('<p style="text-align: center"><mark>高亮居中。</mark></p>');
    expect(standalone).toContain("mark { background: #e9d391; color: #111111; }");

    await clearDocument(page);
    await importFromFileMenu(page, fileOf("格式导出.html", "text/html", standalone));

    await expect(canvas(page).locator("mark")).toHaveText("高亮居中。");
    await expect(canvas(page).locator("p").filter({ hasText: "高亮居中。" })).toHaveCSS(
      "text-align",
      "center",
    );
  });
});

/**
 * Headings 4–6, and alignment's widened scope (#234).
 *
 * The document could already hold every level — StarterKit's input rule types an
 * H4, both imports keep `h1`–`h6`, a draft is JSON — but only 正文 and 标题 1–3 were
 * named, so an H4 reported 正文 and an aligned one lost its layout in the HTML file.
 * The three rows and the one opening of alignment's scope are the whole fix; what a
 * browser can prove is that a typed `####` is named and current, and that an aligned
 * H4, H5 and H6 keep their alignment through the export and the import the page
 * itself performs.
 */
test.describe("headings 4-6 (#234)", () => {
  test("a heading the visitor typed as #### is named, and its row is the one in force", async ({
    page,
  }) => {
    await open(page);
    await bodyParagraph(page).click();
    await page.keyboard.type("#### 四级标题");

    // The input rule, not a command: the block exists before any row names it,
    // which is the state the ticket is about.
    const heading = canvas(page).locator("h4").filter({ hasText: "四级标题" });
    await expect(heading).toBeVisible();

    // The row in force is 转换为's, since #251 retired the 块类型 trigger: the menu
    // names the block the handle points at, so it is opened from the handle and its
    // `aria-current` is the state readout.
    await openBlockConvertMenu(page);

    // `aria-current` on the level in force, and on nothing else: the row set alone
    // would pass on a menu whose rows marked none of them.
    await expect(blockConvertItem(page, "标题 4")).toHaveAttribute("aria-current", "true");
    await expect(blockConvertItem(page, "正文")).not.toHaveAttribute("aria-current", "true");
    await expect(blockConvertItem(page, "标题 3")).not.toHaveAttribute("aria-current", "true");
  });

  test("an aligned H4, H5 and H6 keep their alignment in the HTML export and import again", async ({
    page,
  }) => {
    await open(page);
    await writeInTitle(page, "四级对齐");

    const headings = [
      { level: 4, word: "四级。" },
      { level: 5, word: "五级。" },
      { level: 6, word: "六级。" },
    ] as const;

    // Typed at the start of a paragraph, one per block, so the blocks under test are
    // the levels the input rule makes rather than three conversions of one block.
    await bodyParagraph(page).click();
    for (const heading of headings) {
      await page.keyboard.type(`${"#".repeat(heading.level)} ${heading.word}`);
      await page.keyboard.press("Enter");
    }

    for (const { level, word } of headings) {
      const heading = canvas(page)
        .locator(`h${String(level)}`)
        .filter({ hasText: word });
      await heading.click();
      await pressBlockAlignItem(page, "居中");
      await expect(heading).toHaveCSS("text-align", "center");
    }

    const markdown = await readDownload(await downloadFromFileMenu(page, "导出 Markdown"));

    // Markdown keeps the words and drops the layout, at every level: the six `#`
    // markers are the level, and there is no block-alignment syntax to write.
    for (const { level, word } of headings) {
      expect(markdown).toContain(`${"#".repeat(level)} ${word}`);
    }
    expect(markdown).not.toContain("text-align");

    const standalone = await readDownload(await downloadFromFileMenu(page, "导出 HTML"));

    // The style the canvas paints is the style the file carries: before #234 these
    // three lines were written without a `style` at all.
    for (const { level, word } of headings) {
      expect(standalone).toContain(
        `<h${String(level)} style="text-align: center">${word}</h${String(level)}>`,
      );
    }

    await clearDocument(page);
    await importFromFileMenu(page, fileOf("四级对齐.html", "text/html", standalone));

    // The round trip: the sanitiser read `text-align` back off each `h4`–`h6`, and
    // the editor's own parser put it on the heading's attributes.
    for (const { level, word } of headings) {
      const heading = canvas(page)
        .locator(`h${String(level)}`)
        .filter({ hasText: word });
      await expect(heading).toBeVisible();
      await expect(heading).toHaveCSS("text-align", "center");
    }
  });
});

/**
 * The local draft (#209): what the browser keeps, what the toolbar says about it,
 * and what a returning visit and 清空 do.
 *
 * The store is read through the page's own IndexedDB rather than through a module:
 * the claim is that the browser has the record, and a read through the Tool would
 * agree with a broken writer that never touched the store.
 */
test.describe("the local draft", () => {
  test("typing and pausing writes the draft and reports 已保存到本机", async ({ page }) => {
    await open(page);

    // A fresh context has no draft: the empty document is the state, not a save.
    expect(await storedDraft(page)).toBeNull();
    await expect(saveStatus(page)).toHaveText("已保存到本机");

    await writeInBody(page, "今天写一点东西。");
    await expect(saveStatus(page)).toHaveText("已保存到本机");

    const stored = await storedDraft(page);

    expect(stored?.version, "the record carries its schema version").toBe(1);
    expect(typeof stored?.savedAt, "the record carries a timestamp").toBe("number");
    expect(JSON.stringify(stored?.document), "the record carries the document").toContain(
      "今天写一点东西。",
    );
  });

  test("a reload restores the exact document, with no prompt", async ({ page }) => {
    await open(page);
    await writeInTitle(page, "草稿标题");
    await writeInBody(page, "第一段。");
    await selectBodyText(page);
    await pressAt(page, selectionControl(page, "加粗"));
    await expect(saveStatus(page)).toHaveText("已保存到本机");

    const dialogs: string[] = [];
    page.on("dialog", (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });

    await page.reload();
    await expect(editor(page)).toBeVisible();

    expect(await textOf(titleBlock(page))).toBe("草稿标题");
    expect(await textOf(bodyParagraph(page))).toBe("第一段。");
    // The mark is part of the document, not a class a re-render would drop: the
    // stored JSON is what TipTap opened, so a restore keeps the bold run.
    await expect(bodyParagraph(page).locator("strong")).toHaveText("第一段。");
    expect(dialogs, "restore is silent: no prompt asks whether to open the draft").toEqual([]);
  });

  /*
   * A draft saved before #270 (#280). The import is the page's own way in — a
   * legacy export read back — and it leaves the record holding bytes, which is the
   * state a returning visitor's browser is in. The reload is what opens it, and the
   * migration runs there.
   *
   * Ten pictures, not one, because the ten-image ceiling is the rule that must not
   * be applied again: measured as an insert, admission would refuse every one of
   * them against a document that already holds ten, and the draft would stay
   * exactly as heavy as it was. Two of them carry a width, so the rewrite is shown
   * to touch `src` alone, and every alt text is read back.
   */
  test("a draft of ten data: pictures migrates on open, keeping alt and width, and 撤销 cannot put the bytes back", async ({
    page,
  }) => {
    await open(page);

    const fixture = [
      "<!doctype html><html><body><h1>旧草稿</h1>",
      ...Array.from({ length: 10 }, (_, index) => {
        const width =
          index === 0 ? ' style="width: 50%"' : index === 1 ? ' style="width: 25%"' : "";

        return `<p><img src="${PNG_DATA_URL}" alt="照片${index + 1}"${width}></p>`;
      }),
      "</body></html>",
    ].join("");

    await importFromFileMenu(page, fileOf("旧草稿.html", "text/html", fixture));
    await expect(imagesInCanvas(page)).toHaveCount(10);
    await expect
      .poll(
        async () =>
          JSON.stringify((await storedDraft(page))?.document ?? {}).split("data:image/png").length -
          1,
      )
      .toBe(10);

    await page.reload();
    await expect(editor(page)).toBeVisible();

    /*
     * Wait for the pass, not for one picture: the ten sources are read at once and
     * uploaded one at a time, so the state that means "over" is every one of them
     * carrying a stored path. A source the pass skipped would leave a `data:` one
     * here for ever, which is the failure this count catches.
     */
    await expect
      .poll(() =>
        imagesInCanvas(page).evaluateAll(
          (images) =>
            images.filter((image) => (image.getAttribute("src") ?? "").startsWith("/api/images/"))
              .length,
        ),
      )
      .toBe(10);

    expect(
      await imagesInCanvas(page).evaluateAll((images) =>
        images.map((image) => image.getAttribute("alt")),
      ),
      "the alt text is the document's, and the rewrite does not touch it",
    ).toEqual(Array.from({ length: 10 }, (_, index) => `照片${index + 1}`));
    expect(
      await imagesInCanvas(page).nth(0).getAttribute("style"),
      "the width is an attribute, so it survives a rewrite of src",
    ).toContain("width: 50%");
    expect(await imagesInCanvas(page).nth(1).getAttribute("style")).toContain("width: 25%");

    // The record converges, and it is the draft's own debounce that wrote it.
    await expect
      .poll(async () => {
        const stored = JSON.stringify((await storedDraft(page))?.document ?? {});

        return {
          bytes: stored.split("data:").length - 1,
          paths: stored.split("/api/images/").length - 1,
        };
      })
      .toEqual({ bytes: 0, paths: 10 });

    /*
     * Not an edit the visitor can undo. The migration's transactions are outside
     * the history, so a fresh page has no step to take back and the press changes
     * nothing; an undo that restored base64 would put the bytes back into a
     * document that has already stored them, and the next save would persist it.
     */
    await expect(toolbarControl(page, "撤销")).toBeDisabled();
    await pressAt(page, toolbarControl(page, "撤销"));
    expect(
      await imagesInCanvas(page).evaluateAll((images) =>
        images.every((image) => (image.getAttribute("src") ?? "").startsWith("/api/images/")),
      ),
      "the migration left no undo step behind",
    ).toBe(true);
  });

  /*
   * The picture that does not finish (#280). The first upload is answered the way a
   * route that cannot store the bytes does — a 500, which is the unfinished state
   * rather than one of admission's rules — and the second one is left to succeed:
   * the failed picture keeps its own bytes, the one after it still runs, and the
   * record the page leaves holds both kinds of source.
   *
   * The retry on the next open is held so the mixed document can be read while it
   * *is* the document: both pictures are drawn, one from its bytes and one from the
   * store, and the bytes one really decodes. Releasing it converges the record,
   * which is the other half of the claim — the mixed state opens, and it is not a
   * state that is stuck.
   */
  test("a picture whose upload fails keeps its bytes, the one after it still migrates, and the mixed draft reopens and draws", async ({
    page,
  }) => {
    await open(page);

    const secondDataUrl = `data:image/png;base64,${replacementPng().buffer.toString("base64")}`;
    const fixture = [
      "<!doctype html><html><body><h1>旧草稿</h1>",
      `<p><img src="${PNG_DATA_URL}" alt="第一张"></p>`,
      `<p><img src="${secondDataUrl}" alt="第二张"></p>`,
      "</body></html>",
    ].join("");

    await importFromFileMenu(page, fileOf("两张旧图.html", "text/html", fixture));
    await expect(imagesInCanvas(page)).toHaveCount(2);
    await expect
      .poll(
        async () =>
          JSON.stringify((await storedDraft(page))?.document ?? {}).split("data:image/png").length -
          1,
      )
      .toBe(2);

    /*
     * The third POST is the retry the second open makes, and it is held until the
     * mixed document has been read. The first is the refusal; every other request
     * reaches the page's own route.
     */
    let uploads = 0;
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });

    await page.route("**/api/images", async (route) => {
      if (route.request().method() !== "POST") return route.continue();

      uploads += 1;

      if (uploads === 1) return route.fulfill({ body: "", status: 500 });
      if (uploads === 3) await held;

      return route.continue();
    });

    await page.reload();
    await expect(editor(page)).toBeVisible();

    const first = canvas(page).locator('img[alt="第一张"]');
    const second = canvas(page).locator('img[alt="第二张"]');

    await expect.poll(() => second.getAttribute("src")).toMatch(/^\/api\/images\//);

    // The record with one stored and one inline source is the one a page closed
    // mid-migration would have left behind.
    await expect
      .poll(async () => {
        const stored = JSON.stringify((await storedDraft(page))?.document ?? {});

        return {
          bytes: stored.split("data:image/png").length - 1,
          paths: stored.split("/api/images/").length - 1,
        };
      })
      .toEqual({ bytes: 1, paths: 1 });
    expect(await first.getAttribute("src"), "a failed upload leaves the picture as it was").toBe(
      PNG_DATA_URL,
    );
    expect(uploads, "the refused picture is attempted once, not retried").toBe(2);

    /*
     * The mixed record opens. The retry is held, so this is the state the record
     * itself is in: both pictures drawn before the second attempt answers.
     */
    await page.reload();
    await expect(editor(page)).toBeVisible();
    await expect
      .poll(
        () => uploads,
        "a new open is a new pass, and it retries the picture that is still bytes",
      )
      .toBe(3);

    await expect(imagesInCanvas(page)).toHaveCount(2);
    expect(await first.getAttribute("src")).toBe(PNG_DATA_URL);
    expect(await second.getAttribute("src")).toMatch(/^\/api\/images\//);
    await expect
      .poll(() => first.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);

    release();
    await expect.poll(() => first.getAttribute("src")).toMatch(/^\/api\/images\//);
    await expect
      .poll(
        async () =>
          JSON.stringify((await storedDraft(page))?.document ?? {}).split("data:").length - 1,
      )
      .toBe(0);
    expect(uploads, "one attempt per open: the retry is the new page's, and it is the last").toBe(
      3,
    );
  });

  test("hiding the page writes immediately instead of waiting for the debounce", async ({
    page,
  }) => {
    await open(page);
    await writeInBody(page, "隐藏前写一句。");

    // Hiding in the same evaluate as reading the status is what makes the claim
    // about the flush: if the sentence was still 未保存, the 800ms window had not
    // closed, so only the hidden page's own write can reach 已保存到本机 below.
    const before = await hidePage(page);
    expect(before, "the debounce had not elapsed when the page was hidden").toBe("未保存");

    await expect(saveStatus(page)).toHaveText("已保存到本机");
    expect(await storedDraft(page)).not.toBeNull();
  });

  test("清空 empties the canvas and the stored draft, and a reload finds both empty", async ({
    page,
  }) => {
    await open(page);
    await writeInTitle(page, "要删掉的草稿");
    await writeInBody(page, "这段也会消失。");
    await expect(saveStatus(page)).toHaveText("已保存到本机");
    expect(await storedDraft(page)).not.toBeNull();

    await pressAt(page, fileTrigger(page));
    await pressAt(page, fileMenuItem(page, "清空"));

    await expect(canvas(page)).not.toContainText("要删掉的草稿");
    await expect(canvas(page)).not.toContainText("这段也会消失。");
    await expect(saveStatus(page)).toHaveText("已保存到本机");
    expect(await storedDraft(page), "the record is removed, not overwritten").toBeNull();

    await page.reload();
    await expect(editor(page)).toBeVisible();

    expect(await textOf(titleBlock(page))).toBe("");
    expect(await textOf(bodyParagraph(page))).toBe("");
    expect(await paintedPlaceholder(titleBlock(page))).toBe(TITLE_PLACEHOLDER);
    expect(await paintedPlaceholder(bodyParagraph(page))).toBe(BODY_PLACEHOLDER);
    expect(await storedDraft(page), "the reload wrote nothing back").toBeNull();
  });

  test("a refused write shows the failure sentence and the retry writes the draft", async ({
    page,
  }) => {
    await open(page);

    /*
     * Refuse exactly one write the way a browser refuses one: `put` throws the
     * quota error a full disk would raise. Every later call is the real method, so
     * the retry has a working store to write into.
     */
    await page.evaluate(() => {
      // oxlint-disable-next-line typescript/unbound-method -- the original is re-bound with `.call(this, ...)` inside the replacement.
      const original = IDBObjectStore.prototype.put;
      let refused = false;

      IDBObjectStore.prototype.put = function (
        this: IDBObjectStore,
        value: unknown,
        key?: IDBValidKey,
      ) {
        if (!refused) {
          refused = true;
          throw new DOMException("the gate refused this write", "QuotaExceededError");
        }

        return original.call(this, value, key);
      };
    });

    await writeInBody(page, "写一句，看看保存失败。");
    await expect(saveStatus(page)).toContainText("保存失败");
    await expect(retrySave(page)).toBeVisible();

    await pressAt(page, retrySave(page));
    await expect(saveStatus(page)).toHaveText("已保存到本机");

    const stored = await storedDraft(page);
    expect(JSON.stringify(stored?.document), "the retry wrote the document that failed").toContain(
      "写一句，看看保存失败。",
    );
  });
});

test.describe("at 390px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  /*
   * The row's middle no longer scrolls: it is four controls at rest (#251), and the
   * claim that read the scroll region retired with the region and its anchor. The
   * row's fit at 360 / 375 / 390 is the hit-area Instrument's page-overflow reading
   * (`horizontal-overflow`), and its width was read once on the built page and
   * recorded in `rules.md`. What is left for the gate is the behaviour a visitor
   * needs on a phone: the intact end still opens, and every row in it is there.
   */
  test("the pinned file menu still opens", async ({ page }) => {
    await open(page);

    await pressAt(page, fileTrigger(page));

    await expect(fileMenuItem(page, "导入")).toBeVisible();
    await expect(fileMenuItem(page, "导出 Markdown")).toBeVisible();
    await expect(fileMenuItem(page, "导出 HTML")).toBeVisible();
    await expect(fileMenuItem(page, "清空")).toBeVisible();
  });

  /*
   * The row is pinned (#252), and a press where it now is has to reach it.
   *
   * This is behaviour rather than geometry: the Instrument owns the row's position
   * (`pinned-toolbar-row`), and what the gate adds is that the control still answers
   * a pointer where the pin put it. The scroll is the state a visitor reaches in a
   * long document; the press is made at the trigger's measured box with no
   * `scrollIntoViewIfNeeded`, because a row that had scrolled away would leave that
   * box above the viewport, the click would be dropped without a word, and the menu
   * would not open — the failure this case exists to catch.
   */
  test("a press on the pinned row still reaches 文件 after the page scrolls", async ({ page }) => {
    await writeScrollingDocument(page);

    await page.evaluate(() => window.scrollTo(0, 1200));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

    const box = await fileTrigger(page).boundingBox();
    if (box === null) throw new Error("the file trigger has no geometry after the page scrolled");

    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const viewport = page.viewportSize();
    if (
      viewport !== null &&
      (point.x < 0 || point.y < 0 || point.x >= viewport.width || point.y >= viewport.height)
    ) {
      throw new Error(
        `the file trigger is at ${Math.round(point.x)},${Math.round(point.y)} after the page scrolled, outside the ${viewport.width}×${viewport.height} viewport — a row that did not stay at the top leaves a press dropped, not a menu opened`,
      );
    }

    await page.mouse.click(point.x, point.y);
    await expect(fileMenuItem(page, "导入")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(fileMenuItem(page, "导入")).toBeHidden();
  });

  /*
   * The image panel at 390px (#218).
   *
   * The bar's geometry — inside the viewport, off the picture it edits — moved to
   * the hit-area Instrument (`image-panel-clearance`, #215 review): it reaches the
   * state through the page's own 插入图片 input, which leaves the picture selected,
   * and reads the panel's and the picture's boxes against the viewport. What is
   * left here is the phone's behaviour: pressing the picture still opens the panel,
   * and its controls are there to press.
   */
  test("the image panel opens for a selected image at 390px", async ({ page }) => {
    await open(page);
    await bodyParagraph(page).click();
    await insertImageFromToolbar(page, pngFile("窄屏.png"));
    // The upload is asynchronous: the picture is what the panel is drawn for, so it
    // is the state the next press needs.
    await expect(imagesInCanvas(page)).toHaveCount(1);
    await selectImage(page);

    await expect(imagePanel(page)).toBeVisible();
    for (const name of ["替换", "替代文本", "删除"]) {
      await expect(imagePanelControl(page, name)).toBeVisible();
    }
  });
});

/**
 * The registry is what the homepage card and the sitemap both read
 * (`src/tools/registry.ts`), so the two surfaces this ticket's acceptance criteria
 * name are checked here rather than inferred from the entry existing.
 */
test("the Tool has a homepage card and a sitemap entry", async ({ page }) => {
  await page.goto("/");

  const card = page.locator('a[href="/tools/rich-text-editor"]');
  await expect(card).toBeVisible();
  await expect(card).toContainText("富文本编辑器");

  const sitemap = await (await page.request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/tools/rich-text-editor");
});
