import { expect, type Download, type FileChooser, type Locator, type Page } from "@playwright/test";

/**
 * How the gate drives the Rich Text Editor.
 *
 * Everything here is a page-level action or a page-level reading: the editor is a
 * contenteditable, so "type" means a real keyboard and "read back" means the text
 * the browser is holding, not a serialiser's return value. Nothing reaches into
 * React state, TipTap internals or a module.
 */

export const TOOL_PATH = "/tools/rich-text-editor";

/** The card that holds the document; the fingerprint anchors the same region. */
const CANVAS = '[data-slot="rich-text-canvas"]';

/**
 * The two placeholders an empty document shows, as a visitor reads them.
 *
 * Spelled out rather than imported from the component: that constant is the other
 * side of this assertion, and an expectation derived from the code under test would
 * agree with it whether or not it is right.
 */
export const TITLE_PLACEHOLDER = "无标题";
export const BODY_PLACEHOLDER = "开始写吧，输入 `/` 插入内容";

/**
 * Open the Tool and wait until the editor exists.
 *
 * `next start` serves prerendered markup, so the shell is there before hydration and
 * a canvas that has not hydrated looks exactly like one that has. The signal is
 * React's own bookkeeping on a host element, attached during hydration and
 * impossible in the server's HTML — the same wait every Tool's helper uses. Then
 * the editor itself: it is created in an effect *after* hydration
 * (`immediatelyRender: false`), so the contenteditable appears one render later than
 * the page does.
 *
 * The editor is addressed by its role and accessible name on purpose: an editable
 * region with no name is announced as an anonymous textbox, and that is a defect
 * this locator would report rather than hide.
 */
export async function open(page: Page): Promise<void> {
  await page.goto(TOOL_PATH);
  await page.waitForFunction(() =>
    [...document.querySelectorAll("body *")].some((element) =>
      Object.keys(element).some((key) => key.startsWith("__reactFiber")),
    ),
  );
  await expect(editor(page)).toBeVisible();
}

/** The editing surface, found by the accessible name a screen reader reads. */
export function editor(page: Page): Locator {
  return page.getByRole("textbox", { name: "文档内容" });
}

/** The document's title block: the first line of the document. */
export function titleBlock(page: Page): Locator {
  return page.locator(`${CANVAS} h1`).first();
}

/** The document's first body paragraph. */
export function bodyParagraph(page: Page): Locator {
  return page.locator(`${CANVAS} p`).first();
}

/**
 * The placeholder sentence a block is *painting*, or `null` when it paints none.
 *
 * The placeholder is not text in the document: it is a `::before` whose content is
 * the `data-placeholder` the Placeholder extension puts on an empty block. Reading
 * the document's `textContent` therefore cannot see it, and `getByText` cannot find
 * it — `getComputedStyle(el, "::before").content` is the thing a visitor's eye
 * actually gets. A block that is not empty paints none, and the computed value is
 * `none` (the CSS keyword, not the string).
 */
export async function paintedPlaceholder(locator: Locator): Promise<string | null> {
  const content = await locator.evaluate(
    (element) => getComputedStyle(element, "::before").content,
  );

  if (content === "" || content === "none" || content === "normal") return null;

  // The computed value of a paint-time `attr()` arrives as a CSS string literal.
  return content.slice(1, -1);
}

/** The text a block holds, without the placeholder it may be painting. */
export async function textOf(locator: Locator): Promise<string> {
  return ((await locator.textContent()) ?? "").trim();
}

/**
 * Put the caret in the body paragraph and type with a real keyboard.
 *
 * A click first, because the document starts with its selection in the title block:
 * the paragraph is where a visitor writing prose starts, and the first keystroke is
 * what has to replace the body's placeholder.
 */
export async function writeInBody(page: Page, text: string): Promise<void> {
  await bodyParagraph(page).click();
  await page.keyboard.type(text);
}

/** Put the caret in the title block and type with a real keyboard. */
export async function writeInTitle(page: Page, text: string): Promise<void> {
  await titleBlock(page).click();
  await page.keyboard.type(text);
}

/**
 * Where a control is drawn, with the two guards every pointer press on this page
 * needs.
 *
 * `scrollIntoViewIfNeeded` first, and the viewport check second: `page.mouse.click`
 * takes viewport coordinates and drops anything outside them without a word, so a
 * control measured below the fold or beyond the toolbar's horizontal scroll would
 * read as a missing handler rather than as a missing scroll (`e2e/tool-page.ts`).
 * It is a function of its own because `pressAt` is no longer the only gesture that
 * starts at a control: the block handle's drag starts at the same point and must
 * make the same two checks rather than growing a second copy of them.
 */
export async function pointAt(page: Page, control: Locator): Promise<{ x: number; y: number }> {
  await control.scrollIntoViewIfNeeded();

  const box = await control.boundingBox();
  if (box === null) throw new Error("the control has no geometry to press");

  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const viewport = page.viewportSize();
  if (
    viewport !== null &&
    (point.x < 0 || point.y < 0 || point.x >= viewport.width || point.y >= viewport.height)
  ) {
    throw new Error(
      `the control is at ${Math.round(point.x)},${Math.round(point.y)}, outside the ${viewport.width}×${viewport.height} viewport, so a press there would be dropped rather than fail`,
    );
  }

  return point;
}

/**
 * Press a control where it is drawn.
 *
 * The toolbar is the first part of this page a visitor reaches with a pointer, and
 * the point of pressing at coordinates is that a control can look right and be
 * dead to the mouse (the overlay that grows a hit area can become the target
 * instead of the element that owns the click). A keyboard path would never see
 * that, so every toolbar claim goes through here.
 */
export async function pressAt(page: Page, control: Locator): Promise<void> {
  const point = await pointAt(page, control);

  await page.mouse.click(point.x, point.y);
}

