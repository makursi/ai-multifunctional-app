import "server-only";
import { get, put } from "@vercel/blob";

/**
 * The real store: Vercel Blob, reached through the platform's identity.
 *
 * This is deliberately the only file that imports the SDK. The store is public
 * and that access mode is fixed when the store is created; it is chosen because
 * the exports have to stay portable — a private store can only be read through
 * a function, which would make every exported picture a URL that works only
 * while this site serves it (the decision record is under `docs/adr/`).
 *
 * No read-write token is created or passed: the SDK reads `VERCEL_OIDC_TOKEN`
 * and `BLOB_STORE_ID` from the platform's environment itself, so the credential
 * is short-lived and never reaches this code. Both value names are documented in
 * `apps/web/.env.example`; neither is read here.
 */

/** The bytes of one stored object, and the type the store recorded for them. */
export interface StoredBlob {
  readonly contentType: string;
  readonly body: ReadableStream<Uint8Array>;
}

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
