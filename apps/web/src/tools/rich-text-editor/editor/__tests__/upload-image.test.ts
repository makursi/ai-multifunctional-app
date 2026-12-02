import { describe, expect, it } from "vitest";

import type { UploadStage } from "@/tools/rich-text-editor/core/upload-block";
import { uploadImageFile, requestUpload } from "@/tools/rich-text-editor/editor/upload-image";

/**
 * The upload request and the answer it maps (#274).
 *
 * Everything here is the wire, not the encoding: the bytes handed in have already
 * been normalised by the browser half, and `requestUpload` only has to put them in
 * one multipart part named `file`, send them to this origin, and turn the route's
 * answer into the three states the block can paint — stored, refused by one of
 * admission's four rules, or unfinished. The `fetch` is injected exactly so these
 * tests open no socket: the assertions are about the request that would leave and
 * the answer that would come back, not about a server this machine has to run.
 *
 * The status mapping is the route's own vocabulary: 413 is a file over its format's
 * ceiling (`size`), 415 is not one of the four formats (`type`), and everything the
 * visitor cannot act on — 403, 400, a 5xx, a dropped connection — is the same
 * unfinished state a closed page leaves. A refusal must name the rule that was
 * broken; a status no sentence names must not borrow another rule's words.
 */

/** One multipart call a fake `fetch` was asked to make. */
interface FetchCall {
  readonly input: RequestInfo | URL;
  readonly init: RequestInit | undefined;
}

/** A `fetch` that answers from `answer` and remembers each call, without a socket. */
function fakeFetch(answer: () => Response): {
  readonly calls: FetchCall[];
  readonly fetch: typeof fetch;
} {
  const calls: FetchCall[] = [];

  return {
    calls,
    fetch: async (input, init) => {
      calls.push({ init, input });
      return answer();
    },
  };
}

/** A `fetch` that answers `status`, with `body` as JSON. */
function answering(
  status: number,
  body: unknown = {},
): { readonly calls: FetchCall[]; readonly fetch: typeof fetch } {
  return fakeFetch(() => Response.json(body, { status }));
}

/** The bytes this file uploads. Deliberately not a real image: nothing here decodes. */
const BYTES = new Blob(["a picture's worth of bytes"], { type: "image/webp" });

/** A `fetch` that fails the way a dead connection does: a rejection, no answer. */
const droppedFetch: typeof fetch = async () => {
  throw new TypeError("fetch failed");
};

describe("requestUpload", () => {
  it("posts one multipart part named file to this origin and answers the stored path", async () => {
    const { calls, fetch } = answering(200, {
      path: "/api/images/0b6e2c1d-0000-4000-8000-000000000000.webp",
      pathname: "0b6e2c1d-0000-4000-8000-000000000000.webp",
    });

    const outcome = await requestUpload(BYTES, { fetch });

    expect(outcome).toEqual({
      kind: "stored",
      path: "/api/images/0b6e2c1d-0000-4000-8000-000000000000.webp",
    });
    expect(calls).toHaveLength(1);

    const [call] = calls;
    // The endpoint is this origin's own route: a relative URL cannot leave it.
    expect(call?.input).toBe("/api/images");
    expect(call?.init?.method).toBe("POST");
    // The browser writes the multipart boundary itself; a hand-declared content
    // type would leave the server unable to parse the body.
    expect(call?.init?.headers).toBeUndefined();

    const form = call?.init?.body;
    expect(form).toBeInstanceOf(FormData);
    if (!(form instanceof FormData)) throw new Error("the request body is not a form");

    expect([...form.keys()]).toEqual(["file"]);

    const part = form.get("file");
    expect(part).toBeInstanceOf(Blob);
    if (!(part instanceof Blob)) throw new Error("the form has no file part");

    expect(part.type).toBe("image/webp");
    expect(await part.text()).toBe("a picture's worth of bytes");
  });

  it("maps a file over its format's ceiling to the size sentence", async () => {
    const { fetch } = answering(413);

    expect(await requestUpload(BYTES, { fetch })).toEqual({ kind: "refused", refusal: "size" });
  });

  it("maps a body that is not one of the four formats to the type sentence", async () => {
    const { fetch } = answering(415);

    expect(await requestUpload(BYTES, { fetch })).toEqual({ kind: "refused", refusal: "type" });
  });

  it("treats a foreign-origin refusal as unfinished, not as a rule the file broke", async () => {
    // 403 is the route refusing the request's Origin. None of admission's four
    // sentences names that rule, and the visitor cannot change their file to fix
    // it, so it is the same terminal answer as a dead connection. It must not be
    // painted as "too large" or "not an image": that would send them to convert a
    // picture that was never the problem.
    const { fetch } = answering(403);

    expect(await requestUpload(BYTES, { fetch })).toEqual({ kind: "unfinished" });
  });

  it("treats a server failure or a dropped connection as unfinished", async () => {
    for (const status of [500, 503]) {
      const { fetch } = answering(status);

      expect(await requestUpload(BYTES, { fetch })).toEqual({ kind: "unfinished" });
    }

    expect(await requestUpload(BYTES, { fetch: droppedFetch })).toEqual({ kind: "unfinished" });
  });

  it("treats an answer with no path as unfinished rather than storing a hole", async () => {
    const { fetch } = answering(200, { pathname: "only-the-pathname.webp" });

    expect(await requestUpload(BYTES, { fetch })).toEqual({ kind: "unfinished" });
  });

  it("hands the caller's abort signal to fetch, so an upload can be cancelled", async () => {
    const controller = new AbortController();
    const { calls, fetch } = answering(200, {
      path: "/api/images/abc.webp",
      pathname: "abc.webp",
    });

    await requestUpload(BYTES, { fetch, signal: controller.signal });

    expect(calls[0]?.init?.signal).toBe(controller.signal);
  });
});

