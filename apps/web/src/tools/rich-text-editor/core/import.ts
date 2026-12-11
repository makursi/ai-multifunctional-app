/**
 * Which of the two import formats a chosen file is: the name decides first, and
 * only a name that says nothing lets the content answer, falling back to Markdown
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

export type ImportFormat = "markdown" | "html";

/** The file picker's `accept` value: what the menu's one action offers. */
export const IMPORT_ACCEPT = ".md,.markdown,.html,.htm,text/markdown,text/html";

const MARKDOWN_EXTENSION = /\.(?:md|markdown|mdown|mkd|mkdn)$/u;
const HTML_EXTENSION = /\.(?:html?|xhtml)$/u;
const HTML_DOCUMENT = /^\s*(?:<!doctype\s+html\b|<html\b|<body\b|<head\b)/iu;
const HTML_BLOCK = /^\s*<(?:p|div|h[1-6]|ul|ol|li|blockquote|pre|table|article|section)\b/iu;

/**
 * The format of a chosen import file; `contents` is consulted only when the name
 * has no extension this Tool knows.
 */
export function importFormatOf(fileName: string, contents = ""): ImportFormat {
  const name = fileName.toLowerCase();

  if (MARKDOWN_EXTENSION.test(name)) return "markdown";
  if (HTML_EXTENSION.test(name)) return "html";
  if (HTML_DOCUMENT.test(contents) || HTML_BLOCK.test(contents)) return "html";

  return "markdown";
}
