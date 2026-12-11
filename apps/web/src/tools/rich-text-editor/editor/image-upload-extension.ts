import { Node, ReactNodeViewRenderer } from "@tiptap/react";

import { IMAGE_UPLOAD_NODE } from "../core/upload-block";
import { ImageUploadBlock } from "../image-upload/image-upload-block";

/**
 * The block a chosen picture occupies while it is uploaded: inserted before any decision about
 * the file, so a refusal has somewhere to be shown.
 *
 * It is an atom with no content, persisted in the draft, and it parses from no HTML — the
 * draft's JSON is the only way one comes back. Its one attribute is a random identity, the key
 * of the live map (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export const ImageUploadNode = Node.create({
  name: IMAGE_UPLOAD_NODE,
  group: "block",
  atom: true,

  /*
   * The identity, and nothing else: `renderHTML` and `parseHTML` answer `null`, so the attribute
   * never reaches the editor's DOM and no element can create the node. The default is `null`
   * rather than a function: TipTap resolves a `default` function once, when the schema is built,
   * so every block would share one identity. The insertion writes the identity instead, and a
   * block without one reads as unfinished.
   */
  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: () => null,
        renderHTML: () => null,
      },
    };
  },

  /*
   * No HTML input rule: the draft store's JSON is the block's only source.
   */
  parseHTML() {
    return [];
  },

  /*
   * The inert DOM a clipboard copy carries: an empty element whose marker the sanitiser drops.
   */
  renderHTML() {
    return ["div", { "data-image-upload": "" }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageUploadBlock);
  },
});