describe("uploadImageFile", () => {
  it("refuses a file admission would not keep before any bytes leave", async () => {
    const { calls, fetch } = answering(200, { path: "/api/images/never.webp" });
    const file = new File([new TextEncoder().encode("this is not an image at all")], "notes.txt", {
      type: "text/plain",
    });

    const outcome = await uploadImageFile(file, { count: 0, totalBytes: 0 }, { fetch });

    expect(outcome).toEqual({ kind: "refused", refusal: "type" });
    // The refusal came from the sixteen-byte head, not from the server: no request
    // was made and nothing crossed the wire.
    expect(calls).toHaveLength(0);
  });
});

/**
 * The three stages the block paints (#273), reported by the half that is in them
 * (#274, wired by #275).
 *
 * The block's words are `core/copy.ts`'s and the reducer is `editor/insert-image.ts`'s;
 * what this module owns is *when* each word is true. Reading is the head coming off
 * the disk, normalising is the picture being brought inside the upload's size, and
 * uploading is the bytes leaving. Each phase reports its own, so a direct
 * `requestUpload` caller still gets the sending word — and a file admission refuses
 * never reaches normalising, which is why the block says 读取中 and then its rule's
 * sentence rather than a stage it was never in.
 */
/**
 * A file whose sixteen-byte head is a PNG's, so admission keeps it.
 *
 * The body is zeros: nothing in these tests decodes it, and the one that does get as
 * far as normalising is answered by the runner's missing codec rather than by these
 * bytes.
 */
function pngFile(): File {
  const bytes = new Uint8Array(32);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  return new File([bytes], "photo.png", { type: "image/png" });
}

describe("the stage each phase reports", () => {
  it("names reading before the head is read and normalising after admission", async () => {
    const stages: UploadStage[] = [];
    // This runner has no image codec, so the normalisation that follows answers
    // failed and the upload ends unfinished without a socket.
    const { calls, fetch } = answering(200, { path: "/api/images/never.webp" });

    const outcome = await uploadImageFile(
      pngFile(),
      { count: 0, totalBytes: 0 },
      {
        fetch,
        onStage: (stage) => stages.push(stage),
      },
    );

    expect(outcome).toEqual({ kind: "unfinished" });
    expect(stages).toEqual(["reading", "normalising"]);
    expect(calls).toHaveLength(0);
  });

  it("names only reading when admission refuses the file before normalising", async () => {
    const stages: UploadStage[] = [];
    const { fetch } = answering(200, { path: "/api/images/never.webp" });
    const file = new File(["not an image"], "notes.txt", { type: "text/plain" });

    await uploadImageFile(
      file,
      { count: 0, totalBytes: 0 },
      {
        fetch,
        onStage: (stage) => stages.push(stage),
      },
    );

    expect(stages).toEqual(["reading"]);
  });

  it("names uploading before the request leaves", async () => {
    const stages: UploadStage[] = [];
    const { fetch } = answering(200, { path: "/api/images/abc.webp" });

    await requestUpload(BYTES, { fetch, onStage: (stage) => stages.push(stage) });

    expect(stages).toEqual(["uploading"]);
  });
});
