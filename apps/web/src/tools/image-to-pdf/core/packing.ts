import { zlibSync } from "fflate";

/**
 * RGBA pixels in, a PDF image stream's samples out: packed RGB composited onto
 * white page paper, optionally zlib-wrapped for `/FlateDecode`, with no canvas or
 * DOM in the loop (`apps/web/src/tools/image-to-pdf/rules.md`).
 */

/**
 * Pack RGBA samples into the RGB triples a `/DeviceRGB` image stream carries,
 * resolving transparency as ink over paper (`apps/web/src/tools/image-to-pdf/rules.md`).
 *
 * `rgba` must be exactly `width * height * 4` bytes.
 */
export function packRgb(rgba: Uint8Array, width: number, height: number): Uint8Array<ArrayBuffer> {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError(
      `packRgb needs positive integer dimensions, got ${String(width)}x${String(height)}`,
    );
  }

  const pixels = width * height;
  if (rgba.byteLength !== pixels * 4) {
    throw new RangeError(
      `packRgb needs RGBA samples (${String(pixels * 4)} bytes) for ${String(width)}x${String(height)}, got ${String(rgba.byteLength)}`,
    );
  }

  const view = new DataView(rgba.buffer, rgba.byteOffset, rgba.byteLength);
  const rgb = new Uint8Array(pixels * 3);

  for (let pixel = 0; pixel < pixels; pixel += 1) {
    const source = pixel * 4;
    const alpha = view.getUint8(source + 3) / 255;
    const paper = 255 * (1 - alpha);
    const target = pixel * 3;

    rgb[target] = Math.round(view.getUint8(source) * alpha + paper);
    rgb[target + 1] = Math.round(view.getUint8(source + 1) * alpha + paper);
    rgb[target + 2] = Math.round(view.getUint8(source + 2) * alpha + paper);
  }

  return rgb;
}

/**
 * The packed samples, zlib-wrapped: PDF's `/FlateDecode` is zlib rather than raw
 * deflate, and the stream carries no `/DecodeParms`, because the samples are
 * written with no predictor (`apps/web/src/tools/image-to-pdf/rules.md`).
 */
export function flateRgb(rgba: Uint8Array, width: number, height: number): Uint8Array<ArrayBuffer> {
  // `new Uint8Array` copies a view into a plain ArrayBuffer: the writer transfers
  // it, and `fflate`'s typed answer is not narrowed to one buffer type.
  return new Uint8Array(zlibSync(packRgb(rgba, width, height)));
}
