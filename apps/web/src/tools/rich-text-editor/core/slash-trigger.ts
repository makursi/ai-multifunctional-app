/**
 * The slash menu's prefix rule (#295): a line start or Unicode whitespace.
 *
 * The trigger is allowed when no character precedes the `/` in the block — its first
 * position, including the position a hard break starts a new line at — or when the
 * character immediately before it is Unicode whitespace. Everything else is a
 * character the slash is glued to and keeps as text: `and/or`, `https://`,
 * `12/06`, `一段话/后面`.
 *
 * It is the Tool's own predicate rather than the suggestion library's
 * `allowedPrefixes: [' ']`, for two reasons the rule file states exactly. That
 * option anchors on a text node's start rather than on the line's start, so a slash
 * typed after a mark boundary mid-line would open the menu; and it knows only the
 * ASCII space, so a full-width space would not. This function is what makes "a line
 * start or after whitespace" true without a second copy in the extension.
 *
 * JavaScript's `\s` is the whitespace set here, with one subtraction: U+FEFF is the
 * byte-order mark a pasted document can begin with, `\s` matches it, and it is not
 * a space. An invisible first character must not open a menu.
 */
const BYTE_ORDER_MARK = "\uFEFF";

/**
 * Whether a `/` with `characterBefore` immediately before it may open the menu.
 *
 * `characterBefore` is the character at the position before the trigger, or `""`
 * when the trigger is at a line start. The function is pure, so its whole truth
 * table is the test beside it: a hard break reaches it as `""` because the leaf
 * node between the two positions contributes no text, and the browser gate proves
 * that case end to end.
 */
export function slashTriggerAllowed(characterBefore: string): boolean {
  return (
    characterBefore === "" || (characterBefore !== BYTE_ORDER_MARK && /^\s$/u.test(characterBefore))
  );
}
