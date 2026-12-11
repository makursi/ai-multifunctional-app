/**
 * The layer the page's floating surfaces sit on: the selection toolbar, the image
 * panel, the block-handle rail and the drag's drop line.
 *
 * It sits above the canvas and below the popovers those surfaces open; what keeps
 * them apart is geometry, not the layer
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export const FLOATING_LAYER_Z_INDEX = 40;

/**
 * The layer the pinned command row sits on: below the floating layer, so a surface
 * clamped to the band still paints over the row's edge, and above the page's own
 * content. The row's own popovers are the registry's `z-50`.
 */
export const PINNED_ROW_Z_INDEX = 30;
