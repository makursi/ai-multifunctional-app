/**
 * The layer the page's floating surfaces sit on (#207, #218, #229).
 *
 * The selection toolbar and the image panel are `position: fixed` rows placed from a
 * box in the document; the block handle and the drag's drop line (#229) are the same
 * kind of surface — a 44px control placed from the block it names, and the 2px line
 * the gesture draws. All four have to sit above the canvas while staying below the
 * popovers their own controls open (the link address field, the alt field, the block
 * menu), and they are one layer rather than a number each, so a later change to one
 * cannot leave another under the canvas — which reads as a surface that never
 * appeared.
 *
 * The reason this file gave before the handle existed — "they never appear for the
 * same selection" — was true of the two selection surfaces and is not true of the
 * handle: it is on the page from the moment the editor is, so it and the selection
 * toolbar can be on screen at once. Between #218 and #284 the two selection surfaces
 * did co-occur — a selected picture drew its panel and the row of marks above the
 * same box — and #284 made the row's absence for a node selection the rule, so the
 * old sentence is true of them again. The layer is a shared height, not a claim that
 * only one of its surfaces exists at a time; what keeps them apart is geometry
 * (the gutter or the canvas inset for the handle, the selection's own side for the
 * row, off the picture for the panel), which each surface's own placement function
 * owns.
 */
export const FLOATING_LAYER_Z_INDEX = 40;

/**
 * The layer the pinned command row sits on (#252).
 *
 * The row is below the floating layer on purpose: the rail, the selection toolbar
 * and the image panel treat the row's bottom edge as the top of the usable viewport
 * (`core/block.ts`, `core/image-panel.ts`, `core/selection-toolbar.ts`), and a
 * surface that still lands in the band is the defect. Drawing the row above them
 * would turn that defect into a surface that disappears under the row instead.
 *
 * The number is under 40 so a floating surface clamped to the band still paints over
 * the row's edge, and above the page's own content so the canvas and the notice
 * scroll behind the opaque wrapper rather than through it. The popovers the row's
 * own controls open are the registry's `z-50` layer, so they stay above both.
 */
export const PINNED_ROW_Z_INDEX = 30;
