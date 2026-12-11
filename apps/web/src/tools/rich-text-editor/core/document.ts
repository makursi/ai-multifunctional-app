import type { JSONContent } from "@tiptap/react";

/**
 * What an empty document is: an H1 title block and one paragraph, both empty. It
 * lives in the pure core because the editor starts from it and 清空 returns to it.
 */
export const EMPTY_DOCUMENT: JSONContent = {
  type: "doc",
  content: [{ type: "heading", attrs: { level: 1 } }, { type: "paragraph" }],
};

/**
 * The words a node holds, joined without separators: the document's own text,
 * with a hard break contributing nothing rather than a space.
 */
function wordsOf(node: JSONContent): string {
  if (typeof node.text === "string") return node.text;

  return (node.content ?? []).map(wordsOf).join("");
}

/**
 * Whether the document says nothing at all: any non-empty text or a rule counts,
 * while the two starting empty blocks, an empty heading and an upload block do
 * not.
 *
 * Import asks this before replacing content; the question is what would be lost,
 * not how many nodes the document has.
 */
export function isEmptyDocument(document: JSONContent): boolean {
  return !(document.content ?? []).some(hasContent);
}

function hasContent(node: JSONContent): boolean {
  if (typeof node.text === "string" && node.text.trim() !== "") return true;
  if (node.type === "horizontalRule") return true;
  // An image is content even though it holds no words: a picture the visitor
  // placed is exactly what an import would silently replace, and it is a leaf, so
  // no walk below would find anything to count.
  if (node.type === "image") return true;
  // An upload block is a picture that is not there yet, so a document holding
  // only one is still empty: a leaf with no words already answers false here.
  return (node.content ?? []).some(hasContent);
}

/**
 * The document's title: the first heading at the top level, or `""` when there is
 * none. Each consumer decides what an empty title exports as: the filename falls
 * back to 文档, the HTML `<title>` to 无标题.
 */
export function documentTitle(document: JSONContent): string {
  const heading = (document.content ?? []).find((node) => node.type === "heading");

  return heading === undefined ? "" : wordsOf(heading).trim();
}

/**
 * The literal text inside a code block, hard breaks included, with CRLF folded to
 * `\n` so neither writer gains or loses a newline.
 */
export function codeText(node: JSONContent): string {
  return (node.content ?? [])
    .map((child) => (typeof child.text === "string" ? child.text : codeText(child)))
    .join("")
    .replace(/\r\n?/gu, "\n");
}

/**
 * The heading level a document may carry, clamped to 1–6: a level outside them is
 * not one the schema can produce, so a hand-edited draft writes as an H1.
 */
export function headingLevel(node: JSONContent): number {
  const level = Number(node.attrs?.level ?? 1);

  return Number.isInteger(level) && level >= 1 && level <= 6 ? level : 1;
}
