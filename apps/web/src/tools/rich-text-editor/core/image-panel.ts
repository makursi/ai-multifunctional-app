/**
 * The image panel's rules: the four width presets, the words its four controls
 * carry, and where the bar sits over the picture it edits (#218).
 *
 * It is in the pure core for the reason `core/table.ts` is: the panel's behaviour is
 * an interface rather than a TipTap chain, so what it offers and how it is placed are
 * data and arithmetic a unit test can hold. Whether a width really reaches the
 * document is the gate's question, because only the node's own attributes can answer
 * it; whether the bar lands on the picture or off the edge of a phone is decided
 * here, in numbers, and then drawn by `image-panel/image-panel.tsx`.
 *
 * The words are the ticket's own — 替换, 替代文本, 删除 — and they are here rather
 * than in `core/copy.ts` for the reason the table's seven row labels are in
 * `core/table.ts`: a transient surface's own labels belong with the rules that make
 * it, while `core/copy.ts` keeps the sentences the toolbar's status paints (the four
 * image refusals among them). The gate spells these same words out, so a rename has
 * to be made twice rather than followed by the test.
 */

import {
  FLOATING_EDGE,
  placeFloatingSurface,
  type FloatingAnchor,
  type FloatingSize,
  type FloatingViewport,
} from "./floating-placement";

/**
 * The four shares of the measure the panel offers, narrowest first.
 *
 * They are percentages rather than pixels because the node stores a percentage
 * (`editor/image-extension.ts`), and they are these four rather than a slider because
 * the spec ranges free drag-to-resize out: a picture fills a quarter, half, three
 * quarters or the whole of the reading measure, and the node's own clamp keeps a
 * hand-edited value inside the same range.
 */
export const IMAGE_WIDTH_PRESETS: readonly number[] = [25, 50, 75, 100];

/**
 * The panel's accessible name.
 *
 * The region is named rather than anonymous for the reason the table's menu is: a
 * screen reader that lands in it has to hear what these controls act on, and "a
 * toolbar" would be a second, unnamed row beside the pinned one. 操作 rather than
 * 格式 because half of it is not formatting: it replaces the bytes, deletes the node,
 * and describes the picture.
 */
export const IMAGE_PANEL_LABEL = "图片操作";

/** The file input's control: swaps the bytes and keeps the rest of the node. */
export const IMAGE_REPLACE_LABEL = "替换";

/** The popover that sets the alt text, and the field inside it. */
export const IMAGE_ALT_LABEL = "替代文本";

/** What the empty alt field says it is for, so the control explains itself. */
export const IMAGE_ALT_PLACEHOLDER = "描述这张图片";

/** The alt popover's commit, the same word the link action's field uses. */
export const IMAGE_ALT_APPLY_LABEL = "应用";

/** The control that removes the node; undo is the editor's own history. */
export const IMAGE_DELETE_LABEL = "删除";

/** A preset's accessible name: the share of the measure it sets. */
export function widthPresetLabel(width: number): string {
  return `宽度 ${width}%`;
}

/**
 * The width group's accessible name (#263).
 *
 * The four presets are one single-choice group now, and the registry's toggle group
 * renders that as a `radiogroup` — which a screen reader can enter but cannot
 * identify without a name. 宽度 rather than 图片宽度 because the group sits inside the
 * region already named 图片操作, and a second 图片 would only repeat its parent.
 */
export const IMAGE_WIDTH_GROUP_LABEL = "宽度";

/** The image's rectangle in viewport coordinates, as `getBoundingClientRect` gives it. */
export type PanelAnchor = FloatingAnchor;

/** The bar's own measured box. */
export type PanelSize = FloatingSize;

/** The viewport the bar has to stay inside. */
export type Viewport = FloatingViewport;

/** Where the bar goes, in viewport coordinates. */
export interface PanelPlacement {
  readonly left: number;
  readonly top: number;
}

/**
 * Where the bar sits for an image's box.
 *
 * Above the picture with one gap between them, which is where the selection toolbar
 * goes for the same reason: the bar belongs to the thing it acts on and covers
 * neither it nor the words under it. An image near the top of the viewport has no
 * room above, so the bar flips below it; an image taller than the viewport has
 * neither, and then the bar takes the room below and is clamped inside the viewport.
 * That last case is the only one that covers the picture, and the alternative is a
 * bar off the page: a control a visitor cannot reach is worse than one on top of a
 * photograph that fills the screen.
 *
 * The first three steps — above, flush against the band, below — are
 * `core/floating-placement.ts`, shared with the selection toolbar (#253's review):
 * the two rows carried the same cascade and their own pair of eights. What is this
 * function's own is the fourth step: the selection toolbar has no case where the
 * anchor is taller than the viewport, and a picture can be.
 *
 * `band` is the usable top of the viewport (#252): the pinned command row's bottom
 * edge. "Room above" is measured from it rather than from the viewport's own top,
 * so an image that would put the bar inside the row flips below instead, and the
 * fallback clamp cannot park the bar in the band either. A picture close enough to
 * the row that the eight-pixel gap does not fit still gets the bar above it when the
 * bar itself does: the top is then the row's bottom edge, which keeps the bar out of
 * the band and off the picture at a tighter gap rather than covering the picture.
 */
export function placeImagePanel(
  anchor: PanelAnchor,
  size: PanelSize,
  viewport: Viewport,
  band: number,
): PanelPlacement {
  const placement = placeFloatingSurface(anchor, size, viewport, band);

  if (placement.side !== "below") return { left: placement.left, top: placement.top };
  if (placement.top + size.height <= viewport.height - FLOATING_EDGE) {
    return { left: placement.left, top: placement.top };
  }

  const topLimit = Math.max(FLOATING_EDGE, band);
  const bottomLimit = viewport.height - size.height - FLOATING_EDGE;

  return {
    left: placement.left,
    top: Math.min(Math.max(placement.top, topLimit), Math.max(bottomLimit, topLimit)),
  };
}
