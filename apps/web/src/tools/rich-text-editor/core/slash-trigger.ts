/**
 * The slash menu's prefix rule: a line start, or Unicode whitespace, before the
 * `/`. The predicate is the Tool's own rather than the suggestion library's
 * `allowedPrefixes: [' ']`, which anchors on a text node's start and knows only
 * ASCII space (`apps/web/src/tools/rich-text-editor/rules.md`).
 *
 * `\s` is the whitespace set, minus U+FEFF: the byte-order mark is not a space.
 */
const BYTE_ORDER_MARK = "\uFEFF";

/**
 * Whether a `/` with `characterBefore` immediately before it may open the menu;
 * `""` is a line start. A hard break reaches it as `""`, because the leaf node
 * between the two positions contributes no text.
 */
export function slashTriggerAllowed(characterBefore: string): boolean {
  return (
    characterBefore === "" || (characterBefore !== BYTE_ORDER_MARK && /^\s$/u.test(characterBefore))
  );
}
