import { describe, expect, it } from "vitest";

import { POST } from "@/app/api/images/route";
import { MAX_GIF_BYTES, MAX_IMAGE_BYTES } from "@/tools/rich-text-editor/core/admission";

import { ORIGIN, UPLOAD_URL, pngForm, readUploadAnswer, uploadRequest } from "./fixtures";

/**
 * `POST /api/images` is the write route: multipart, one part named `file`. It re-validates
 * everything the editor validated, because a script with the endpoint's URL can send
 * anything, and answers with the pathname the store returned plus the same-origin path the
 * document keeps (`docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`).
 */
describe("POST /api/images", () => {
  it("refuses a request whose Origin is another site", async () => {
    const response = await POST(uploadRequest(pngForm(), "https://elsewhere.example"));

    expect(response.status).toBe(403);
  });

  it("answers 400 when the part named file is not there", async () => {
    const response = await POST(uploadRequest(new FormData()));

    expect(response.status).toBe(400);
  });

  it("refuses bytes that are not one of the four image formats", async () => {
    const form = new FormData();
    form.set(
      "file",
      new File([new TextEncoder().encode("%PDF-1.7\n")], "notes.pdf", {
        type: "application/pdf",
      }),
    );

    const response = await POST(uploadRequest(form));

    expect(response.status).toBe(415);
  });

  it("refuses a file over the per-file ceiling", async () => {
    const bytes = new Uint8Array(MAX_IMAGE_BYTES + 1);
    // A PNG signature keeps this a size refusal rather than a type refusal.
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    const form = new FormData();
    form.set("file", new File([bytes], "huge.png", { type: "image/png" }));

    const response = await POST(uploadRequest(form));

    expect(response.status).toBe(413);
  });

  it("keeps a GIF to its own smaller ceiling", async () => {
    const bytes = new Uint8Array(MAX_GIF_BYTES + 1);
    bytes.set(new TextEncoder().encode("GIF89a"));

    const form = new FormData();
    form.set("file", new File([bytes], "loop.gif", { type: "image/gif" }));

    const response = await POST(uploadRequest(form));

    expect(response.status).toBe(413);
  });

  it("refuses a declared body far over the request ceiling before parsing it", async () => {
    // `formData()` would buffer the whole body; a declared length this far over
    // the largest admitted file is refused without reading it.
    const request = new Request(UPLOAD_URL, {
      method: "POST",
      headers: { origin: ORIGIN, "content-length": String(7 * 1024 * 1024) },
      body: new Uint8Array(0),
    });

    const response = await POST(request);

    expect(response.status).toBe(413);
  });

  it("answers the pathname and the same-origin path for a good file", async () => {
    const response = await POST(uploadRequest(pngForm()));

    expect(response.status).toBe(200);

    const body = await readUploadAnswer(response);

    // The suffix is random and the extension is the one the sniffed type
    // implies, which is what makes the store unenumerable.
    expect(body.pathname).toMatch(/^[0-9a-f-]{36}\.png$/);
    expect(body.path).toBe(`/api/images/${body.pathname}`);
  });
});
