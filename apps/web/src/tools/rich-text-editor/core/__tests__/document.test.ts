import type { JSONContent } from "@tiptap/react";
import { describe, expect, it } from "vitest";

import {
  EMPTY_DOCUMENT,
  documentTitle,
  isEmptyDocument,
} from "@/tools/rich-text-editor/core/document";
import { IMAGE_UPLOAD_NODE } from "@/tools/rich-text-editor/core/upload-block";

/**
 * The document's title and its emptiness (#211).
 *
 * `isEmptyDocument` is the question the import confirmation asks before replacing
 * a draft, so the fixtures below are the cases a visitor's draft can be in: the
 * starting two empty blocks, a title with an empty body, whitespace, a rule, and
 * an empty heading that is not a title.
 */

const text = (value: string): JSONContent => ({ text: value, type: "text" });

const documentOf = (...content: JSONContent[]): JSONContent => ({ content, type: "doc" });

describe("isEmptyDocument", () => {
  it("treats the starting document as empty", () => {
    expect(isEmptyDocument(EMPTY_DOCUMENT)).toBe(true);
  });

  it("counts text in the title or the body as content", () => {
    expect(
      isEmptyDocument(
        documentOf({ attrs: { level: 1 }, content: [text("标题")], type: "heading" }),
      ),
    ).toBe(false);
    expect(isEmptyDocument(documentOf({ content: [text("正文")], type: "paragraph" }))).toBe(false);
  });

  it("does not count whitespace or an empty heading", () => {
    expect(
      isEmptyDocument(
        documentOf(
          { attrs: { level: 1 }, type: "heading" },
          { content: [text("   ")], type: "paragraph" },
        ),
      ),
    ).toBe(true);
  });

  it("counts a block the visitor placed, such as a rule", () => {
    expect(isEmptyDocument(documentOf({ type: "horizontalRule" }))).toBe(false);
  });

  it("looks inside containers", () => {
    expect(
      isEmptyDocument(
        documentOf({
          content: [
            { content: [{ content: [text("引用")], type: "paragraph" }], type: "blockquote" },
          ],
          type: "blockquote",
        }),
      ),
    ).toBe(false);
  });
});

describe("documentTitle", () => {
  it("is the first heading's words, and only the first one", () => {
    expect(
      documentTitle(
        documentOf(
          { content: [text("第一个")], type: "paragraph" },
          { attrs: { level: 2 }, content: [text("标题")], type: "heading" },
          { attrs: { level: 1 }, content: [text("不是它")], type: "heading" },
        ),
      ),
    ).toBe("标题");
  });

  it("is empty when there is no heading", () => {
    expect(documentTitle(documentOf({ content: [text("正文")], type: "paragraph" }))).toBe("");
  });
});

/**
 * An image is content, so replacing a draft that holds one has to ask (#216).
 *
 * `isEmptyDocument` is the only thing standing between an import and losing what the
 * visitor placed, and a picture is exactly the kind of thing a document can lose
 * without a word: it paints nothing in the text, so a "does it say anything" walk
 * that reads words alone answers no. The image is a leaf with no text of its own,
 * which is why it needs its own case rather than falling out of the paragraph ones.
 */
describe("an image in the document", () => {
  const image = {
    attrs: { alt: "一张图", src: "data:image/png;base64,AA==", width: 100 },
    type: "image",
  } as const;

  it("counts as content, in the body or on its own", () => {
    expect(
      isEmptyDocument(
        documentOf({ attrs: { level: 1 }, type: "heading" }, image, { type: "paragraph" }),
      ),
    ).toBe(false);
    expect(isEmptyDocument(documentOf(image))).toBe(false);
  });
});

/**
 * An upload block is not content (#273).
 *
 * The reverse of the image case, and the same question underneath: would an
 * import lose something the visitor placed? A block is a picture that is not
 * there yet — a chosen file the page never finished sending — so a document
 * holding nothing but one is as empty as the document before the choice, and the
 * import asks no question. The walk answers this by not counting a leaf as
 * content; the spec names the rule, and this test is what keeps a future leaf
 * rule from quietly making the block content.
 */
describe("an upload block in the document", () => {
  const block: JSONContent = { attrs: { id: "upload-1" }, type: IMAGE_UPLOAD_NODE };

  it("does not count as content on its own", () => {
    expect(isEmptyDocument(documentOf(block))).toBe(true);
  });

  it("does not count beside the starting empty blocks", () => {
    expect(
      isEmptyDocument(
        documentOf({ attrs: { level: 1 }, type: "heading" }, block, { type: "paragraph" }),
      ),
    ).toBe(true);
  });
});