/**
 * A toolbar control by the name a screen reader reads on it.
 *
 * It is scoped to the row region because the page has two toolbars: the one above
 * the canvas, now named 编辑器工具栏 (#251), and the one that follows a selection,
 * which still offers the six marks and the link. A document-wide query would find
 * both mark names and fail on the ambiguity rather than on the control.
 */
export function toolbarControl(page: Page, name: string): Locator {
  return page
    .getByRole("toolbar", { name: "编辑器工具栏" })
    .getByRole("button", { name, exact: true });
}

/** The toolbar that follows a selection, by the name its region carries. */
export function selectionToolbar(page: Page): Locator {
  return page.getByRole("toolbar", { name: "选中文本的格式" });
}

/** One control of the selection toolbar, by the name a screen reader reads. */
export function selectionControl(page: Page, name: string): Locator {
  return selectionToolbar(page).getByRole("button", { name, exact: true });
}

/**
 * 转换为's trigger at the leading edge of the selection row (#286).
 *
 * It is scoped to the row because the block menu's 转换为 is a row of the same name:
 * the button this helper finds is the selection's, and the menu it opens acts on the
 * selection rather than on the block a handle names.
 */
export function selectionConvertTrigger(page: Page): Locator {
  return selectionControl(page, "转换为");
}

/**
 * The menu 转换为 opens from the selection row (#286).
 *
 * The popover portals to the body, so the menu is not a DOM descendant of the row
 * that opened it: it is named by the role and the word a screen reader reads, the
 * convention the block menu's own 转换为 menu already uses. A case keeps only one
 * menu of this name open, because the two surfaces legitimately share the word.
 */
export function selectionConvertMenu(page: Page): Locator {
  return page.getByRole("menu", { name: "转换为" });
}

/** The slash menu, by the name its region carries. */
export function slashMenu(page: Page): Locator {
  return page.getByRole("menu", { name: "插入内容" });
}

/** The slash menu's rows, in the order the command table gives them. */
export function slashMenuItems(page: Page): Locator {
  return slashMenu(page).getByRole("menuitem");
}

/**
 * The labels of the slash menu's rows, in the order the menu draws them (#299).
 *
 * A case that asserts the set for a block compares the whole list rather than a
 * count: the filter has to keep the command table's order, and a row the caret's
 * block cannot take has to be absent rather than greyed out.
 */
export async function slashMenuLabels(page: Page): Promise<string[]> {
  return slashMenuItems(page).evaluateAll((items) =>
    items.map((item) => (item.textContent ?? "").trim()),
  );
}

/** One row of the slash menu, by the label the command table gives it. */
export function slashItem(page: Page, label: string): Locator {
  return slashMenu(page).getByRole("menuitem", { name: label, exact: true });
}

/**
 * One labelled group of the slash menu (#248), by the name it is announced with.
 *
 * The fifteen rows are drawn under 转换为 and 插入, each a native group (a
 * `<fieldset>`, whose implicit role the gate matches) named by the copy layer's own
 * label; scoping a case to the group is how it asserts that the twelve conversions
 * and the three inserts are read as two lists.
 */
export function slashMenuGroup(page: Page, name: string): Locator {
  return slashMenu(page).getByRole("group", { name, exact: true });
}

/**
 * Apply one row of the slash menu through the page's own gesture.
 *
 * #251 moved the row's lists, 引用, 代码块 and 分隔线 into this menu, so this is the
 * path that re-asserts them: the trigger is typed where a writer types it, the
 * label filters the menu to the one row, and the row is *pressed at its
 * coordinates* rather than applied with Enter — a row behind a menu is still a
 * control a pointer has to reach, and the buttons the row lost were proved that
 * way. The plugin removes the typed `/query` as it applies the command.
 */
export async function applySlashCommand(page: Page, label: string): Promise<void> {
  await page.keyboard.type("/");
  await expect(slashMenu(page)).toBeVisible();
  await page.keyboard.type(label);
  await expect(slashMenuItems(page)).toHaveCount(1);
  await expect(slashItem(page, label)).toBeVisible();
  await pressAt(page, slashItem(page, label));
  await expect(slashMenu(page)).toBeHidden();
}

/**
 * 对齐's own menu: the second submenu of 块操作 (#249).
 *
 * Alignment used to be a toolbar popover addressed by the prefix of its trigger's
 * name; since #249 it is a row of the handle's menu that opens this list, and the
 * value in force is the named block's rather than the caret's.
 */
export function blockAlignMenu(page: Page): Locator {
  return page.getByRole("menu", { name: "对齐" });
}

/**
 * One row of the 对齐 menu, by the label the command table gives it.
 *
 * Scoped to the menu's own content because 左 / 居中 / 右 are short names that a
 * document's words could otherwise satisfy: the row is a control of that menu, and
 * the claim is about the row rather than about any button on the page.
 */
export function blockAlignItem(page: Page, name: string): Locator {
  return blockAlignMenu(page).getByRole("menuitem", { name, exact: true });
}

/**
 * Open 块操作 and its 对齐 submenu, the two presses a visitor makes (#249).
 *
 * The handle names the block the menu acted on when it opened: the block holding
 * the caret, or the block under the pointer. Both presses are coordinate presses,
 * for the reason the conversion menu's are: a transient surface the hit-area
 * Instrument deliberately does not declare still has to prove its rows are
 * reachable with a pointer.
 */
export async function openBlockAlignMenu(page: Page): Promise<void> {
  await pressAt(page, blockHandle(page));
  await pressAt(page, blockMenuItem(page, "对齐"));
  await expect(blockAlignMenu(page)).toBeVisible();
}

/**
 * Open 对齐 and press one of its rows (#249).
 *
 * The three rows are the command table's `align` group; what pressing one does to
 * the named block is still each case's own assertion.
 */
