import { Node, ReactNodeViewRenderer } from "@tiptap/react";

import { IMAGE_UPLOAD_NODE } from "../core/upload-block";
import { ImageUploadBlock } from "../image-upload/image-upload-block";

/**
 * The block a chosen picture occupies while it is uploaded (#273).
 *
 * The node exists before any decision is made about the file (`core/admission.ts`
 * is asked after the block is in the document), so a refusal has somewhere to be
 * shown and the visitor can see the picture's place before any bytes move. Three
 * decisions make it a node rather than a transient view:
 *
 * - **It is an atom with no content.** It holds no words and no bytes, so both
 *   writers — which recurse into children and find none — drop it. That is the
 *   wanted answer and it is pinned by a test in each writer's file rather than
 *   left to the shape.
 * - **It is persisted, and it parses from no HTML.** The draft writer stores the
 *   editor's JSON and the validator only checks that a document is a document, so
 *   a reload brings the block back — as unfinished, which is what it is. It has no
 *   `parseHTML` rule at all, so no markup can create one: a paste of a rendered
 *   block brings its words and disappears into them. The only way back is the
 *   draft store's JSON.
 * - **Its one attribute is a random identity.** The live stage is not a document
 *   attribute (it belongs to this page, not to the document), so the node needs
 *   only the key the live map uses. `core/upload-block.ts` is the one definition
 *   of that identity and of the node's name; `imageUsage` reads the same name to
 *   count the block as one reservation against the ten-image ceiling.
 *
 * The React node view is `image-upload/image-upload-block.tsx`; what it shows is
 * derived from the live map by `core/upload-block.ts`'s one pure function.
 */
export const ImageUploadNode = Node.create({
  name: IMAGE_UPLOAD_NODE,
  group: "block",
  atom: true,

  /*
   * The identity, and nothing else. `renderHTML` answers `null` so the attribute
   * never reaches the editor's own DOM — the node's DOM is the node view, and an
   * identity on an element would be a second spelling of a key the document's
   * JSON already owns. `parseHTML` is `null` for the same reason: no element
   * carries this attribute, and the node type refuses every HTML parse rule.
   *
   * The default is `null` rather than a fresh identity, and that is a trap avoided
   * rather than a shortcut: TipTap resolves a `default` function once, when the
   * schema is built, so every block would share one identity and therefore one
   * row of the live map. The insertion writes the identity instead, with
   * `newUploadIdentity()` (`core/upload-block.ts`); a block without one — a
   * hand-edited draft, say — reads as unfinished, which is the honest state for
   * an upload the page is not tracking.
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
   * No HTML input rule, by design (#273). The block's only source is the draft
   * store's JSON; a paste of the rendered row keeps the row's words as text
   * because the sanitiser's whitelist does not keep `data-*`, and even if it did,
   * this empty list is what makes the node unreachable from markup.
   */
  parseHTML() {
    return [];
  },

  /*
   * The DOM a clipboard copy carries, for the one moment ProseMirror serialises
   * a node view. It is deliberately inert: an empty element with a marker that the
   * sanitiser drops on the way back in.
   */
  renderHTML() {
    return ["div", { "data-image-upload": "" }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageUploadBlock);
  },
});
