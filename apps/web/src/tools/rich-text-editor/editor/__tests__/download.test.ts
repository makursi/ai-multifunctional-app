import { describe, expect, it } from "vitest";

import { imageDownloadFile } from "@/tools/rich-text-editor/editor/download";

/**
 * What 下载图片 writes for each spelling of a picture: the bytes a `data:` URL carries, decoded in the page, and the
 * same-origin path fetched through the read route. The `fetch` is injected, so no test opens a socket.
 */

/** The bytes the fake read route serves; nothing here decodes them. */
const STORED_BYTES = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0x20]);

/** A same-origin path as the document stores it. */
const STORED_PATH = "/api/images/0b6e2c1d-0000-4000-8000-000000000000.webp";

/** A `fetch` that answers `bytes` as `type`, and remembers what it was asked. */
function answering(
  bytes: Uint8Array<ArrayBuffer>,
  type: string,
  status = 200,
): { readonly calls: (RequestInfo | URL)[]; readonly fetch: typeof fetch } {
  const calls: (RequestInfo | URL)[] = [];

  return {
    calls,
    fetch: async (input) => {
      calls.push(input);

      return new Response(bytes, { headers: { "Content-Type": type }, status });
    },
  };
}

/** A `fetch` that fails the way a dead connection does: a rejection, no answer. */
const droppedFetch: typeof fetch = async () => {
  throw new TypeError("fetch failed");
};

describe("imageDownloadFile", () => {
  it("fetches a stored picture's own path and names the file from the alt text", async () => {
    const answer = answering(STORED_BYTES, "image/webp");

    const file = await imageDownloadFile("照片", STORED_PATH, { fetch: answer.fetch });

    // The path is requested as the document spells it, so the request cannot leave
    // this origin.
    expect(answer.calls).toEqual([STORED_PATH]);
    if (file === null) throw new Error("a stored picture produced no file to write");

    expect(file.blob.type).toBe("image/webp");
    expect(new Uint8Array(await file.blob.arrayBuffer())).toEqual(STORED_BYTES);
    expect(file.fileName).toMatch(/^照片-\d{4}-\d{2}-\d{2}\.webp$/u);
  });

  it("writes a data URL's own bytes without a request, exactly as before", async () => {
    const answer = answering(STORED_BYTES, "image/png");

    const file = await imageDownloadFile("照片", "data:image/png;base64,YWJj", {
      fetch: answer.fetch,
    });

    expect(answer.calls).toEqual([]);
    if (file === null) throw new Error("a data URL produced no file to write");

    expect(file.blob.type).toBe("image/png");
    expect(new Uint8Array(await file.blob.arrayBuffer())).toEqual(new TextEncoder().encode("abc"));
    expect(file.fileName).toMatch(/^照片-\d{4}-\d{2}-\d{2}\.png$/u);
  });

  it("answers null for a source that is neither spelling, and asks for nothing", async () => {
    const answer = answering(STORED_BYTES, "image/png");

    expect(
      await imageDownloadFile("照片", "https://example.com/photo.png", { fetch: answer.fetch }),
    ).toBeNull();
    expect(answer.calls).toEqual([]);
  });

  it("answers null for a data URL it cannot decode, as before", async () => {
    const answer = answering(STORED_BYTES, "image/png");

    expect(
      await imageDownloadFile("照片", "data:image/png;base64", { fetch: answer.fetch }),
    ).toBeNull();
    expect(answer.calls).toEqual([]);
  });

  it("answers null when the read route has no picture at that path", async () => {
    const answer = answering(new Uint8Array(), "image/png", 404);

    expect(await imageDownloadFile("照片", STORED_PATH, { fetch: answer.fetch })).toBeNull();
  });

  it("answers null when the fetch fails, rather than rejecting", async () => {
    expect(await imageDownloadFile("照片", STORED_PATH, { fetch: droppedFetch })).toBeNull();
  });
});