export async function pressBlockAlignItem(page: Page, name: string): Promise<void> {
  await openBlockAlignMenu(page);
  await pressAt(page, blockAlignItem(page, name));
}

/**
 * Select the text of the first body paragraph with the keyboard.
 *
 * Home then Shift+End is a selection the visitor could make with two keys, and it
 * is the smallest selection the marks and the link action need. `Control+A` would
 * also select the empty title block, which is harmless for a mark but says less
 * about the one paragraph under test.
 */
export async function selectBodyText(page: Page): Promise<void> {
  await bodyParagraph(page).click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+End");
}

/**
 * Extend a selection from the body's first line up into the title block (#286).
 *
 * `selectBodyText` selects one block's words with Home + Shift+End. This aims the
 * same two keys the other way: Home collapses the selection a conversion left on
 * the body block to that block's first line, and Shift+ArrowUp takes the head into
 * the title block, so the range spans two top-level constructs without a drag — a
 * mousedown inside a selection is where ProseMirror starts one. The body block is
 * whatever the case made it before calling this (the mixed-selection case converts
 * it to 标题 2), which is why this takes no locator: `bodyParagraph` only finds a
 * `p`, and the selection the previous press left is already in that block.
 */
export async function selectUpIntoTitleBlock(page: Page): Promise<void> {
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+ArrowUp");
}

/**
 * The file menu's trigger. 导入, 清空 and the two exports are inside the popover,
 * so the gate opens the menu by pressing this and then presses the item.
 */
export function fileTrigger(page: Page): Locator {
  return page.getByRole("button", { name: "文件", exact: true });
}

/**
 * The file menu's own region (#261).
 *
 * It is the registry's `role="menu"`, named by the same word its trigger carries; a
 * name is what lets this page have more than one menu open at a time and still say
 * which one a claim is about.
 */
export function fileMenu(page: Page): Locator {
  return page.getByRole("menu", { name: "文件" });
}

/** The file menu's rows, in the order the menu draws them. */
export function fileMenuItems(page: Page): Locator {
  return fileMenu(page).getByRole("menuitem");
}

/** One file menu row, by the words a screen reader reads on it. */
export function fileMenuItem(page: Page, label: string): Locator {
  return fileMenu(page).getByRole("menuitem", { name: label, exact: true });
}

/**
 * Empty the document from the file menu.
 *
 * It is how a claim starts from a clean title, an empty paragraph and nothing else:
 * the alternative is a reload per case, and the draft is not persisted yet.
 *
 * It returns only once the menu has unmounted, so the caller's next press is not
 * racing the closing layer: a press made while the popover's exit is still running
 * can be consumed as that layer's outside interaction instead of placing a caret.
 */
export async function clearDocument(page: Page): Promise<void> {
  await pressAt(page, fileTrigger(page));
  await pressAt(page, fileMenuItem(page, "清空"));
  await expect(fileMenu(page)).toHaveCount(0);
}

/**
 * Open the file menu, press one of its items, and return the download it starts.
 *
 * The item is pressed at its coordinates like every other control on this page:
 * the menu is a popover that appears over the page, and a button that looks right
 * and is dead to the pointer is exactly the failure the toolbar's coordinate
 * presses exist to catch. Waiting for the download before the assertion is what
 * makes the read-back a fact about the bytes rather than about the click.
 */
export async function downloadFromFileMenu(page: Page, label: string): Promise<Download> {
  await pressAt(page, fileTrigger(page));

  const item = fileMenuItem(page, label);
  const [download] = await Promise.all([page.waitForEvent("download"), pressAt(page, item)]);

  return download;
}

/** The link popover's URL field. */
export function linkField(page: Page): Locator {
  return page.getByRole("textbox", { name: "链接地址" });
}

/**
 * The hidden file input behind the file menu's 导入 row.
 *
 * It is `sr-only` rather than `display: none`, so it stays a real input the gate
 * can set and a browser can open; the row is the control a visitor presses and
 * this is what receives the file (the pattern the cover generator uses).
 */
export function importInput(page: Page): Locator {
  return page.locator('input[type="file"]');
}

/** A file to import, in Playwright's in-memory form. */
export interface ImportFile {
  readonly name: string;
  readonly mimeType: string;
  readonly buffer: Buffer;
}

/**
 * Import a file through the page's own file menu.
 *
 * The 导入 row is pressed at its coordinates like every other control, and the
 * browser's file chooser is what Playwright answers; the input is never set
 * directly, because the claim is that the menu's own action reaches it. The row
 * and the input are two halves of one control, and this is the path a visitor
 * takes.
 */
export async function importFromFileMenu(page: Page, file: ImportFile): Promise<void> {
  await pressAt(page, fileTrigger(page));

  const chooser = page.waitForEvent("filechooser");
  await pressAt(page, fileMenuItem(page, "导入"));

  await (await chooser).setFiles(file);
}

/** The confirmation the import shows when the draft says something. */
export function importDialog(page: Page): Locator {
  return page.getByRole("alertdialog");
}

/** Answer the import confirmation with 取消 or 替换, at the button's coordinates. */
export async function answerImportDialog(page: Page, answer: "取消" | "替换"): Promise<void> {
  await pressAt(page, importDialog(page).getByRole("button", { name: answer, exact: true }));
}

/** The save status's own region: the sentence the toolbar reports. */
export function saveStatus(page: Page): Locator {
  return page.locator('[data-slot="rich-text-save-status"]');
}

/** The retry control the failure state adds beside the sentence. */
export function retrySave(page: Page): Locator {
  return page.getByRole("button", { name: "重试", exact: true });
}

/**
 * Hide the page the way a tab switch does, and answer the status that was showing
 * immediately before it.
 *
 * `document.visibilityState` is a read-only accessor, so the page defines it on the
 * document object and dispatches the event the browser would: that is the only way
 * a headless page can reach the hidden state the save flush is written for. The
 * returned sentence is the state *before* the dispatch; a caller that needs the
 * flush to be the writer, rather than the debounce that was still pending, checks
 * that it read 未保存.
 */
