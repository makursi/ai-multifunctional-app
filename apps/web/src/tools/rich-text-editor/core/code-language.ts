/**
 * A code block's language (#237): the one field the document already carried and no
 * surface could set.
 *
 * The two writers have written `attrs.language` since the export slice — Markdown as
 * the fence's info string, HTML as `class="language-…"` — and both readers have read
 * it back, so this slice adds no format. What it adds is the surface, and this
 * module is the one place that decides the value: the field, the node's attribute,
 * the Markdown fence's info string and the HTML class all read `canonicalCodeLanguage`
 * and `codeLanguageClass`, so a submitted word cannot become one thing on the
 * canvas and another in a file.
 *
 * The rule is deliberately one field and no list: GFM's fence info string is free
 * text and both writers accept any word, so a fixed list of languages would be a
 * second vocabulary maintained against nothing. There is no highlighting and no
 * language detector either — the canvas draws code as plain text and the export
 * carries no tokens.
 */

/** The field's own label: the row's word, the form's label and its accessible name. */
export const CODE_LANGUAGE_LABEL = "代码语言";

/** What the row says when the block carries no language. */
export const CODE_LANGUAGE_NONE = "无";

/** The form's commit, the same word the image panel's alt field uses. */
export const CODE_LANGUAGE_APPLY_LABEL = "应用";

/**
 * The node attribute the document stores, and the one both writers read.
 *
 * It is the name `@tiptap/extension-code-block` gives the attribute, so the field
 * writes the thing the extension renders, the draft stores and both writers read.
 */
export const CODE_LANGUAGE_ATTRIBUTE = "language";

/**
 * What a submitted field produces: trimmed, then its first whitespace-separated
 * word, and the empty string is no language.
 *
 * The first word is not a new restriction. GFM's fence info string has always been
 * read as one word, and `core/markdown-import.ts` has always taken the first word,
 * so the field could write `c sharp` and get `c` in Markdown but `csharp` in HTML —
 * one value becoming two files' words. Canonicalising here makes the field, the
 * node and both writers say the same word before either format sees it.
 *
 * `null` is the answer for no language rather than `""`, because that is what
 * *clears* the attribute: an empty string set as the attribute would still be a
 * value the node carries, and the two writers would have to keep agreeing that it
 * means nothing. `null` is the attribute's own absence, so the fence gets no info
 * string and the `code` element no `class` — not `class=""`, and not a trailing
 * space after the fence.
 *
 * Anything that is not a string has no language either: the field always hands over
 * a string, and a hand-edited draft or a future caller with a number should mean
 * "none" rather than paint `42` into a fence.
 */
export function canonicalCodeLanguage(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const [language = ""] = value.trim().split(/\s+/u);

  return language === "" ? null : language;
}

/**
 * The language a document node carries, in the form both writers read it.
 *
 * The writers open-coded `typeof attrs.language === "string" ? … .trim() : ""` in
 * two places; they call this now, so the value 应用 writes, the value the node
 * stores and the value the files carry are one rule rather than two copies of it.
 * A ProseMirror node and a JSON node both answer it, because both expose the
 * attribute as `attrs`.
 */
export function codeLanguageOf(node: { readonly attrs?: Record<string, unknown> }): string | null {
  return canonicalCodeLanguage(node.attrs?.[CODE_LANGUAGE_ATTRIBUTE]);
}

/**
 * The HTML class that carries the language, or `null` when there is none.
 *
 * The characters a class name accepts are this module's business, not the HTML
 * writer's: one function decides the translation from the document's free text to
 * the one attribute HTML has for it, so the class cannot drift from the value the
 * canvas and the Markdown fence carry. A value whose every character falls outside
 * the set says no language at all rather than writing `class="language-"`.
 */
export function codeLanguageClass(value: unknown): string | null {
  const language = canonicalCodeLanguage(value);
  if (language === null) return null;

  const safe = language.replace(/[^A-Za-z0-9_+#.-]/gu, "");

  return safe === "" ? null : `language-${safe}`;
}

/**
 * The row's words: the field's name and the value in force, 无 when there is none.
 *
 * It is the same "current value" shape 块类型：<当前块> used before #251 removed
 * that trigger, so a visitor reads what the block says before opening the field;
 * the separator is the full-width colon the Tool's current-value rows share.
 */
export function codeLanguageRowLabel(language: string | null): string {
  return `${CODE_LANGUAGE_LABEL}：${language ?? CODE_LANGUAGE_NONE}`;
}
