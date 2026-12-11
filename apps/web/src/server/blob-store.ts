import "server-only";
import { get, list, put } from "@vercel/blob";

import type { StoredObject } from "./image-inventory";
import type { StoredBlob } from "./stored-blob";

/**
 * The real store: Vercel Blob, reached through the platform's identity. It is deliberately
 * the only file that imports the SDK, and the store is public because the exports have to
 * stay portable (`docs/adr/0021-the-rich-text-editor-uploads-its-pictures.md`).
 *
 * No read-write token is created or passed: the SDK reads `VERCEL_OIDC_TOKEN` and
 * `BLOB_STORE_ID` from the platform's environment itself, so the credential is
 * short-lived and never reaches this code; both names are documented in
 * `apps/web/.env.example`.
 */

/** Writes one object under the pathname the write route generated. */
export async function putBlob(
  pathname: string,
  bytes: Uint8Array,
  contentType: string,
): Promise<void> {
  await put(pathname, Buffer.from(bytes), {
    access: "public",
    contentType,
    // The pathname already carries a random identity, and the document keeps
    // it, so the store must not append a second suffix of its own.
    addRandomSuffix: false,
  });
}

/** Reads one object, or `null` when the store does not hold it. */
export async function getBlob(pathname: string): Promise<StoredBlob | null> {
  const result = await get(pathname, { access: "public" });

  // `get` answers a discriminated union on `statusCode`: 200 carries the stream
  // and metadata, 304 is the conditional-request case this route never asks
  // for. Neither 304 nor `null` is content to serve.
  if (result === null || result.statusCode !== 200) return null;

  return { contentType: result.blob.contentType, body: result.stream };
}

/**
 * Lists every object in the store, as the three facts the inventory needs. The SDK pages —
 * one `list` answers at most 1,000 objects and carries a cursor — and its blob shape is
 * mapped here and never leaves this file (`AGENTS.md`, the server layer).
 */
export async function listBlobs(): Promise<readonly StoredObject[]> {
  const objects: StoredObject[] = [];
  let cursor: string | undefined;

  while (true) {
    const page = await list(cursor === undefined ? undefined : { cursor });

    for (const blob of page.blobs) {
      objects.push({
        pathname: blob.pathname,
        size: blob.size,
        uploadedAt: blob.uploadedAt,
      });
    }

    // A `hasMore` without a cursor cannot be followed; stopping with what the
    // store did answer is the only honest answer to a malformed page.
    if (!page.hasMore || page.cursor === undefined) return objects;

    cursor = page.cursor;
  }
}