export async function hidePage(page: Page): Promise<string> {
  return page.evaluate(() => {
    const before =
      document.querySelector('[data-slot="rich-text-save-status"]')?.textContent?.trim() ?? "";

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));

    return before;
  });
}

/** The record the store keeps; spelled out here rather than imported from the Tool. */
export interface StoredDraftRecord {
  readonly version: number;
  readonly document: unknown;
  readonly savedAt: number;
}

/**
 * Read the one record out of IndexedDB, or `null` when there is none.
 *
 * The names are the store's contract, but they are written here rather than imported
 * from the Tool: an expectation derived from the code under test would agree with a
 * renamed database. `indexedDB.databases()` is asked first so a read on a page that
 * has never saved does not create an empty database as a side effect.
 */
export async function storedDraft(page: Page): Promise<StoredDraftRecord | null> {
  return page.evaluate(async () => {
    const databases = await indexedDB.databases();

    if (!databases.some((database) => database.name === "rich-text-editor")) return null;

    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("rich-text-editor");
      request.addEventListener("success", () => resolve(request.result));
      request.addEventListener("error", () =>
        reject(request.error ?? new Error("the draft database could not open")),
      );
    });

    if (!database.objectStoreNames.contains("drafts")) {
      database.close();
      return null;
    }

    return await new Promise<StoredDraftRecord | null>((resolve, reject) => {
      const transaction = database.transaction("drafts", "readonly");
      const request = transaction.objectStore("drafts").get("draft");

      request.addEventListener("success", () => {
        const value: unknown = request.result;
        database.close();

        if (
          typeof value === "object" &&
          value !== null &&
          "version" in value &&
          "document" in value &&
          "savedAt" in value
        ) {
          resolve({
            document: value.document,
            savedAt: Number(value.savedAt),
            version: Number(value.version),
          });
          return;
        }

        resolve(null);
      });
      request.addEventListener("error", () => {
        database.close();
        reject(request.error ?? new Error("the draft could not be read"));
      });
    });
  });
}

/** The document as the browser is holding it, for claims about structure. */
export function canvas(page: Page): Locator {
  return page.locator(CANVAS);
}

/**
 * The toolbar's 表格 control (#217, #250): one state, and it is not on the page at
 * rest.
 *
 * Since #250 it renders only while the caret is inside a table, and then it opens the
 * contextual row/column menu — there is no grid picker and no `aria-haspopup` that
 * changes with the state. A case that asks for this locator outside a table is
 * asserting the control's absence, which is why `toHaveCount(0)` is the honest form.
 */
export function tableTrigger(page: Page): Locator {
  return toolbarControl(page, "表格");
}

/** The contextual 表格 menu, by the name its region carries. */
export function tableMenu(page: Page): Locator {
  return page.getByRole("menu", { name: "表格操作" });
}

/** One row of the contextual menu, by the words the Tool gives it. */
export function tableMenuItem(page: Page, label: string): Locator {
  return tableMenu(page).getByRole("menuitem", { name: label, exact: true });
}

/**
 * Insert the documented table through the page's one entrance: `/表格`.
 *
 * The slash menu's row has no second step, so applying it inserts
 * `TABLE_DEFAULT_SIZE` — 3 × 3 with a header row — and the caret lands in the
 * table's first cell. The presses are a real keyboard's: typing the trigger is what
 * a writer does, and Enter is the row's own key.
 */
export async function insertDefaultTable(page: Page): Promise<void> {
  await bodyParagraph(page).click();
  // The trigger opens at a line start or after whitespace; this helper types it at
  // the paragraph's first position, so a body paragraph that already carries words
  // needs the caret put back there before the trigger is typed.
  await page.keyboard.press("Home");
  await page.keyboard.type("/");
  await expect(slashItem(page, "表格")).toHaveCount(1);
  await page.keyboard.type("表格");
  await page.keyboard.press("Enter");
  await expect(canvas(page).locator("table")).toHaveCount(1);
}

/** Open the contextual menu from inside the table and press one of its rows. */
export async function pressTableMenuItem(page: Page, label: string): Promise<void> {
  await pressAt(page, tableTrigger(page));
  await pressAt(page, tableMenuItem(page, label));
}

/**
 * One image file for the gate, in Playwright's in-memory form.
 *
 * `buffer` is the file's bytes as a person's disk would hold them, so a size claim
 * is about the file the page is handed rather than about a number this file chose.
 */
export interface ImageFile {
  readonly name: string;
  readonly mimeType: string;
  readonly buffer: Buffer;
}

/**
 * A real 1×1 PNG: the shortest file the sniffer and the browser both accept.
 *
 * It is a PNG's own bytes rather than a signature and a guess, so a case about
 * choosing a picture exercises the same read, decode and normalise path a visitor's
 * photograph does. Its size is irrelevant to the claims the gate makes about it:
 * since #270 a picture is uploaded and the document keeps the path the route
 * answered, and whether normalisation re-encoded these 68 bytes to WebP or kept
 * them is not something a spec may depend on.
 */
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

/** A valid PNG under the per-file limit, named so the alt text is predictable. */
export function pngFile(name = "photo.png"): ImageFile {
  return { buffer: PNG_1X1, mimeType: "image/png", name };
}

/**
 * A PNG one byte over the 5 MB per-file limit.
 *
 * The first bytes are a PNG, so the size rule is the one it reaches; the rest is
 * padding rather than a picture, because the claim is about a file admission must
 * refuse before reading — a real 5 MB photograph would prove less and cost more.
 */
export function oversizedPng(name = "huge.png"): ImageFile {
  const buffer = Buffer.alloc(5 * 1024 * 1024 + 1);
  PNG_1X1.copy(buffer, 0);

  return { buffer, mimeType: "image/png", name };
}

