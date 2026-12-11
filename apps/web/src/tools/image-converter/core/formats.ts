/**
 * The formats this Tool can read and write.
 *
 * One table, read by the UI (labels), the naming code (extensions) and the
 * encoder registry (mime types), so a format cannot be spelled three ways.
 */
export type ImageFormat = "png" | "jpeg" | "webp" | "avif" | "bmp";

export type FormatSpec = {
  format: ImageFormat;
  label: string;
  mime: string;
  extension: string;
  /** Whether the format can carry an alpha channel. */
  alpha: boolean;
  /**
   * The quality this format is encoded at: 50 for AVIF and 75 for the rest, because
   * libavif's 50 is roughly libwebp's and MozJPEG's 75
   * (`docs/adr/0010-no-output-settings.md`).
   */
  quality: number;
};

/**
 * What transparent pixels become when the target format cannot carry alpha: pure
 * white, a pixel in the visitor's own file rather than a surface of the site
 * (`docs/adr/0010-no-output-settings.md`).
 */
export const flattenBackground = "#ffffff";

export const formatSpecs: Record<ImageFormat, FormatSpec> = {
  png: {
    format: "png",
    label: "PNG",
    mime: "image/png",
    extension: "png",
    alpha: true,
    quality: 75,
  },
  jpeg: {
    format: "jpeg",
    label: "JPEG",
    mime: "image/jpeg",
    extension: "jpg",
    alpha: false,
    quality: 75,
  },
  webp: {
    format: "webp",
    label: "WebP",
    mime: "image/webp",
    extension: "webp",
    alpha: true,
    quality: 75,
  },
  avif: {
    format: "avif",
    label: "AVIF",
    mime: "image/avif",
    extension: "avif",
    alpha: true,
    quality: 50,
  },
  bmp: {
    format: "bmp",
    label: "BMP",
    mime: "image/bmp",
    extension: "bmp",
    alpha: false,
    quality: 75,
  },
};

/** The order the UI offers them in: the useful ones first. */
export const imageFormats: ImageFormat[] = ["png", "jpeg", "webp", "avif", "bmp"];
