import type { JSONContent } from "@tiptap/react";
import { describe, expect, it } from "vitest";

import {
  dataImageSources,
  draftImageFile,
  migrateDraftImages,
  type DraftImages,
} from "@/tools/rich-text-editor/editor/migrate-draft";
import type { UploadOutcome } from "@/tools/rich-text-editor/editor/upload-image";

/**
 * A draft written before #270 migrates on open (#280).
 *
 * The pass itself is the testable half: which pictures it finds, one picture at a
 * time in document order, what it does when an upload does not finish, and that a
 * document with nothing to migrate is not touched. The browser half — reading the
 * draft, the editor's transactions, the same-origin request — is `RichTextEditor.tsx`,
 * `migrate-draft.ts`'s editor adapter and the gate's.
 *
 * The seam here is deliberately small: the document is a JSON value and the upload
 * is a function, so every branch of the ticket's acceptance can be held by a Node
 * test without a DOM (`docs/adr/0003-vitest-for-unit-tests.md`). The two base64
 * fixtures are a real PNG and a real GIF rather than arbitrary text, so
 * `draftImageFile` is asked about bytes a picture could really carry.
 */

/** A real PNG, the same 1×1 file the gate hands the page: `pngFile()`. */
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

/** A real GIF, so the second picture's declared type is not the first's. */
const GIF_BASE64 = "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const PNG = `data:image/png;base64,${PNG_BASE64}`;
const GIF = `data:image/gif;base64,${GIF_BASE64}`;

/** The bytes a base64 payload carries, the way the module's decoder reads them. */
function bytesOf(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

/** A document holding one picture per source, in the order the sources are given. */
function documentOf(sources: readonly string[]): JSONContent {
  return {
    type: "doc",
    content: sources.map((src) => ({ type: "image", attrs: { alt: "", src, width: 100 } })),
  };
}

/** The first picture in `document` whose source is `source`, for the fake's rewrite. */
function pictureAt(document: JSONContent, source: string): JSONContent | null {
  if (document.type === "image" && document.attrs?.src === source) return document;

  for (const child of document.content ?? []) {
    const found = pictureAt(child, source);
    if (found !== null) return found;
  }

  return null;
}

/** What one fake pass kept: the document it wrote and the rewrites it made. */
interface FakedImages {
  readonly images: DraftImages;
  readonly document: () => JSONContent;
  readonly rewrites: () => readonly string[];
}

/**
 * A `DraftImages` over a JSON document, which is the shape the page's adapter
 * reduces the editor to. The optional `stopped` is the caller's, because only one
 * case is about the page going away mid-pass.
 */
function fakeImages(document: JSONContent, stopped?: () => boolean): FakedImages {
  const state = structuredClone(document);
  const rewrites: string[] = [];

  const images: DraftImages = {
    replace(source, path) {
      const picture = pictureAt(state, source);
      if (picture === null) return false;

      picture.attrs = { ...picture.attrs, src: path };
      rewrites.push(path);

      return true;
    },
    sources: dataImageSources(state),
    stopped,
  };

  return { document: () => state, images, rewrites: () => rewrites };
}

/** The upload every case injects: it decides its answer from the call's number. */
function answering(answer: (call: number) => UploadOutcome): {
  readonly files: File[];
  readonly upload: (file: File) => Promise<UploadOutcome>;
} {
  const files: File[] = [];

  return {
    files,
    upload: async (file) => {
      files.push(file);

      return answer(files.length);
    },
  };
}

/** The answer a successful upload gives, numbered so two paths are distinct. */
function stored(call: number): UploadOutcome {
  return { kind: "stored", path: `/api/images/${String(call)}.webp` };
}

describe("dataImageSources", () => {
  it("lists the document's inline pictures in document order", () => {
    const document: JSONContent = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "旧草稿" }] },
        { type: "image", attrs: { alt: "第一张", src: PNG } },
        { type: "paragraph", content: [{ type: "text", text: "一段话。" }] },
        { type: "image", attrs: { alt: "第二张", src: GIF } },
      ],
    };

    expect(dataImageSources(document)).toEqual([PNG, GIF]);
  });

  it("finds a picture nested in a block and skips a stored picture's path", () => {
    const document: JSONContent = {
      type: "doc",
      content: [
        { type: "image", attrs: { alt: "存储的", src: "/api/images/stored.webp" } },
        {
          type: "blockquote",
          content: [{ type: "image", attrs: { alt: "旧的", src: PNG } }],
        },
        { type: "imageUpload", attrs: { id: "0b6e2c1d-0000-4000-8000-000000000000" } },
      ],
    };

    expect(dataImageSources(document)).toEqual([PNG]);
  });
});