/**
 * A file that claims to be a PNG and is not.
 *
 * Its name and its declared type both say `image/png`, which is exactly the case
 * the sniffer exists for: the bytes are the only thing that decides.
 */
export function notAnImage(name = "note.png"): ImageFile {
  return { buffer: Buffer.from("这不是一张图片。", "utf8"), mimeType: "image/png", name };
}

/** 插入图片: the toolbar control that opens the file picker. */
export function imageInsert(page: Page): Locator {
  return toolbarControl(page, "插入图片");
}

/**
 * Insert an image through the toolbar's own control.
 *
 * The picker is pressed at its coordinates like every other toolbar control, and
 * Playwright answers the browser's file chooser; the input is never set directly,
 * because the claim is that the button opens it.
 */
export async function insertImageFromToolbar(page: Page, file: ImageFile): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await pressAt(page, imageInsert(page));

  await (await chooser).setFiles(file);
}

/**
 * The sentence a refused file is shown.
 *
 * Scoped to the `Alert` Primitive's own anchor, not to `getByRole("alert")`: Next's
 * route announcer (`#__next-route-announcer__`) carries `role="alert"` too, so a
 * role-only locator finds two elements and Playwright's strict mode fails before
 * the sentence is read. `data-slot="alert"` is the element the page itself renders
 * for a refusal, and the announcer is not one of the page's notices.
 */
export function refusalNotice(page: Page): Locator {
  return page.locator('[data-slot="alert"]');
}

/** The images the canvas is drawing, in document order. */
export function imagesInCanvas(page: Page): Locator {
  return canvas(page).locator("img");
}

/**
 * The blocks a chosen picture is uploaded through, in document order (#273, #275).
 *
 * A block is the document's own atom node while its bytes are in flight, and it
 * stays for a file admission refused: the verdict is shown where the picture was
 * going to be, so the sentence is a block of the document rather than the notice
 * line above it. The locator uses the class the editor's node type puts on its own
 * DOM (`node-<type>`) rather than a `data-slot`: the block belongs to the editor,
 * and the gate addresses what the editor draws instead of inventing an anchor for
 * it. What the block looks like — spinner, colour, height — is the hit-area
 * instrument's, not this file's.
 */
export function uploadBlocks(page: Page): Locator {
  return canvas(page).locator(".node-imageUpload");
}

/**
 * The sentence or stage word one upload block is showing.
 *
 * It is the block's one live region, the `<output>` the view renders for all three
 * states, so 读取中, 处理中, 上传中, a rule's sentence and the unfinished sentence
 * are all read from here rather than from the component's internals.
 */
export function uploadStatus(block: Locator): Locator {
  return block.getByRole("status");
}

/**
 * Hold the upload request until the caller lets it go (#276).
 *
 * The block is transient by design: against the local fake store the whole path
 * can finish before a spec could look at it, and a case that raced it would say
 * nothing about the state a visitor on a slow connection sees. This is the gate's
 * own latency, not a stub of the route — the request is the real `POST /api/images`
 * and the fake store answers it once the caller releases it, so the bytes that get
 * stored are the bytes the page really sent.
 *
 * It is attached before the file is chosen, because the request belongs to the
 * path the choice starts. A request still held when a failing case ends is
 * discarded with the page; there is nothing to unwind.
 */
export async function holdUpload(page: Page): Promise<{ release: () => void }> {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });

  await page.route("**/api/images", async (route) => {
    if (route.request().method() !== "POST") return route.continue();

    await held;
    await route.continue();
  });

  return { release: () => release() };
}

/** The file as the page's own JavaScript must rebuild it for a drop or a paste. */
function entriesOf(files: readonly ImageFile[]) {
  return files.map((file) => ({
    base64: file.buffer.toString("base64"),
    mimeType: file.mimeType,
    name: file.name,
  }));
}

/**
 * Drop image files onto the editing surface, the way a visitor drags a file in.
 *
 * The bytes are rebuilt into real `File`s inside the page and carried by one real
 * `DataTransfer`, so the editor's own drop handler is what reads them — the same
 * seam the converter and Image to PDF gates use. The target is the editable rather
 * than the card around it: that is where ProseMirror's handler listens, and the
 * card's padding is the canvas's own fallback, not the path under test.
 *
 * Several files go in one transfer and one event, which is the case the Tool's own
 * admission has to answer for: a visitor who drags two pictures at once is not two
 * visitors.
 */
export async function dropImages(page: Page, files: readonly ImageFile[]): Promise<void> {
  await editor(page).evaluate((element, entries) => {
    const transfer = new DataTransfer();

    for (const entry of entries) {
      const binary = atob(entry.base64);
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      transfer.items.add(new File([bytes], entry.name, { type: entry.mimeType }));
    }

    element.dispatchEvent(
      new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }),
    );
  }, entriesOf(files));
}

/** Drop one image file; the single-file case of `dropImages`. */
export async function dropImage(page: Page, file: ImageFile): Promise<void> {
  await dropImages(page, [file]);
}

/**
 * Paste an image file into the editing surface.
 *
 * A screenshot arrives as a file in the clipboard, which is what the transfer
 * carries: ProseMirror's paste listener sees the same `ClipboardEvent` a real paste
 * dispatches, so the handler under test is the page's own.
 */
export async function pasteImage(page: Page, file: ImageFile): Promise<void> {
  await editor(page).evaluate(
    (element, entries) => {
      const transfer = new DataTransfer();

      for (const entry of entries) {
        const binary = atob(entry.base64);
        const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
        transfer.items.add(new File([bytes], entry.name, { type: entry.mimeType }));
      }

      element.dispatchEvent(
        new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData: transfer,
        }),
      );
    },
    entriesOf([file]),
  );
}

