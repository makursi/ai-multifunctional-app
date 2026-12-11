import type { JSONContent } from "@tiptap/react";

import { tokens, type Scheme } from "@/lib/tokens";

import { TEXT_ALIGN_ATTRIBUTE, canonicalTextAlign, headingTakesAlignment } from "./align";
import { exportImageSrc } from "./blob-host";
import { codeLanguageClass, codeLanguageOf } from "./code-language";
import { codeText, documentTitle, headingLevel } from "./document";
import { DEFAULT_IMAGE_WIDTH, asImageWidth } from "./image";

/**
 * The document as a complete, standalone HTML file: doctype, charset, `<title>`, an
 * embedded stylesheet, and an `<article>` of the document's own elements.
 *
 * The file names nothing it would have to fetch except a stored picture's absolute
 * URL; a `data:` source asks for nothing
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/** The marks with a plain element, applied innermost first. */
const MARK_ELEMENTS = [
  { element: "u", type: "underline" },
  { element: "s", type: "strike" },
  { element: "em", type: "italic" },
  { element: "mark", type: "highlight" },
  { element: "strong", type: "bold" },
] as const;

/** A mark's `type`, as it appears in ProseMirror JSON. */
type Mark = NonNullable<JSONContent["marks"]>[number];

/**
 * The highlight's fill in one scheme, as the stylesheet's `mark` rule; the values come
 * from `lib/tokens.ts` and travel as literals, because the file opens away from the site
 * and cannot read its custom properties.
 */
function markRule(scheme: Scheme): string {
  return `mark { background: ${tokens[scheme].highlight}; color: ${tokens[scheme].highlightInk}; }`;
}

/** The embedded stylesheet: one reading measure, a warm monochrome page, both schemes. */
const STYLESHEET = [
  ":root { color-scheme: light dark; }",
  "body { margin: 0; padding: 48px 24px; background: #faf9f7; color: #1c1b19; }",
  'article { max-width: 720px; margin: 0 auto; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif; font-size: 16px; line-height: 1.75; }',
  "h1, h2, h3, h4, h5, h6 { margin: 1.6em 0 0.6em; line-height: 1.3; font-weight: 600; }",
  "h1 { margin-top: 0; font-size: 2rem; }",
  "h2 { font-size: 1.5rem; }",
  "h3 { font-size: 1.25rem; }",
  "p { margin: 0.75em 0; }",
  "ul, ol { margin: 0.75em 0; padding-left: 1.6em; }",
  "li { margin: 0.3em 0; }",
  "li > p { margin: 0; }",
  "img { display: block; max-width: 100%; height: auto; margin: 1.5em 0; }",
  "table { width: 100%; margin: 1.5em 0; border-collapse: collapse; }",
  "th, td { padding: 0.5em 0.75em; border: 1px solid #d6d1c7; text-align: left; vertical-align: top; }",
  "th { background: #f1efeb; font-weight: 600; }",
  "th p, td p { margin: 0; }",
  "blockquote { margin: 1.25em 0; padding-left: 1em; border-left: 3px solid #d6d1c7; color: #57534b; }",
  "hr { margin: 2em 0; border: 0; border-top: 1px solid #d6d1c7; }",
  "a { color: inherit; text-decoration: underline; text-underline-offset: 3px; }",
  markRule("light"),
  "code { padding: 0.15em 0.35em; border-radius: 4px; background: #f1efeb; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.9em; }",
  "pre { margin: 1.25em 0; padding: 16px; overflow-x: auto; border-radius: 8px; background: #f1efeb; line-height: 1.6; }",
  "pre code { padding: 0; background: none; font-size: 0.875rem; }",
  "ul.task-list { padding-left: 0; list-style: none; }",
  "ul.task-list ul.task-list { padding-left: 1.6em; }",
  "li.task-list-item input { margin-right: 0.5em; }",
  "@media (prefers-color-scheme: dark) {",
  "  body { background: #1c1b19; color: #f2efe8; }",
  "  blockquote { border-left-color: #4a463f; color: #b8b2a7; }",
  "  hr { border-top-color: #4a463f; }",
  "  th, td { border-color: #4a463f; }",
  "  th { background: #2b2926; }",
  "  code, pre { background: #2b2926; }",
  `  ${markRule("dark")}`,
  "}",
].join("\n");

