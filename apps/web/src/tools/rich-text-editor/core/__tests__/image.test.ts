import { describe, expect, it } from "vitest";

import {
  DEFAULT_IMAGE_WIDTH,
  asImageWidth,
  imageAltText,
  imageDocumentPath,
  imageDocumentSrc,
  imagePublicUrl,
} from "@/tools/rich-text-editor/core/image";

/**
 * The image node's width rule (#216, #220).
 *
 * The rule is read by two entry points that see different shapes — the node's
 * `parseHTML` reads an element, the HTML writer reads JSON — so the test drives the
 * shared function instead of either caller: a clamp that only one of them applied
 * would still show up here as one number disagreeing with itself.
 */
describe("the image width rule", () => {
  it("reads both forms an HTML attribute can carry", () => {
    expect(asImageWidth("50%")).toBe(50);
    expect(asImageWidth("50")).toBe(50);
    expect(asImageWidth(50)).toBe(50);
    expect(asImageWidth(" 75 % ")).toBe(75);
  });

  it("rounds, then keeps the value inside the measure", () => {
    expect(asImageWidth(50.4)).toBe(50);
    expect(asImageWidth(50.6)).toBe(51);
    expect(asImageWidth(0)).toBe(1);
    expect(asImageWidth(-10)).toBe(1);
    expect(asImageWidth(140)).toBe(100);
    expect(DEFAULT_IMAGE_WIDTH).toBe(100);
  });

  it("answers null for a value that names no number", () => {
    expect(asImageWidth("")).toBeNull();
    expect(asImageWidth("wide")).toBeNull();
    expect(asImageWidth(Number.NaN)).toBeNull();
    expect(asImageWidth(undefined)).toBeNull();
    expect(asImageWidth(true)).toBeNull();
  });
});

/**
 * What remains of an image that cannot be drawn (#220).
 *
 * The HTML sanitiser and the Markdown reader both answer this way, and so does the
 * Markdown reader's inline flattening: the words are the description the visitor
 * can still use, and an image with no alt leaves nothing rather than an empty node.
 */
describe("the refused image's alt text", () => {
  it("keeps the words, and has nothing when the alt is empty or absent", () => {
    expect(imageAltText("一只在海边的猫")).toBe("一只在海边的猫");
    expect(imageAltText("")).toBeNull();
    expect(imageAltText(undefined)).toBeNull();
    expect(imageAltText(null)).toBeNull();
    expect(imageAltText(7)).toBeNull();
  });
});

/**
 * The three spellings of a stored picture (#272).
 *
 * The store answers with a pathname, the document stores the same-origin path,
 * and the two exporters write the absolute public URL. One table walks all three
 * in both directions: the importers read what the exporters write, so a rule
 * that could disagree with itself shows up here as a row that does not come
 * back.
 *
 * The host is a parameter rather than something this module reads. That is the
 * purity the conversion needs: `core/blob-host.ts` is the one module that reads
 * the environment, and the arithmetic below can be held by a table that sets
 * nothing.
 */
describe("the three spellings of a stored picture", () => {
  const HOST = "store.example";

  /** The pathnames a store may answer with: flat, nested, and one with punctuation. */
  const PATHNAMES = ["photo.webp", "images/2026/photo.png", "a.b-c_d.webp"] as const;

  it("walks a pathname to the document path, the absolute URL and back", () => {
    for (const pathname of PATHNAMES) {
      const documentPath = imageDocumentPath(pathname);

      expect(documentPath).toBe(`/api/images/${pathname}`);
      expect(imagePublicUrl(documentPath, HOST)).toBe(`https://${HOST}/${pathname}`);
      expect(imageDocumentSrc(imagePublicUrl(documentPath, HOST), HOST)).toBe(documentPath);
      expect(imageDocumentSrc(documentPath, HOST)).toBe(documentPath);
    }
  });

  it("keeps a leading slash out of the path it joins", () => {
    expect(imageDocumentPath("/photo.webp")).toBe("/api/images/photo.webp");
  });

  it("falls back to the same-origin path when no host is configured", () => {
    const documentPath = imageDocumentPath("photo.webp");

    expect(imagePublicUrl(documentPath, null)).toBe(documentPath);
    expect(imagePublicUrl(documentPath, null)).not.toContain("undefined");
    expect(imageDocumentSrc(documentPath, null)).toBe(documentPath);
    // Without the host there is no way to know an absolute URL is ours.
    expect(imageDocumentSrc(`https://${HOST}/photo.webp`, null)).toBeNull();
  });

  it("does not take another host's absolute URL for one of ours", () => {
    expect(imageDocumentSrc("https://elsewhere.example/photo.webp", HOST)).toBeNull();
    expect(imageDocumentSrc(`http://${HOST}/photo.webp`, HOST)).toBeNull();
  });

  it("leaves a data: source and a foreign URL alone in both directions", () => {
    const dataUrl = "data:image/png;base64,iVBORw0KGgo=";
    const foreign = "https://elsewhere.example/photo.webp";

    expect(imagePublicUrl(dataUrl, HOST)).toBe(dataUrl);
    expect(imageDocumentSrc(dataUrl, HOST)).toBeNull();
    expect(imagePublicUrl(foreign, HOST)).toBe(foreign);
  });

  it("answers null for a source that names no picture of ours", () => {
    expect(imageDocumentSrc(undefined, HOST)).toBeNull();
    expect(imageDocumentSrc(7, HOST)).toBeNull();
    expect(imageDocumentSrc("/api/images/", HOST)).toBeNull();
  });
});
