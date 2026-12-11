import "server-only";

/**
 * The bytes of one stored object, and the type the store recorded for them. One type for
 * the one seam: both stores answer this shape and `image-store.ts` hands it back without
 * its caller learning which store answered — a caller that named the fake's or the SDK's
 * own type would know which branch it got. It is type-only, so importing it costs no
 * runtime and the store modules can import it without a cycle through the seam.
 */
export interface StoredBlob {
  readonly contentType: string;
  readonly body: ReadableStream<Uint8Array>;
}