describe("draftImageFile", () => {
  it("rebuilds the file a picker would have handed over", async () => {
    const file = draftImageFile(PNG);

    if (file === null) throw new Error("the picture's bytes were not rebuilt");

    expect(file.type).toBe("image/png");
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(bytesOf(PNG_BASE64));
  });

  it("answers null for a source that carries no base64 bytes", () => {
    expect(draftImageFile("/api/images/0b6e2c1d-0000-4000-8000-000000000000.webp")).toBeNull();
    expect(draftImageFile("data:image/svg+xml,<svg></svg>")).toBeNull();
    expect(draftImageFile("data:image/png;base64,%%%%")).toBeNull();
  });
});

describe("migrateDraftImages", () => {
  it("uploads every inline picture once, in document order, and writes each path over its source", async () => {
    const faked = fakeImages(documentOf([PNG, GIF]));
    const { files, upload } = answering(stored);

    await migrateDraftImages(faked.images, upload);

    expect(files.map((file) => file.type)).toEqual(["image/png", "image/gif"]);
    expect(faked.rewrites()).toEqual(["/api/images/1.webp", "/api/images/2.webp"]);

    const document = JSON.stringify(faked.document());
    expect(document).not.toContain("data:");
    expect(document).toContain("/api/images/1.webp");
    expect(document).toContain("/api/images/2.webp");
  });

  it("keeps the alt text and the width of the picture it rewrites", async () => {
    const faked = fakeImages({
      type: "doc",
      content: [{ type: "image", attrs: { alt: "照片", src: PNG, width: 50 } }],
    });

    await migrateDraftImages(faked.images, answering(stored).upload);

    expect(faked.document().content?.[0]?.attrs).toEqual({
      alt: "照片",
      src: "/api/images/1.webp",
      width: 50,
    });
  });

  it("leaves a picture whose upload was refused exactly as it was, and the next one still runs", async () => {
    const faked = fakeImages(documentOf([PNG, GIF]));
    const { files, upload } = answering((call) =>
      call === 1 ? { kind: "refused", refusal: "size" } : stored(call),
    );

    await migrateDraftImages(faked.images, upload);

    expect(files).toHaveLength(2);
    const document = faked.document();
    expect(document.content?.[0]?.attrs?.src, "the refused picture keeps its own bytes").toBe(PNG);
    expect(document.content?.[1]?.attrs?.src, "the picture after it still migrates").toBe(
      "/api/images/2.webp",
    );
    expect(faked.rewrites(), "only the stored picture is rewritten").toEqual([
      "/api/images/2.webp",
    ]);
  });

  it("treats an upload that throws as one that did not finish", async () => {
    const faked = fakeImages(documentOf([PNG, GIF]));
    let calls = 0;

    await migrateDraftImages(faked.images, async () => {
      calls += 1;

      if (calls === 1) throw new Error("the request never reached the route");

      return stored(calls);
    });

    expect(calls).toBe(2);
    expect(faked.document().content?.[0]?.attrs?.src).toBe(PNG);
    expect(faked.document().content?.[1]?.attrs?.src).toBe("/api/images/2.webp");
  });

  it("does nothing at all to a document with no data: picture", async () => {
    const document: JSONContent = {
      type: "doc",
      content: [
        { type: "image", attrs: { alt: "存储的", src: "/api/images/stored.webp" } },
        { type: "imageUpload", attrs: { id: "0b6e2c1d-0000-4000-8000-000000000000" } },
      ],
    };
    const faked = fakeImages(document);
    const { files, upload } = answering(stored);

    await migrateDraftImages(faked.images, upload);

    expect(files).toEqual([]);
    expect(faked.rewrites()).toEqual([]);
    expect(JSON.stringify(faked.document())).toBe(JSON.stringify(document));
  });

  it("does not meet a failed picture again, and stops once the page is gone", async () => {
    let alive = true;
    let calls = 0;
    const faked = fakeImages(documentOf([PNG, GIF]), () => !alive);

    await migrateDraftImages(faked.images, async () => {
      calls += 1;
      alive = false;

      return { kind: "unfinished" };
    });

    expect(calls, "the failed picture is attempted once, and the pass then stops").toBe(1);
    expect(faked.rewrites()).toEqual([]);
  });

  it("skips a picture the visitor deleted mid-pass and still runs the rest", async () => {
    const faked = fakeImages(documentOf([PNG, GIF]));
    const images: DraftImages = {
      ...faked.images,
      replace: (source, path) => (source === PNG ? false : faked.images.replace(source, path)),
    };
    const { files, upload } = answering(stored);

    await migrateDraftImages(images, upload);

    expect(files).toHaveLength(2);
    expect(faked.rewrites()).toEqual(["/api/images/2.webp"]);
  });

  it("leaves a data: source that is not base64 alone and still runs the rest", async () => {
    const faked = fakeImages(documentOf(["data:image/svg+xml,<svg></svg>", GIF]));
    const { files, upload } = answering(stored);

    await migrateDraftImages(faked.images, upload);

    expect(files).toHaveLength(1);
    expect(faked.document().content?.[0]?.attrs?.src).toBe("data:image/svg+xml,<svg></svg>");
    expect(faked.document().content?.[1]?.attrs?.src).toBe("/api/images/1.webp");
  });
});