/** Escape a text run or an attribute value; the two differ only in where they are read. */
function escapeHtml(text: string): string {
  return text
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/"/gu, "&quot;");
}

/**
 * A code block's language as a class attribute, from `core/code-language.ts`; a cleared
 * language writes no attribute at all rather than `class=""`.
 */
function languageClass(node: JSONContent): string {
  const className = codeLanguageClass(codeLanguageOf(node));

  return className === null ? "" : ` class="${className}"`;
}

/**
 * Wrap a run in the marks it carries, link outermost so the whole emphasised
 * phrase is the link's text.
 */
function applyMarks(text: string, marks: readonly Mark[]): string {
  const types = new Set(marks.map((mark) => mark.type));
  let output = text;

  for (const mark of MARK_ELEMENTS) {
    if (types.has(mark.type)) output = `<${mark.element}>${output}</${mark.element}>`;
  }

  if (types.has("link")) {
    const href = marks.find((mark) => mark.type === "link")?.attrs?.href;
    if (typeof href === "string" && href !== "") {
      output = `<a href="${escapeHtml(href)}">${output}</a>`;
    }
  }

  return output;
}

/** One text node: code first, because a code span's content is literal. */
function renderText(node: JSONContent): string {
  const text = node.text ?? "";
  const marks = node.marks ?? [];

  if (marks.some((mark) => mark.type === "code"))
    return applyMarks(`<code>${escapeHtml(text)}</code>`, marks);

  return applyMarks(escapeHtml(text), marks);
}

/** A block's inline content. */
function renderInline(nodes: readonly JSONContent[] | undefined): string {
  let output = "";

  for (const node of nodes ?? []) {
    if (node.type === "hardBreak") {
      output += "<br>";
      continue;
    }

    if (node.type === "text" && typeof node.text === "string" && node.text !== "") {
      output += renderText(node);
      continue;
    }

    if (node.content !== undefined) output += renderInline(node.content);
  }

  return output;
}

/** One list item, with its marker as the element the list asked for. */
function renderListItem(item: JSONContent, task: boolean): string {
  const children = item.content ?? [];
  const first = children[0];
  const firstParagraph = first?.type === "paragraph" ? first : undefined;
  const head = firstParagraph === undefined ? "" : renderInline(firstParagraph.content);
  const rest = firstParagraph === undefined ? children : children.slice(1);
  const checkbox = task
    ? `<input type="checkbox" disabled${item.attrs?.checked === true ? " checked" : ""}>`
    : "";
  const className = task ? ' class="task-list-item"' : "";

  const blocks = rest.map(renderBlock).filter((block) => block !== "");

  return `<li${className}>${checkbox}${head}${blocks.length === 0 ? "" : `\n${blocks.join("\n")}`}</li>`;
}

/** A bulleted, ordered or task list. */
function renderList(node: JSONContent): string {
  const task = node.type === "taskList";
  const ordered = node.type === "orderedList";
  const items = (node.content ?? [])
    .filter((item) => item.type === "listItem" || item.type === "taskItem")
    .map((item) => renderListItem(item, task));

  if (items.length === 0) return "";

  if (task) return `<ul class="task-list">\n${items.join("\n")}\n</ul>`;

  if (ordered) {
    const start = Number(node.attrs?.start ?? 1);
    const attribute = Number.isFinite(start) && start !== 1 ? ` start="${String(start)}"` : "";

    return `<ol${attribute}>\n${items.join("\n")}\n</ol>`;
  }

  return `<ul>\n${items.join("\n")}\n</ul>`;
}

/**
 * An image's width as a percentage of the reading measure, through `core/image.ts`'s
 * rule, so a JSON writer and the node clamp and default the same way.
 */
function imageWidth(node: JSONContent): number {
  return asImageWidth(node.attrs?.width) ?? DEFAULT_IMAGE_WIDTH;
}

/**
 * A block's alignment as a `style` on its element; `left` is the attribute's absence, so
 * it writes nothing, and the canonical form and scope come from `core/align.ts`.
 */
function alignmentStyle(node: JSONContent): string {
  if (node.type === "heading" && !headingTakesAlignment(headingLevel(node))) return "";

  const alignment = canonicalTextAlign(node.attrs?.[TEXT_ALIGN_ATTRIBUTE]);

  return alignment === null ? "" : ` style="text-align: ${alignment}"`;
}

