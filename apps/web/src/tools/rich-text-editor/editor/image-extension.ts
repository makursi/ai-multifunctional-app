import Image from "@tiptap/extension-image";

import { DEFAULT_IMAGE_WIDTH, asImageWidth } from "../core/image";

/**
 * The image node: `@tiptap/extension-image` with `allowBase64`, so a document can carry its own
 * pixels, and the width is a percentage rather than pixels because Markdown has no width syntax
 * and a percentage is the number whose absence is not a lie.
 *
 * The stock width attribute renders `width="50"`, a pixel width, so it is replaced with
 * `style="width: 50%"`; the bounds and default are `core/image.ts`'s
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/** A width from either form HTML can carry, defaulting to the measure. */
function parseWidth(element: HTMLElement): number {
  return (
    asImageWidth(element.style.width) ??
    asImageWidth(element.getAttribute("width")) ??
    DEFAULT_IMAGE_WIDTH
  );
}

/**
 * The node this Tool registers, as `ImageNode` rather than `Image`, so a reader can tell the
 * configured node from the package's default at the import site.
 */
export const ImageNode = Image.extend({
  addAttributes() {
    return {
      /*
       * The package's own attributes first — src, alt, title — and width last, so
       * this one replaces the pixel-valued definition rather than sitting beside it.
       * `title` stays because the package's Markdown writer uses it; this Tool's
       * node carries alt and width only, but dropping an attribute the extension
       * still renders would be a second, silent schema change.
       */
      ...this.parent?.(),
      width: {
        default: DEFAULT_IMAGE_WIDTH,
        parseHTML: (element: HTMLElement) => parseWidth(element),
        renderHTML: (attributes: Record<string, unknown>) => ({
          style: `width: ${asImageWidth(attributes.width) ?? DEFAULT_IMAGE_WIDTH}%`,
        }),
      },
    };
  },
}).configure({
  allowBase64: true,
  inline: false,
});
