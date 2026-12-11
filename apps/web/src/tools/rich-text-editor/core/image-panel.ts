/**
 * The image panel's rules that need no browser: the four width presets, the words
 * its controls carry, and where the bar sits over the picture it edits
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 *
 * Whether a width really reaches the document is the gate's question; the placement
 * is arithmetic here, then drawn by `image-panel/image-panel.tsx`.
 */

import {
  FLOATING_EDGE,
  placeFloatingSurface,
  type FloatingAnchor,
  type FloatingSize,
  type FloatingViewport,
} from "./floating-placement";

/**
 * The four shares of the measure the panel offers, narrowest first: percentages,
 * because the node stores a percentage, and four presets rather than a slider
 * because free drag-to-resize is out of scope.
 */
export const IMAGE_WIDTH_PRESETS: readonly number[] = [25, 50, 75, 100];

/**
 * The panel's accessible name: named so a screen reader knows what the controls act
 * on; 操作 rather than 格式 because half of it is not formatting.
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
 * The width group's accessible name; 宽度 rather than 图片宽度, because the group
 * already sits in the region named 图片操作.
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
 * Where the bar sits for an image's box: the shared cascade, then this surface's own
 * fourth step — an image taller than the viewport has no room either side, so the
 * bar takes the room below and is clamped inside the viewport.
 *
 * `band` is the pinned row's bottom edge, so an image close to the row flips below
 * rather than putting the bar in the band.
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
