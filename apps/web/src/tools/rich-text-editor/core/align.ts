/**
 * Alignment's shape (#230), the half both HTML paths share.
 *
 * Alignment is an attribute of a text block, not a node of its own and not a
 * mark: the document stores `textAlign` on a paragraph or a heading, and HTML
 * stores the same fact as `style="text-align: …"`. Left is the **absence** of the
 * attribute rather than a value it carries, which is why this module answers with
 * `null` for it: a document that says `left` and a document that says nothing are
 * the same document, and the writer and the sanitiser have to agree about that or
 * an export/import round trip would add an attribute every time.
 *
 * Only the values the model accepts are here. `justify` is deliberately absent:
 * the spec excluded it, so a `justify` in an imported file is dropped rather than
 * becoming a value the toolbar has no row for.
 */

/** The three alignments, in the order the toolbar offers them. */
export const TEXT_ALIGNMENTS = ["left", "center", "right"] as const;

export type TextAlignment = (typeof TEXT_ALIGNMENTS)[number];

/**
 * The node types alignment is a property of.
 *
 * Lists, images, tables and the blockquote are not among them. A list item holds
 * a paragraph and so does a quote, so the attribute still lands on that paragraph,
 * which is what the writer sets anyway; what the model rules out is an alignment
 * on the list or the quote node itself.
 */
export const TEXT_ALIGN_NODE_TYPES = ["paragraph", "heading"] as const;

/**
 * The heading levels alignment is a property of: every level the document holds.
 *
 * This was headings 1–3 while the toolbar could name only 正文 and 标题 1–3 (#230):
 * the attribute lives on the heading node *type*, an extension cannot narrow it
 * per level, so the two HTML paths had to leave an H4–H6's alignment out, and
 * `rules.md` recorded that as the attribute's one degradation. Naming levels 4–6
 * (#234) removed the reason — the trigger can show the value and a row can undo
 * it — so the scope follows the names. It is still one constant read by both
 * writers and the sanitiser, and it is still a scope rather than a policy: it says
 * which levels the format carries the attribute on, not which blocks the editor
 * lets a visitor align (the extension's `types` says that, and it is unchanged).
 */
export const TEXT_ALIGN_HEADING_LEVELS = [1, 2, 3, 4, 5, 6] as const;

/** Whether a heading of this level can carry the alignment. */
export function headingTakesAlignment(level: number): boolean {
  return (TEXT_ALIGN_HEADING_LEVELS as readonly number[]).includes(level);
}

/** The attribute name TipTap's text-align extension stores on the block. */
export const TEXT_ALIGN_ATTRIBUTE = "textAlign";

/** The two values HTML has a style for: left is the attribute's absence. */
export type WrittenTextAlignment = Exclude<TextAlignment, "left">;

/**
 * The canonical HTML form of a stored or parsed alignment, or `null` for none.
 *
 * Both directions of the format go through this one function, so the style an
 * export writes and the style the sanitiser reads back cannot drift: a value is
 * accepted case-insensitively and with surrounding space (CSS keywords are ASCII
 * case-insensitive), `left` and anything outside the model answer `null`, and the
 * caller writes exactly `text-align: ${value}` from it.
 */
export function canonicalTextAlign(value: unknown): WrittenTextAlignment | null {
  if (typeof value !== "string") return null;

  const alignment = value.trim().toLowerCase();

  return alignment === "center" || alignment === "right" ? alignment : null;
}

/** The one thing this module needs from a document node to answer its alignment. */
export interface AlignableNode {
  readonly attrs: Readonly<Record<string, unknown>>;
  readonly type: { readonly name: string };
}

/**
 * The alignment a block carries, or `null` when its type cannot carry one (#249).
 *
 * The two types in {@link TEXT_ALIGN_NODE_TYPES} are the scope: alignment is an
 * attribute of a paragraph or a heading, and on any other node a row would name a
 * value the node does not have and run a command that writes nothing. The value is
 * read through {@link canonicalTextAlign} — the same reader the HTML sanitiser uses
 * — so the row the menu marks and the style an export writes cannot disagree, and
 * `left` is the attribute's absence.
 *
 * It was a private function in `block-handle/block-handle.tsx` until #253's review:
 * "this block's alignment" is a question about the document model, not about a DOM,
 * and a pure answer is one a Node test can hold without a browser. The component
 * still decides *which* block to ask about — the one the handle names.
 */
export function blockAlignment(node: AlignableNode): TextAlignment | null {
  if (!(TEXT_ALIGN_NODE_TYPES as readonly string[]).includes(node.type.name)) return null;

  return canonicalTextAlign(node.attrs[TEXT_ALIGN_ATTRIBUTE]) ?? "left";
}
