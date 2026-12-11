import { expect, test, type Page } from "@playwright/test";

import {
  chooseFiles,
  inspectDownloadedPdf,
  jpeg,
  open as openImageToPdf,
  transparentPng,
} from "./image-to-pdf-page";
import {
  answerImportDialog,
  downloadFromFileMenu,
  importDialog,
  importFromFileMenu,
  imagesInCanvas,
  insertImageFromToolbar,
  open as openRichTextEditor,
  pngFile,
  pressAt,
  saveStatus,
  selectBodyText,
  selectionControl,
  storedDraft,
  writeInBody,
  writeInTitle,
} from "./rich-text-editor-page";
import { convertInEveryFormat } from "./tool-page";

/**
 * Every request a Tool page makes stays on this origin, and the one listener
 * below watches the requests rather than reading the CSP
 * (`docs/adr/0005-no-outbound-requests.md`,
 * `docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`).
 */

type Watched = { offSite: string[]; noise: string[]; crashes: string[] };

/**
 * Watch one page for anything that leaves this origin or says something in the
 * console.
 *
 * Attached before the navigation, because a request made by the first paint is
 * exactly the one a later listener would miss.
 */
function watch(page: Page, origin: string): Watched {
  const offSite: string[] = [];
  const noise: string[] = [];
  const crashes: string[] = [];

  page.on("request", (request) => {
    const url = new URL(request.url());
    // `blob:` is the Tool's own Worker and its own outputs, both minted in this
    // tab; `data:` is the icons, compiled in at build time.
    if (url.origin === origin || url.protocol === "blob:" || url.protocol === "data:") return;
    offSite.push(request.url());
  });

  page.on("console", (message) => {
    // Warnings too: the CSP reports a violation at that level, and a page that
    // logs one is a page where the policy did something nobody was watching.
    if (message.type() === "error" || message.type() === "warning") {
      noise.push(`${message.type()}: ${message.text()}`);
    }
  });

  page.on("pageerror", (error) => crashes.push(error.message));

  return { offSite, noise, crashes };
}

function originOf(baseURL: string | undefined): string {
  if (baseURL === undefined) throw new Error("the config sets no baseURL to compare against");

  return new URL(baseURL).origin;
}

test("a conversion reaches nothing off this origin, and prints nothing", async ({
  page,
  baseURL,
}) => {
  const watched = watch(page, originOf(baseURL));

  // Every format is converted on purpose: each codec's WebAssembly module is a
  // separate file, and it is exactly the ones a single-target run would not touch
  // that could quietly come from somewhere else.
  await convertInEveryFormat(page);

  // A run that converted nothing cannot say anything about what it requested, and
  // would pass every assertion below. That is the one way this check can lie.
  await expect(page.getByText("已生成 5 个文件", { exact: false })).toBeVisible();

  expect(watched.offSite, "requests off this origin").toEqual([]);
  expect(watched.noise, "console errors and warnings").toEqual([]);
  expect(watched.crashes, "uncaught errors and unhandled rejections").toEqual([]);
});

/**
 * The Image to PDF page, held to the same rule.
 *
 * One conversion covers both writer paths — a JPEG goes into the PDF with its
 * original bytes, and a PNG is decoded by the Worker — so the run touches the
 * Worker, the transfer and the download rather than only the input region.
 */
