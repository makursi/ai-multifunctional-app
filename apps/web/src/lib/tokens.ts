/**
 * The site's design tokens: a warm monochrome in one engine-agnostic module, and the
 * single source for every colour value this site uses. The values, the ratios they were
 * chosen against and the pairings they are read in are `apps/web/docs/design/colour.md`'s.
 */

export type Scheme = "light" | "dark";

/** Every name this module owns. Both schemes define every one of them. */
export const tokenNames = [
  "canvas",
  "surface",
  "surfaceHover",
  "text",
  "dimmed",
  "placeholder",
  "hairline",
  "highlight",
  "highlightInk",
  "error",
] as const;

export type TokenName = (typeof tokenNames)[number];

/**
 * The palette, light first. Every ratio beside a value is the one it was chosen against,
 * and `apps/web/docs/design/colour.md` carries what each pair is for.
 */
export const tokens: Record<Scheme, Record<TokenName, string>> = {
  light: {
    canvas: "#f7f6f3",
    dimmed: "#6b6862",
    error: "#c92a2a",
    hairline: "#eaeaea",
    highlight: "#e9d391",
    highlightInk: "#111111",
    placeholder: "#75726a",
    surface: "#fbfaf8",
    surfaceHover: "#f2f1ed",
    text: "#111111",
  },
  dark: {
    canvas: "#171614",
    dimmed: "#a5a19a",
    error: "#ff8787",
    hairline: "#313030",
    highlight: "#544730",
    highlightInk: "#edebe8",
    placeholder: "#9a968e",
    surface: "#1f1e1c",
    surfaceHover: "#262523",
    text: "#edebe8",
  },
};

/** `surfaceHover` -> `surface-hover`, so the CSS names read like CSS. */
export function cssName(name: TokenName): string {
  return `--site-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
}

/**
 * WCAG 2.1 relative luminance, from `#rgb` or `#rrggbb`.
 *
 * Deliberately no third-party colour library and no `color-mix`, `oklch` or
 * alpha handling: the values above are opaque sRGB, and a calculator that accepts
 * more than the palette contains would invite a value nobody measured. A form it
 * cannot read throws rather than returning a number.
 */
function luminance(hex: string): number {
  const match = /^#(?<short>[0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  const digits = match?.groups?.short;
  if (digits === undefined) throw new Error(`not an opaque hex colour: ${hex}`);

  const full =
    digits.length === 3
      ? digits
          .split("")
          .map((digit) => digit + digit)
          .join("")
      : digits;

  // Destructured with defaults rather than cast to a tuple: the map returns an
  // array, and an assertion here would be a claim about its length rather than a
  // use of it.
  const [red = 0, green = 0, blue = 0] = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(full.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/**
 * The contrast ratio between two colours, 1:1 to 21:1. Symmetric — the lighter colour is
 * the numerator whichever way round the pair is given — and `Math.max` rather than a sort
 * because `Array#toSorted` is above this project's `lib` target.
 */
export function contrastRatio(one: string, other: string): number {
  const first = luminance(one);
  const second = luminance(other);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

/**
 * The custom properties both schemes are published as, for the layout to emit. Both
 * blocks are emitted rather than one plus a media query, because exactly one mechanism
 * owns the scheme and it is not the operating system; the dark block follows the light
 * one at equal specificity, so the attribute wins on source order
 * (`apps/web/docs/design/colour.md`).
 */
export function tokensCss(): string {
  const block = (scheme: Scheme, indent: string) =>
    tokenNames.map((name) => `${indent}${cssName(name)}: ${tokens[scheme][name]};`).join("\n");

  return [
    ":root {",
    block("light", "  "),
    "}",
    '[data-color-scheme="dark"] {',
    block("dark", "  "),
    "}",
  ].join("\n");
}
