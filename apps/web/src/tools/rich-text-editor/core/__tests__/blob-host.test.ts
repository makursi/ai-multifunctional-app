import { afterEach, describe, expect, it, vi } from "vitest";

import {
  exportImageSrc,
  importImageSrc,
  publicImageHost,
} from "@/tools/rich-text-editor/core/blob-host";

/**
 * The one reader of the public store host (#272).
 *
 * The two exporters and the two importers all need the store's public host, and
 * the writers run in the browser, so the value is a `NEXT_PUBLIC_*` variable
 * that Next inlines at build time. Every case here sets the value it needs: a
 * test that read this machine's environment would pass or fail by machine.
 *
 * The failure this file exists for is the one that reads plausibly in a diff and
 * is a lie in a download: an export that writes `https://undefined/<pathname>`
 * when the host is not configured. The fallback is the same-origin path the
 * document already holds.
 */
describe("the public store host", () => {
  const HOST = "store.example";
  const DOCUMENT_PATH = "/api/images/photo.webp";
  const PUBLIC_URL = `https://${HOST}/photo.webp`;

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reads the host the build inlined", () => {
    vi.stubEnv("NEXT_PUBLIC_BLOB_HOST", HOST);

    expect(publicImageHost()).toBe(HOST);
  });

  it("writes the absolute public URL when the host is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_BLOB_HOST", HOST);

    expect(exportImageSrc(DOCUMENT_PATH)).toBe(PUBLIC_URL);
    expect(importImageSrc(PUBLIC_URL)).toBe(DOCUMENT_PATH);
  });

  it("falls back to the same-origin path when the host is unset", () => {
    vi.stubEnv("NEXT_PUBLIC_BLOB_HOST", undefined);

    expect(publicImageHost()).toBeNull();
    expect(exportImageSrc(DOCUMENT_PATH)).toBe(DOCUMENT_PATH);
    expect(exportImageSrc(DOCUMENT_PATH)).not.toContain("undefined");
    expect(importImageSrc(DOCUMENT_PATH)).toBe(DOCUMENT_PATH);
    expect(importImageSrc(PUBLIC_URL)).toBeNull();
  });

  it("treats a blank value as unset", () => {
    vi.stubEnv("NEXT_PUBLIC_BLOB_HOST", "   ");

    expect(publicImageHost()).toBeNull();
    expect(exportImageSrc(DOCUMENT_PATH)).toBe(DOCUMENT_PATH);
  });

  it("tolerates an origin or a trailing slash in the configured value", () => {
    vi.stubEnv("NEXT_PUBLIC_BLOB_HOST", `https://${HOST}/`);

    expect(exportImageSrc(DOCUMENT_PATH)).toBe(PUBLIC_URL);
    expect(importImageSrc(PUBLIC_URL)).toBe(DOCUMENT_PATH);
  });

  it("leaves a data: source as it is", () => {
    vi.stubEnv("NEXT_PUBLIC_BLOB_HOST", HOST);

    const dataUrl = "data:image/png;base64,iVBORw0KGgo=";

    expect(exportImageSrc(dataUrl)).toBe(dataUrl);
    expect(importImageSrc(dataUrl)).toBeNull();
  });
});