test("the Image to PDF conversion reaches nothing off this origin, and prints nothing", async ({
  page,
  baseURL,
}) => {
  const watched = watch(page, originOf(baseURL));

  await openImageToPdf(page);

  // Built in pages of their own, as every Image to PDF fixture is, so the file
  // is real and the page about to upload it is the page being watched.
  const photo = await jpeg(page.context());
  const picture = await transparentPng(page.context());
  await chooseFiles(page, [photo, picture]);
  await expect(page.locator('[data-slot="pdf-page-row"]')).toHaveCount(2);

  await page.getByRole("button", { name: "转换" }).click();

  const link = page.locator("a[download]");
  await expect(link).toBeVisible();

  // Waiting for the download, not only for the link: a link whose blob holds
  // nothing would still satisfy every collection assertion below.
  const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
  const path = await download.path();
  if (path === null) throw new Error("the download produced no file to read");

  // The second implementation reads the file back, so "a conversion really
  // happened" is a fact about the bytes rather than about the page's own state.
  const pdf = await inspectDownloadedPdf(path);
  expect(pdf.pageCount, "a PDF was really built from the two picked images").toBe(2);

  expect(watched.offSite, "requests off this origin").toEqual([]);
  expect(watched.noise, "console errors and warnings").toEqual([]);
  expect(watched.crashes, "uncaught errors and unhandled rejections").toEqual([]);
});

/**
 * The Rich Text Editor's page, held to "every request it makes is same-origin"
 * rather than the absolute claim, because a chosen picture is uploaded to this
 * origin's own write route
 * (`docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`).
 */
test("the Rich Text Editor makes only same-origin requests, upload included, and prints nothing", async ({
  page,
  baseURL,
}) => {
  const origin = originOf(baseURL);
  const watched = watch(page, origin);

  // The narrowed claim needs the upload to have happened, so the request is
  // recorded as well as filtered: the assertion below can then tell a page that
  // uploaded from one that never tried.
  const uploads: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "POST") return;

    const url = new URL(request.url());
    if (url.origin !== origin) return;

    uploads.push(url.pathname);
  });

  await openRichTextEditor(page);
  await writeInTitle(page, "本地文档");
  await writeInBody(page, "写一句，看看这一页会不会向外请求。");
  await expect(page.getByRole("textbox", { name: "文档内容" })).toContainText("写一句");
  await expect(saveStatus(page)).toHaveText("已保存到本机");

  await selectBodyText(page);
  // A mark is pressed so the formatting path is on this run too: the marks live
  // in the selection toolbar, and the surface only has to be one a visitor really
  // uses because this run is about requests, not formatting.
  await pressAt(page, selectionControl(page, "加粗"));

  // The path is awaited, not only the download event: a download that never
  // finished would have exercised the click and not the bytes.
  expect(await (await downloadFromFileMenu(page, "导出 Markdown")).path()).not.toBeNull();
  expect(await (await downloadFromFileMenu(page, "导出 HTML")).path()).not.toBeNull();

  /*
   * The import reads a file as text, parses it and puts it through the editor's
   * own `setContent`, then writes the draft; the non-empty document means the
   * confirmation is part of the path.
   */
  await importFromFileMenu(page, {
    buffer: Buffer.from("# 本地导入\n\n导入一句，不应向外请求。", "utf8"),
    mimeType: "text/markdown",
    name: "导入.md",
  });
  await expect(importDialog(page)).toBeVisible();
  await answerImportDialog(page, "替换");
  await expect(page.getByRole("textbox", { name: "文档内容" })).toContainText("导入一句");
  await expect(saveStatus(page)).toHaveText("已保存到本机");

  /*
   * The upload is the request this page is allowed to make: the chosen file goes to
   * this App's own write route, and the picture is drawn from the route beside it.
   * Wait for the record to hold the picture rather than for the status word — the
   * block's own insertion saved once already, so 已保存 could describe a draft
   * without a picture in it.
   */
  await insertImageFromToolbar(page, pngFile("上传.png"));
  await expect(imagesInCanvas(page)).toHaveCount(1);
  await expect
    .poll(async () => JSON.stringify((await storedDraft(page))?.document))
    .toContain("/api/images/");

  expect(uploads, "the upload went to this origin's own route").toContain("/api/images");
  expect(watched.offSite, "requests off this origin").toEqual([]);
  expect(watched.noise, "console errors and warnings").toEqual([]);
  expect(watched.crashes, "uncaught errors and unhandled rejections").toEqual([]);
});
