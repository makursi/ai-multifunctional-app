import type { ImageKind } from "../core/admission";
import { encodeWins, normalisesType, targetDimensions } from "../core/normalise";

/**
 * The browser half of normalisation: decode, draw, re-encode (#274).
 *
 * This is deliberately the only file in the Tool that touches `createImageBitmap`
 * or a canvas. The decisions it asks about — the target size, whether the encode
 * paid, whether the format is normalised at all — are `core/normalise.ts`'s, so
 * they can be held by a Node test; what is left here is the platform's codec, which
 * no unit test in this repository can run (`docs/adr/0003-vitest-for-unit-tests.md`).
 *
 * The re-encode is conditional. A WebP larger than the file the visitor chose is
 * not an improvement, and neither is one of exactly the same size: both spend a
 * decode and a lossy generation to save nothing, so the original is what goes to
 * the server. GIF never reaches the canvas at all: its ceiling is what keeps it
 * small, and flattening an animation would lose the one thing the format carries.
 *
 * Every expected failure answers a discriminated result instead of throwing: a
 * file whose first bytes named an image but whose body the browser cannot decode
 * is a truncated or corrupt picture, and the caller's answer is the block's
 * unfinished state, not an unhandled rejection.
 */

/**
 * The quality the WebP encoder is asked for.
 *
 * The spec fixes the cap and the format, not this number. 0.8 is the point where a
 * 1600 px picture still reads as itself on a dense display while the bytes stay in
 * the hundreds of kilobytes, which is the whole reason this step exists; raising
 * it spends the store's free tier for a difference the canvas does not show.
 */
const WEBP_QUALITY = 0.8;

/** The format the still-image encode writes. */
const WEBP_TYPE = "image/webp";

/** What normalisation answers: bytes ready for the request, or a failed decode. */
export type NormalisedImage =
  | { readonly kind: "ready"; readonly bytes: Blob }
  | { readonly kind: "failed" };

/**
 * The bytes one admitted file is uploaded as.
 *
 * `type` is the format admission sniffed, never the browser's declaration: it is
 * what decides whether the file is normalised at all. A GIF comes back exactly as
 * it arrived; every other format is decoded, drawn at {@link targetDimensions} and
 * encoded, and only a strictly smaller encode replaces the original.
 */
export async function normaliseImage(file: Blob, type: ImageKind): Promise<NormalisedImage> {
  if (!normalisesType(type)) return { kind: "ready", bytes: file };

  let bitmap: ImageBitmap;

  try {
    bitmap = await createImageBitmap(file);
  } catch {
    // The bytes passed the sixteen-byte sniff but are not a decodable picture:
    // there is nothing to draw, and the caller's answer is "did not finish".
    return { kind: "failed" };
  }

  try {
    const target = targetDimensions({ height: bitmap.height, width: bitmap.width });

    const canvas = document.createElement("canvas");
    canvas.width = target.width;
    canvas.height = target.height;

    const context = canvas.getContext("2d");
    if (context === null) return { kind: "failed" };

    // Squash or stretch to the target: `drawImage` with both sizes keeps the
    // aspect ratio the target already preserved, and the rounded short edge is
    // one pixel's difference, not a distortion.
    context.drawImage(bitmap, 0, 0, target.width, target.height);

    const encoded = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, WEBP_TYPE, WEBP_QUALITY);
    });

    if (encoded === null) return { kind: "failed" };

    return encodeWins(file.size, encoded.size)
      ? { kind: "ready", bytes: encoded }
      : { kind: "ready", bytes: file };
  } catch {
    // A canvas that cannot be created or encoded (a lost context, an exhausted
    // allocation) is the same answer as a decode that failed.
    return { kind: "failed" };
  } finally {
    // The decoded bitmap holds its own copy of the pixels; a reader that is done
    // with it should free them rather than wait for the garbage collector.
    bitmap.close();
  }
}
