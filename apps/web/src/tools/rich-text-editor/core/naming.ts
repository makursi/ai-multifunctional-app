import type { JSONContent } from "@tiptap/react";

import { documentTitle } from "./document";

/**
 * The export filename rule: the sanitised title, the visitor's local date and the
 * format's extension, with 文档 when the title has nothing a filename can carry.
 *
 * The 40-character cap is on the title, not on the whole name, so the date and the
 * extension are never cut (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/** The two formats this Tool exports, and the extension each one writes. */
export type ExportFormat = "markdown" | "html";

const EXTENSIONS: Record<ExportFormat, string> = { html: "html", markdown: "md" };

/** The filename's title fallback when the document has no title to use. */
const FALLBACK_TITLE = "文档";

/** How many characters of the title a filename keeps. */
const MAX_TITLE_LENGTH = 40;

/** The characters no common filesystem accepts; a filename never carries them. */
const INVALID = /[<>:"/\\|?*]/gu;

/** `YYYY-MM-DD`, from a date's local fields. */
function dateStamp(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/**
 * The title as a filename can carry it: no invalid characters, no control
 * characters, one space where a run of whitespace was, no trailing dot or space,
 * and at most 40 characters.
 */
function safeTitle(title: string): string {
  const cleaned = Array.from(title)
    .filter((character) => character.charCodeAt(0) >= 32)
    .join("")
    .replace(INVALID, "")
    .replace(/\s+/gu, " ")
    .trim();
  const capped = Array.from(cleaned).slice(0, MAX_TITLE_LENGTH).join("");

  return capped.replace(/[. ]+$/u, "");
}

/**
 * The name an exported file carries: `<title>-<date>.<extension>`, with 文档 in
 * the title's place when there is none.
 */
export function exportFileName(document: JSONContent, format: ExportFormat, date: Date): string {
  const title = safeTitle(documentTitle(document));

  return `${title === "" ? FALLBACK_TITLE : title}-${dateStamp(date)}.${EXTENSIONS[format]}`;
}

/**
 * The extension a downloaded image carries, from the type its `data:` URL names;
 * `jpeg` becomes `jpg`, and any other type keeps its own subtype.
 */
function imageExtension(mime: string): string {
  const subtype = /^image\/([a-z0-9]+)/u.exec(mime.toLowerCase())?.[1] ?? "png";

  return subtype === "jpeg" ? "jpg" : subtype;
}

/**
 * The name 下载图片 gives the file it writes: the image's own alt text, 图片 when it
 * has none, with the export rule's date and extension.
 */
export function imageFileName(alt: string, mime: string, date: Date): string {
  const title = safeTitle(alt);

  return `${title === "" ? "图片" : title}-${dateStamp(date)}.${imageExtension(mime)}`;
}