/**
 * The panel an image gets while it is selected (#218), by the name its region carries.
 *
 * It exists only in that state, so a case that expects it can see it and a case that
 * has taken the selection off the image counts zero.
 */
export function imagePanel(page: Page): Locator {
  return page.getByRole("region", { name: "图片操作" });
}

/** One control of the panel, by the name a screen reader reads on it. */
export function imagePanelControl(page: Page, name: string): Locator {
  return imagePanel(page).getByRole("button", { name, exact: true });
}

/** One width preset: a `radio` in the panel's width group, named by the share it sets. */
export function widthPreset(page: Page, percent: number): Locator {
  return imagePanel(page).getByRole("radio", { name: `宽度 ${percent}%`, exact: true });
}

/**
 * Select an image the way a visitor does: press it.
 *
 * A picture is a block of its own, so a press on it selects the node rather than
 * placing a caret, and that selection is the whole of what the panel attaches to.
 * The press goes through `pressAt` like every other control on this page: the panel
 * exists because the click landed on the picture, which is worth proving at
 * coordinates rather than by dispatching a selection into the editor.
 */
export async function selectImage(page: Page, index = 0): Promise<void> {
  await pressAt(page, imagesInCanvas(page).nth(index));
}

/** 替换: the panel's own button, and the file chooser behind it. */
export async function replaceImage(page: Page, file: ImageFile): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await pressAt(page, imagePanelControl(page, "替换"));

  await (await chooser).setFiles(file);
}

/** 删除: the control that takes the node out of the document. */
export async function deleteImage(page: Page): Promise<void> {
  await pressAt(page, imagePanelControl(page, "删除"));
}

/** 替代文本: open the one-field alt popover from the panel. */
export async function openAltPopover(page: Page): Promise<void> {
  await pressAt(page, imagePanelControl(page, "替代文本"));
}

/** The alt field inside the open popover, by the label's own words. */
export function altField(page: Page): Locator {
  return page.getByRole("textbox", { name: "替代文本" });
}

/**
 * Give the selected image alt text through the panel's own popover.
 *
 * The field is filled and 应用 is pressed at its coordinates: both are real controls,
 * and the claim is that the picture's `alt` follows them.
 */
export async function setAltText(page: Page, alt: string): Promise<void> {
  await openAltPopover(page);
  await altField(page).fill(alt);
  await pressAt(page, page.getByRole("button", { name: "应用", exact: true }));
}

/**
 * A second real PNG, different from `pngFile`'s in its bytes and its size.
 *
 * 替换 uploads the file it is handed, so the two files give two uploads; since #270
 * every upload is stored under a fresh random pathname, and the `src` a replacement
 * leaves behind names the new write. The picture is a 2×2 of its own, drawn from an
 * encoder rather than by appending to another PNG, so the browser really decodes it
 * and the replacement is not the same file under a different name.
 */
export function replacementPng(name = "替换.png"): ImageFile {
  return {
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGP8UGHDwMDAxAAGABSOAahZBMcNAAAAAElFTkSuQmCC",
      "base64",
    ),
    mimeType: "image/png",
    name,
  };
}

/**
 * 块手柄: the control beside the block the pointer or the caret is on (#229).
 *
 * It is addressed by the accessible name a screen reader reads, which is also the
 * name the hit-area Instrument declares. It is a real `<button>`, so it is in the
 * tab order and `focus()` is a legitimate way for the gate to press it with a
 * keyboard — the pointer path goes through `pressAt` instead.
 */
export function blockHandle(page: Page): Locator {
  return page.getByRole("button", { name: "块手柄", exact: true });
}

/**
 * The rail's height: one row of two 44px controls (#266).
 *
 * Spelled out here rather than imported, because this file drives the page and
 * reads it; a constant imported from the code under test would agree with it whether
 * or not the placement is right. It is a wait's arithmetic, not a claim: the
 * geometry the placement owes is the hit-area Instrument's
 * (`block-handle-clearance`).
 */
const RAIL_HEIGHT = 44;

/**
 * The pinned row's card, which is the top of the usable viewport (#252).
 *
 * The wrapper around it has no anchor on purpose, so this names the card the
 * fingerprint also anchors: its bottom edge is the band the rail is clamped below.
 */
export function pinnedRowCard(page: Page): Locator {
  return page.locator('[data-slot="rich-text-toolbar"]');
}

/**
 * Whether the rail is drawn beside `block` right now.
 *
 * `placeBlockHandle` centres the 44px pair on a block shorter than itself and
 * shares the top edge with a taller one (#266), then clamps the whole pair below
 * the pinned row's band and inside the viewport's own 8px margin. The expected
 * handle top — the pair shares one top, since both controls now sit on one line —
 * is therefore `max(block.top − max(0, (44 − block.height) / 2), band, 8)`. A block
 * that has been scrolled under the row is placed at the row's edge, not at the
 * block's. The cases stay away from the viewport's bottom edge, which is the other
 * clamp the placement has.
 */
async function railNamesBlock(page: Page, block: () => Promise<Locator | null>): Promise<boolean> {
  const target = await block();
  if (target === null) return false;

  const box = await target.boundingBox();
  const handle = await blockHandle(page).boundingBox();
  if (box === null || handle === null) return false;

  const row = await pinnedRowCard(page).boundingBox();
  const band = row === null ? 0 : row.y + row.height;

  const centring = Math.max(0, (RAIL_HEIGHT - box.height) / 2);

  return Math.abs(handle.y - Math.max(box.y - centring, band, 8)) <= 1;
}

/**
 * Wait until 块手柄 is drawn beside a named block.
 *
 * Until #251 this wait read the row's 块类型 trigger: moving the caret into another
 * block changed that trigger's accessible name, which meant the editor's
 * transaction had committed and the handle's own render — and with it the fixed
 * position a coordinate press needs — had followed. The trigger left the row with
 * the rest of its formatting commands, so the state is now read where it lives: the
 * handle's position against the block it names. It is a wait for the state that
 * receives the next press, not a geometry claim.
 */
