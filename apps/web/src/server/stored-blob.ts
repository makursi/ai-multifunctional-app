import "server-only";

/**
 * The bytes of one stored object, and the type the store recorded for them.
 *
 * One type for the one seam. `blob-store.ts` and `fake-blob-store.ts` both answer
 * this shape, and `image-store.ts` hands it back without its caller learning
 * which store answered: a caller that named the fake's or the SDK's own type
 * would know which branch it got, and the substitution would stop being
 * invisible. It is a type-only module, so importing it costs no runtime and the
 * store modules can import it without a cycle through the seam.
 */
export interface StoredBlob {
  readonly contentType: string;
  readonly body: ReadableStream<Uint8Array>;
}
