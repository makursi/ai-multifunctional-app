import { describe, expect, it } from "vitest";

import { GET } from "@/app/api/images/[...pathname]/route";
import { POST } from "@/app/api/images/route";

import {
  PNG_BYTES,
  pngForm,
  readRequest,
  readUploadAnswer,
  uploadRequest,
} from "../../__tests__/fixtures";

/** The two hardening headers every answer from this route carries, by name. */
function hardening(response: Response) {
  return {
    "content-security-policy": response.headers.get("content-security-policy"),
    "x-content-type-options": response.headers.get("x-content-type-options"),
  };
}

/**
 * `GET /api/images/[...pathname]` is the read route: one same-origin GET that streams the
 * stored object, serving image content types only and answering 404 — with the same
 * hardening headers — for anything that is not a stored image
 * (`docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`).
 */
describe("GET /api/images/[...pathname]", () => {
  it("serves a stored picture with a year of caching and the hardening headers", async () => {
    const upload = await POST(uploadRequest(pngForm()));
    const { pathname } = await readUploadAnswer(upload);

    const response = await GET(readRequest(`/api/images/${pathname}`), {
      params: Promise.resolve({ pathname: [pathname] }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(hardening(response)).toEqual({
      "content-security-policy": "default-src 'none'",
      "x-content-type-options": "nosniff",
    });
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it("answers 404 for an object that was never stored, with the same hardening headers", async () => {
    const absent = "00000000-0000-4000-8000-000000000000.png";
    const response = await GET(readRequest(`/api/images/${absent}`), {
      params: Promise.resolve({ pathname: [absent] }),
    });

    expect(response.status).toBe(404);
    expect(hardening(response)).toEqual({
      "content-security-policy": "default-src 'none'",
      "x-content-type-options": "nosniff",
    });
  });

  it("answers 404 for a pathname that cannot name an image", async () => {
    const response = await GET(readRequest("/api/images/notes.txt"), {
      params: Promise.resolve({ pathname: ["notes.txt"] }),
    });

    expect(response.status).toBe(404);
    expect(hardening(response)).toEqual({
      "content-security-policy": "default-src 'none'",
      "x-content-type-options": "nosniff",
    });
  });

  it("answers 404 for a path that climbs out of the store", async () => {
    const response = await GET(readRequest("/api/images/../package.json"), {
      params: Promise.resolve({ pathname: ["..", "package.json"] }),
    });

    expect(response.status).toBe(404);
    expect(hardening(response)).toEqual({
      "content-security-policy": "default-src 'none'",
      "x-content-type-options": "nosniff",
    });
  });
});
