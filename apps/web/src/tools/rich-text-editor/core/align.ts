/**
 * Alignment is an attribute of a paragraph or a heading, and `left` is its
 * absence rather than a stored value, which is why this module answers `null` for
 * it. Both HTML paths go through the scope and the canonical form here
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/** The three alignments, in the command table's order. */
export const TEXT_ALIGNMENTS = ["left", "center", "right"] as const;

export type TextAlignment = (typeof TEXT_ALIGNMENTS)[number];

/**
 * The node types alignment is a property of: a list or a quote holds a paragraph,
 * and the attribute lands on that paragraph.
 */
export const TEXT_ALIGN_NODE_TYPES = ["paragraph", "heading"] as const;

/**
 * The heading levels alignment is a property of: every level the document holds.
 *
 * The attribute lives on the heading node *type*, so an extension cannot narrow it
 * per level; both HTML paths read this one scope.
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
 * A value is accepted case-insensitively and with surrounding space (CSS keywords
 * are ASCII case-insensitive); `left` and anything outside the model answer `null`.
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
 * The alignment a block carries, or `null` when its type cannot carry one.
 *
 * The value is read through {@link canonicalTextAlign}, so the row the menu marks
 * and the style an export writes cannot disagree.
 */
export function blockAlignment(node: AlignableNode): TextAlignment | null {
  if (!(TEXT_ALIGN_NODE_TYPES as readonly string[]).includes(node.type.name)) return null;

  return canonicalTextAlign(node.attrs[TEXT_ALIGN_ATTRIBUTE]) ?? "left";
}
