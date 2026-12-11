import type { ImageKind } from "../core/admission";
import { encodeWins, normalisesType, targetDimensions } from "../core/normalise";

/**
 * The browser half of normalisation: decode, draw, re-encode — the only file in the Tool that
 * touches `createImageBitmap` or a canvas, so the platform's codec stays here and
 * `core/normalise.ts` holds the decisions a Node test can run.
 *
 * Every expected failure answers a discriminated result instead of throwing
 * (`docs/adr/0003-vitest-for-unit-tests.md`).
 */

/**
 * The quality the WebP encoder is asked for: 0.8 keeps a 1600 px picture legible on a dense
 * display while the bytes stay in the hundreds of kilobytes.
 */
const WEBP_QUALITY = 0.8;

/** The format the still-image encode writes. */
const WEBP_TYPE = "image/webp";

/** What normalisation answers: bytes ready for the request, or a failed decode. */
export type NormalisedImage =
  | { readonly kind: "ready"; readonly bytes: Blob }
  | { readonly kind: "failed" };

/**
 * The bytes one admitted file is uploaded as: `type` is what admission sniffed, never the
 * browser's declaration; GIF passes through, every other format is decoded, drawn at the
 * target size and encoded, and only a strictly smaller encode wins.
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