export async function waitForHandleToNameBlock(page: Page, block: Locator): Promise<void> {
  await expect.poll(() => railNamesBlock(page, async () => block)).toBe(true);
}

/**
 * Wait until 块手柄 is drawn beside the block that holds the caret.
 *
 * The caret's block is read on every attempt rather than once, so a caret that moved
 * while the poll was waiting is waited for where it went.
 */
export async function waitForHandleToNameCaret(page: Page): Promise<void> {
  await expect
    .poll(() =>
      railNamesBlock(page, async () => {
        const caret = await caretBlock(page);

        return caret === null ? null : documentBlocks(page).nth(caret.index);
      }),
    )
    .toBe(true);
}

/** The 块操作 menu, by the name its region carries. */
export function blockMenu(page: Page): Locator {
  return page.getByRole("menu", { name: "块操作" });
}

/** One row of the block menu: an operation, 转换为, or a node-specific row. */
export function blockMenuItem(page: Page, name: string): Locator {
  return blockMenu(page).getByRole("menuitem", { name, exact: true });
}

/**
 * Open 块操作 and press one row, both at their coordinates (#229, #236).
 *
 * The menu is transient, so the gate opens it through the page's own control each
 * time; this helper is the one place that sequence is written, and what a row does
 * to the document is still each case's own assertion.
 */
export async function pressBlockMenuItem(page: Page, name: string): Promise<void> {
  await pressAt(page, blockHandle(page));
  await pressAt(page, blockMenuItem(page, name));
}

/**
 * 代码语言's row inside 块操作 (#237).
 *
 * Its accessible name carries the value in force — `代码语言：ts`, or 代码语言：无
 * for a block with none — so the prefix is the stable part. A case that asserts the
 * words spells them out and uses `blockMenuItem`; one that only needs the field
 * finds the row here.
 */
export function codeLanguageRow(page: Page): Locator {
  return blockMenu(page).getByRole("menuitem", { name: /^代码语言：/ });
}

/** The one-field form's input, named by the label beside it. */
export function codeLanguageField(page: Page): Locator {
  return page.getByRole("textbox", { name: "代码语言" });
}

/**
 * Open 块操作 and press 代码语言's row, both at their coordinates.
 *
 * The form is a second popover anchored to that row, the shape 替代文本 already has:
 * the caller fills its one field and presses 应用. Both presses go through `pressAt`
 * because the row is a transient surface the hit-area Instrument deliberately does
 * not declare, and a row that looks right and is dead to the pointer is the failure
 * this gate exists to catch.
 */
export async function openCodeLanguageForm(page: Page): Promise<void> {
  await pressAt(page, blockHandle(page));
  await pressAt(page, codeLanguageRow(page));
}

/**
 * 在上方插入: the rail's second control (#236).
 *
 * It is a real button like the handle, its name says where the construct lands,
 * and the gate reaches it at its own coordinates: a second control in the same
 * rail must be as reachable as the first.
 */
export function insertAbove(page: Page): Locator {
  return page.getByRole("button", { name: "在上方插入", exact: true });
}

/**
 * The 插入内容 menu 在上方插入 opens (#236).
 *
 * It is the same component — and the same accessible name — the `/` gesture
 * draws, so the gate finds it by the slash menu's name; what differs is how it was
 * opened. Kept as its own locator because a case about the insert button should
 * read as a case about the insert button rather than as one about typing.
 */
export function insertAboveMenu(page: Page): Locator {
  return page.getByRole("menu", { name: "插入内容" });
}

/** One row of the insert menu, by the label the command table gives it. */
export function insertAboveItem(page: Page, name: string): Locator {
  return insertAboveMenu(page).getByRole("menuitem", { name, exact: true });
}

/** One labelled group of 在上方插入's menu (#248): the same component, the same groups. */
export function insertAboveGroup(page: Page, name: string): Locator {
  return insertAboveMenu(page).getByRole("group", { name, exact: true });
}

/** Open 在上方插入's menu by pressing the button where it is drawn. */
export async function openInsertAboveMenu(page: Page): Promise<void> {
  await pressAt(page, insertAbove(page));
}

/**
 * 图片 from 在上方插入's menu, stopped at the moment the file picker opens (#242).
 *
 * The row is pressed at its coordinates like every other row, and the chooser is
 * handed back unanswered: one case dismisses it and one hands it a file, and the
 * difference between those two is the whole of the ticket.
 */
export async function requestImageFromInsertAbove(page: Page): Promise<FileChooser> {
  await openInsertAboveMenu(page);

  const chooser = page.waitForEvent("filechooser");
  await pressAt(page, insertAboveItem(page, "图片"));

  return await chooser;
}

/**
 * Dismiss that picker the way a browser does (#242).
 *
 * Playwright cannot close the native dialog, and what a dismissed dialog produces is
 * a `cancel` event on the input the picker opened — never a `change`. So this is the
 * signal a real dismissal fires, dispatched on the same input: a product that writes
 * the construct only once a file arrives has nothing else to hear, and the case that
 * calls this then reads the document and the draft back.
 */
export async function dismissImagePicker(chooser: FileChooser): Promise<void> {
  const input = chooser.element();

  await input.evaluate((element) => element.dispatchEvent(new Event("cancel")));
}

/** 转换为's own menu: the second menu 块操作 opens (#235). */
export function blockConvertMenu(page: Page): Locator {
  return page.getByRole("menu", { name: "转换为" });
}

/** One row of the 转换为 menu, by the label the command table gives it. */
export function blockConvertItem(page: Page, name: string): Locator {
  return blockConvertMenu(page).getByRole("menuitem", { name, exact: true });
}

