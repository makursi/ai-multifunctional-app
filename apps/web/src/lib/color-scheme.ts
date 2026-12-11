import type { Scheme } from "@/lib/tokens";

/**
 * The colour scheme, and who writes it: one module for one owner — resolved before the
 * first paint, written to one attribute on `<html>`, and read afterwards from the
 * document (`docs/adr/0017-the-site-owns-the-colour-scheme.md`).
 *
 * The head script is a string that cannot import this module, so the storage key is
 * interpolated from here rather than typed twice, and the parse is a pure function.
 */

/** The one key, and the one attribute. Both are this site's. */
export const SCHEME_STORAGE_KEY = "toolbox-color-scheme";
export const SCHEME_ATTRIBUTE = "data-color-scheme";

/**
 * What a stored value means.
 *
 * `null` for anything that is not one of the two schemes — absent, or a value some
 * other version of this site wrote. It is deliberately not "default to light": an
 * unreadable value has to fall through to the operating system, which is the same
 * answer an empty storage gets. `auto` is not a value this site stores: the switch is
 * two-state, and "follow the system" is what *not* having a value means.
 */
export function parseScheme(value: string | null | undefined): Scheme | null {
  return value === "light" || value === "dark" ? value : null;
}

/** The scheme the operating system asks for, from a media query's answer. */
export function systemScheme(prefersDark: boolean): Scheme {
  return prefersDark ? "dark" : "light";
}

/**
 * The script that runs before the first paint. Every access is inside the `try`, because
 * storage throws in a browser that has it disabled, and a page that throws in its head
 * renders unstyled rather than in the wrong scheme
 * (`docs/adr/0017-the-site-owns-the-colour-scheme.md`).
 */
export function colorSchemeScript(): string {
  return `try {
  var stored = window.localStorage.getItem(${JSON.stringify(SCHEME_STORAGE_KEY)});
  var scheme = stored === "light" || stored === "dark" ? stored : null;
  if (scheme === null) {
    scheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.documentElement.dataset.colorScheme = scheme;
} catch (error) {
  document.documentElement.dataset.colorScheme = "light";
}`;
}

/**
 * The only writer after the first paint: a browser that refuses storage still gets the
 * scheme the visitor asked for, for as long as the page is open
 * (`docs/adr/0017-the-site-owns-the-colour-scheme.md`).
 */
export function applyScheme(scheme: Scheme): void {
  document.documentElement.dataset.colorScheme = scheme;
  try {
    window.localStorage.setItem(SCHEME_STORAGE_KEY, scheme);
  } catch {
    // The attribute is set; the choice simply will not survive the next load.
  }
}

/**
 * The scheme in force right now, read off the document at the moment of a click rather
 * than held in React state (`apps/web/docs/design/colour.md`).
 */
export function currentScheme(): Scheme {
  return document.documentElement.dataset.colorScheme === "dark" ? "dark" : "light";
}

/** The stored choice, or `null` — including when storage refuses to be read. */
function readStoredScheme(): Scheme | null {
  try {
    return parseScheme(window.localStorage.getItem(SCHEME_STORAGE_KEY));
  } catch {
    return null;
  }
}

/**
 * Follow the operating system while the visitor has not chosen, and stop the moment they
 * have. It writes the attribute and **not** the storage — the system's current answer is
 * not the visitor's choice (`apps/web/docs/design/colour.md`).
 */
export function watchSystemScheme(): () => void {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const follow = () => {
    if (readStoredScheme() !== null) return;
    document.documentElement.dataset.colorScheme = systemScheme(media.matches);
  };

  follow();
  media.addEventListener("change", follow);
  return () => media.removeEventListener("change", follow);
}
