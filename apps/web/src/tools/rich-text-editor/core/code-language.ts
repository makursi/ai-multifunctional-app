/**
 * A code block's language: one free-text field, with no list, no highlighting and
 * no detector. The field, the node's attribute and both writers read
 * `canonicalCodeLanguage` here, so a submitted word means one thing everywhere
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */

/** The field's own label: the row's word, the form's label and its accessible name. */
export const CODE_LANGUAGE_LABEL = "代码语言";

/** What the row says when the block carries no language. */
export const CODE_LANGUAGE_NONE = "无";

/** The form's commit, the same word the image panel's alt field uses. */
export const CODE_LANGUAGE_APPLY_LABEL = "应用";

/**
 * The node attribute the document stores: the name `@tiptap/extension-code-block`
 * gives it, so the field writes what the extension renders.
 */
export const CODE_LANGUAGE_ATTRIBUTE = "language";

/**
 * What a submitted field produces: trimmed, then its first whitespace-separated
 * word; `null` for no language, which is the attribute's absence rather than an
 * empty value, because GFM's fence info string has always been read as one word.
 */
export function canonicalCodeLanguage(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const [language = ""] = value.trim().split(/\s+/u);

  return language === "" ? null : language;
}

/**
 * The language a document node carries, in the form both writers read it.
 */
export function codeLanguageOf(node: { readonly attrs?: Record<string, unknown> }): string | null {
  return canonicalCodeLanguage(node.attrs?.[CODE_LANGUAGE_ATTRIBUTE]);
}

/**
 * The HTML class that carries the language, or `null` when there is none: only
 * `[A-Za-z0-9_+#.-]` survives, and a value with nothing left says no language
 * rather than writing `class="language-"`.
 */
export function codeLanguageClass(value: unknown): string | null {
  const language = canonicalCodeLanguage(value);
  if (language === null) return null;

  const safe = language.replace(/[^A-Za-z0-9_+#.-]/gu, "");

  return safe === "" ? null : `language-${safe}`;
}

/**
 * The row's words: the field's name and the value in force, joined by the
 * full-width colon the current-value rows share; 无 when there is none.
 */
export function codeLanguageRowLabel(language: string | null): string {
  return `${CODE_LANGUAGE_LABEL}：${language ?? CODE_LANGUAGE_NONE}`;
}