/**
 * Open 块操作 and its 转换为 submenu, the two presses a visitor makes.
 *
 * Both are coordinate presses: the submenu is a transient surface the hit-area
 * instrument deliberately does not declare (it does not exist on load), so this
 * is the path that proves its rows are reachable with a pointer.
 */
export async function openBlockConvertMenu(page: Page): Promise<void> {
  await pressAt(page, blockHandle(page));
  await pressAt(page, blockMenuItem(page, "转换为"));
}

/** The 2px ink line that marks where a dragged block will land. */
export function blockDropLine(page: Page): Locator {
  return page.locator('[data-slot="block-drop-line"]');
}

/**
 * The editing surface: the element whose children are the document's blocks.
 *
 * One string because two readings share it — `documentBlocks` lists the children,
 * and `caretBlock` walks a selection up to one of them — and a selector written
 * twice is a selector that can be updated once.
 */
const EDITABLE = `${CANVAS} [contenteditable="true"]`;

/**
 * The document's top-level blocks, in document order.
 *
 * The editor's own children, not `canvas p`: the gate needs the title heading and
 * the body paragraphs in one list to assert an order, and a selector that only
 * names paragraphs cannot say which block the heading is.
 */
export function documentBlocks(page: Page): Locator {
  return page.locator(`${EDITABLE} > *`);
}

/** The text of each top-level block, in document order. */
export async function blockTexts(page: Page): Promise<string[]> {
  return documentBlocks(page).evaluateAll((blocks) =>
    blocks.map((block) => (block.textContent ?? "").trim()),
  );
}

/** The top-level block the browser's selection is in, as it is placed right now. */
export interface CaretBlock {
  /** The block's element name — `H1` for the title, `P` for a paragraph. */
  readonly tag: string;
  /** Its index in `documentBlocks`, so a failure names which block received it. */
  readonly index: number;
  /** The words it holds, empty for an empty block. */
  readonly text: string;
}

/**
 * Which block holds the caret, read off the browser's own selection.
 *
 * The index is `documentBlocks`': this reading and the document's read-back are
 * about the same list, so a failure can say "the caret was in the title" in the
 * terms the rest of the case uses. It goes through `document.getSelection()` rather
 * than through TipTap's state because the claim it serves is that a *press* moved
 * the caret: a reading derived from the editor would agree with the editor whether
 * or not the pointer ever reached the canvas.
 *
 * `null` is the honest answer when no block holds the selection — a caret on
 * `<body>` after a closing layer's focus restore is exactly the reading a failure
 * should name, so it is reported as no block rather than as the nearest one.
 */
export async function caretBlock(page: Page): Promise<CaretBlock | null> {
  return page.evaluate((selector) => {
    const editable = document.querySelector(selector);
    const selection = document.getSelection();
    const anchor = selection?.anchorNode ?? null;

    if (editable === null || anchor === null) return null;

    let block: Element | null = anchor instanceof Element ? anchor : anchor.parentElement;
    while (block !== null && block.parentElement !== editable) block = block.parentElement;

    // A selection at the editable's own boundary names no block: it sits between
    // the blocks, which is not the same as being held by one.
    if (block === null || block === editable) return null;

    return {
      index: Array.from(editable.children).indexOf(block),
      tag: block.tagName,
      text: (block.textContent ?? "").trim(),
    };
  }, EDITABLE);
}

/**
 * A point inside the block at `index`, near its bottom edge.
 *
 * The drop boundary is decided by the blocks' vertical midpoints, so a point near
 * the bottom of a block is unambiguously past that block's own midpoint; the
 * horizontal coordinate is irrelevant to the boundary and only has to be on the
 * page. `scrollIntoViewIfNeeded` and the viewport check are the same ones
 * `pointAt` makes, because a point measured below the fold is dropped silently by
 * `page.mouse.move`.
 */
export async function blockBottomPoint(
  page: Page,
  index: number,
): Promise<{ x: number; y: number }> {
  const block = documentBlocks(page).nth(index);
  await block.scrollIntoViewIfNeeded();

  const box = await block.boundingBox();
  if (box === null) throw new Error(`the block at ${index} has no geometry to drop against`);

  const point = { x: box.x + box.width / 2, y: box.y + box.height - 3 };
  const viewport = page.viewportSize();
  if (
    viewport !== null &&
    (point.x < 0 || point.y < 0 || point.x >= viewport.width || point.y >= viewport.height)
  ) {
    throw new Error(
      `the block at ${index} is at ${Math.round(point.x)},${Math.round(point.y)}, outside the ${viewport.width}×${viewport.height} viewport, so a drop there would be dropped rather than fail`,
    );
  }

  return point;
}

/**
 * Begin a drag of 块手柄: hover the block the handle should name, press the handle
 * where it is drawn, and move far enough that the gesture is a drag.
 *
 * Two real pointer moves are needed before the assertion that follows: the first
 * crosses the 4px threshold (which is what draws the drop line and dims the
 * source), the second moves the pointer to the block the drag is about. The press
 * itself starts at `pointAt`'s measured handle, so the same viewport guard the
 * page's other presses make is what guards this one.
 */
export async function beginBlockDrag(
  page: Page,
  from: Locator,
  to: { x: number; y: number },
): Promise<void> {
  await from.hover();

  const start = await pointAt(page, blockHandle(page));
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x, start.y + 8, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 12 });
}

/**
 * Drag 块手柄 from one block to a point, and release.
 *
 * `from` is the block whose handle names the drag — hovered first, because that is
 * how the control gets to a block the caret is not in. The move is a real
 * down/move/up sequence, the only shape a pointer drag has in the browser.
 */
export async function dragBlockHandle(
  page: Page,
  from: Locator,
  to: { x: number; y: number },
): Promise<void> {
  await beginBlockDrag(page, from, to);
  await page.mouse.up();
}