/**
 * An image as `<img>`: the export spelling of its source, its escaped alt text and the
 * width the Markdown writer has to drop. An image with no source leaves its alt text.
 */
function renderImage(node: JSONContent): string {
  const src = typeof node.attrs?.src === "string" ? node.attrs.src : "";
  const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";

  if (src === "") return escapeHtml(alt);

  return `<img src="${escapeHtml(exportImageSrc(src))}" alt="${escapeHtml(alt)}" style="width: ${imageWidth(node)}%">`;
}

/**
 * One cell: its first paragraph inline and any further block under it, the shape
 * `<li>` already uses. The usual cell is what the editor makes, a single
 * paragraph, so it reads as `<td>text</td>` rather than a box around a paragraph.
 */
function renderCell(cell: JSONContent): string {
  const children = cell.content ?? [];
  const first = children[0];
  const firstParagraph = first?.type === "paragraph" ? first : undefined;
  const head = firstParagraph === undefined ? "" : renderInline(firstParagraph.content);
  const rest = firstParagraph === undefined ? children : children.slice(1);
  const blocks = rest.map(renderBlock).filter((block) => block !== "");

  return `${head}${blocks.length === 0 ? "" : `\n${blocks.join("\n")}`}`;
}

/**
 * A table as a semantic `<table>`: the first row in `<thead>` with `<th>` cells, the rest
 * in `<tbody>` with `<td>` cells. The split is by row, because both writers treat the
 * first row as the header.
 */
function renderTable(node: JSONContent): string {
  const rows = (node.content ?? []).filter((child) => child.type === "tableRow");
  const [first, ...rest] = rows;

  if (first === undefined) return "";

  const renderRow = (row: JSONContent, header: boolean): string => {
    const element = header ? "th" : "td";
    const cells = (row.content ?? [])
      .filter((child) => child.type === "tableCell" || child.type === "tableHeader")
      .map((cell) => `<${element}>${renderCell(cell)}</${element}>`);

    return cells.length === 0 ? "" : `<tr>\n${cells.join("\n")}\n</tr>`;
  };

  const head = renderRow(first, true);
  if (head === "") return "";

  const body = rest.map((row) => renderRow(row, false)).filter((row) => row !== "");
  const sections = [`<thead>\n${head}\n</thead>`];
  if (body.length > 0) sections.push(`<tbody>\n${body.join("\n")}\n</tbody>`);

  return `<table>\n${sections.join("\n")}\n</table>`;
}

/** One block as HTML; `""` means it says nothing. */
function renderBlock(node: JSONContent): string {
  switch (node.type) {
    case "heading": {
      const inline = renderInline(node.content);
      if (inline === "") return "";
      const level = String(headingLevel(node));

      return `<h${level}${alignmentStyle(node)}>${inline}</h${level}>`;
    }

    case "paragraph": {
      const inline = renderInline(node.content);

      return inline === "" ? "" : `<p${alignmentStyle(node)}>${inline}</p>`;
    }

    case "image":
      return renderImage(node);

    case "table":
      return renderTable(node);

    case "blockquote": {
      const inner = (node.content ?? [])
        .map(renderBlock)
        .filter((block) => block !== "")
        .join("\n");

      return inner === "" ? "" : `<blockquote>\n${inner}\n</blockquote>`;
    }

    case "codeBlock":
      return `<pre><code${languageClass(node)}>${escapeHtml(codeText(node))}</code></pre>`;

    case "horizontalRule":
      return "<hr>";

    case "bulletList":
    case "orderedList":
    case "taskList":
      return renderList(node);

    default:
      return (node.content ?? [])
        .map(renderBlock)
        .filter((block) => block !== "")
        .join("\n");
  }
}

/**
 * The complete document; a document with no heading still opens with `<title>无标题`,
 * the same sentence the empty title block paints.
 */
export function htmlFromDocument(document: JSONContent): string {
  const title = documentTitle(document);
  const article = (document.content ?? [])
    .map(renderBlock)
    .filter((block) => block !== "")
    .join("\n");

  const lines = [
    "<!doctype html>",
    '<html lang="zh-CN">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title === "" ? "无标题" : title)}</title>`,
    "<style>",
    STYLESHEET,
    "</style>",
    "</head>",
    "<body>",
    "<article>",
  ];

  if (article !== "") lines.push(article);
  lines.push("</article>", "</body>", "</html>", "");

  return lines.join("\n");
}
