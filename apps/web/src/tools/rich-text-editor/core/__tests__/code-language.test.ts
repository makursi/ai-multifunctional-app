import type { JSONContent } from "@tiptap/react";
import { describe, expect, it } from "vitest";

import {
  CODE_LANGUAGE_APPLY_LABEL,
  CODE_LANGUAGE_ATTRIBUTE,
  CODE_LANGUAGE_LABEL,
  CODE_LANGUAGE_NONE,
  canonicalCodeLanguage,
  codeLanguageClass,
  codeLanguageOf,
  codeLanguageRowLabel,
} from "@/tools/rich-text-editor/core/code-language";
import { htmlFromDocument } from "@/tools/rich-text-editor/core/html";
import { markdownFromDocument } from "@/tools/rich-text-editor/core/markdown";
import { documentFromMarkdown } from "@/tools/rich-text-editor/core/markdown-import";

/**
 * 代码语言's rule (#237): what a submitted field produces, what the row says, and
 * the form both writers read.
 *
 * The document has carried a code block's `language` since the first reader, but no
 * surface could set one (#233). This file pins the one rule the new surface, the
 * node's attribute and both writers share: the field is trimmed to its first word,
 * and the empty string is *no language* rather than an empty class or an empty
 * info string. There is no list of languages and no detector — GFM's fence info
 * string is free text, so both writers accept any one word.
 */

const text = (value: string): JSONContent => ({ text: value, type: "text" });

const codeBlock = (language: unknown, code: string): JSONContent => ({
  attrs: { language },
  content: [text(code)],
  type: "codeBlock",
});

const documentOf = (...content: JSONContent[]): JSONContent => ({ content, type: "doc" });

describe("canonicalCodeLanguage", () => {
  it("trims a submitted value", () => {
    expect(canonicalCodeLanguage("ts")).toBe("ts");
    expect(canonicalCodeLanguage("  ts  ")).toBe("ts");
    expect(canonicalCodeLanguage("\n ts \t")).toBe("ts");
  });

  it("keeps a single fence info word that is not an identifier", () => {
    // The format's info string is free text; the class filter is what reduces it
    // to the characters an HTML class carries.
    expect(canonicalCodeLanguage("c++")).toBe("c++");
    expect(canonicalCodeLanguage("objective-c")).toBe("objective-c");
  });

  it("takes the first word, which is what the Markdown reader always took", () => {
    // `c sharp` used to become `csharp` in HTML and `c` in Markdown; the field's
    // answer is one word before either writer sees it.
    expect(canonicalCodeLanguage("c sharp")).toBe("c");
    expect(canonicalCodeLanguage("  c   sharp  ")).toBe("c");
    expect(canonicalCodeLanguage("ts extra words")).toBe("ts");
  });

  it("answers null for the empty field, so the attribute is cleared rather than set", () => {
    expect(canonicalCodeLanguage("")).toBeNull();
    expect(canonicalCodeLanguage("   ")).toBeNull();
    expect(canonicalCodeLanguage("\n\t")).toBeNull();
  });

  it("answers null for anything that is not a string", () => {
    expect(canonicalCodeLanguage(null)).toBeNull();
    expect(canonicalCodeLanguage(undefined)).toBeNull();
    expect(canonicalCodeLanguage(42)).toBeNull();
  });
});

describe("codeLanguageOf", () => {
  it("reads the node's own attribute through the same rule", () => {
    expect(codeLanguageOf({ attrs: { language: "  ts  " } })).toBe("ts");
    expect(codeLanguageOf({ attrs: { language: "" } })).toBeNull();
    expect(codeLanguageOf({ attrs: { language: null } })).toBeNull();
    expect(codeLanguageOf({})).toBeNull();
  });

  it("names the attribute both writers and the node already use", () => {
    expect(CODE_LANGUAGE_ATTRIBUTE).toBe("language");
  });
});

describe("codeLanguageClass", () => {
  it("keeps the characters an HTML class carries and drops the rest", () => {
    expect(codeLanguageClass("c++")).toBe("language-c++");
    expect(codeLanguageClass("objective-c")).toBe("language-objective-c");
    // A slash is not in the set the class can carry, so it disappears here rather
    // than in the HTML writer: one module decides the translation.
    expect(codeLanguageClass("text/x-python")).toBe("language-textx-python");
  });

  it("answers null when there is no language or nothing safe is left", () => {
    expect(codeLanguageClass("")).toBeNull();
    expect(codeLanguageClass(null)).toBeNull();
    expect(codeLanguageClass("🎉")).toBeNull();
  });
});

describe("the row's words", () => {
  it("names the field and the value in force", () => {
    expect(CODE_LANGUAGE_LABEL).toBe("代码语言");
    expect(CODE_LANGUAGE_NONE).toBe("无");
    expect(CODE_LANGUAGE_APPLY_LABEL).toBe("应用");
    expect(codeLanguageRowLabel("ts")).toBe("代码语言：ts");
    expect(codeLanguageRowLabel("c++")).toBe("代码语言：c++");
  });

  it("says 无 when the block carries none", () => {
    expect(codeLanguageRowLabel(null)).toBe("代码语言：无");
  });
});

describe("the form both writers read", () => {
  it("writes the trimmed value as the Markdown fence's info string", () => {
    const markdown = markdownFromDocument(documentOf(codeBlock("  ts  ", "const a = 1;")));

    expect(markdown).toBe("```ts\nconst a = 1;\n```\n");
  });

  it("writes the trimmed value as the HTML code's language class", () => {
    const html = htmlFromDocument(documentOf(codeBlock("  ts  ", "const a = 1;")));

    expect(html).toContain('<pre><code class="language-ts">const a = 1;</code></pre>');
  });

  it("writes both files the same first word", () => {
    const document = documentOf(codeBlock("c sharp", "int x;"));

    expect(markdownFromDocument(document)).toBe("```c\nint x;\n```\n");
    expect(htmlFromDocument(document)).toContain(
      '<pre><code class="language-c">int x;</code></pre>',
    );
  });

  it("reads a fence's first word through the same rule", () => {
    expect(documentFromMarkdown("```c sharp\nint x;\n```")).toEqual(
      documentOf(codeBlock("c", "int x;")),
    );
  });

  it("writes no info string and no class for a cleared language", () => {
    for (const language of ["", "   ", null, undefined]) {
      const markdown = markdownFromDocument(documentOf(codeBlock(language, "const a = 1;")));
      const html = htmlFromDocument(documentOf(codeBlock(language, "const a = 1;")));

      expect(markdown, String(language)).toBe("```\nconst a = 1;\n```\n");
      expect(html, String(language)).toContain("<pre><code>const a = 1;</code></pre>");
      expect(html, String(language)).not.toContain('class="language-');
    }
  });
});
