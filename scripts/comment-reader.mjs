/**
 * The one reader for comments and the pointers inside them, shared by the
 * repository's comment checks.
 */
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** A path is written from the repository root when its first segment is a top-level directory. */
const topLevel = new Set(
  readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name),
);

/** The files the comment checks govern, and the generated directory they exclude. */
export const governedSurfaces = {
  directories: ["apps/web/src", "apps/web/e2e", "apps/web/scripts", "scripts"],
  files: [
    ".github/workflows/ci.yml",
    "apps/web/next.config.ts",
    "apps/web/playwright.config.ts",
    "apps/web/vitest.config.ts",
    "lint-staged.config.mjs",
  ],
  generated: "apps/web/src/components/ui",
  extensions: new Set([
    ".cjs",
    ".css",
    ".cts",
    ".js",
    ".jsx",
    ".mjs",
    ".mts",
    ".py",
    ".ts",
    ".tsx",
    ".yaml",
    ".yml",
  ]),
};

/** Every file under one governed directory, with the named paths skipped; callers sort. */
export function walkSources(
  directory,
  { excluded = [], extensions = governedSurfaces.extensions } = {},
) {
  const files = [];
  for (const entry of readdirSync(resolve(root, directory), { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`;
    if (excluded.includes(path)) continue;
    if (entry.isDirectory()) files.push(...walkSources(path, { excluded, extensions }));
    else if (entry.isFile() && (extensions === false || extensions.has(extname(entry.name))))
      files.push(path);
  }
  return files;
}

const require = createRequire(resolve(root, "apps/web/package.json"));
const typescript = dirname(require.resolve("typescript/package.json"));
const { createScanner } = await import(pathToFileURL(join(typescript, "dist/ast/scanner.js")).href);
const { SyntaxKind } = await import(
  pathToFileURL(join(typescript, "dist/enums/syntaxKind.js")).href
);
const { LanguageVariant } = await import(
  pathToFileURL(join(typescript, "dist/enums/languageVariant.js")).href
);

/** Only a token with a path's shape is a pointer: no prose, no glob, no bare file name. */
const pathCharacters = /^[\w@.+~-]+(?:\/[\w@.+~-]+)*$/u;
const noSpaces = /\s/;

/** The extensions a pointer may end in; anything else is prose that happens to contain a slash. */
const knownExtensions = new Set([
  ".avif",
  ".cjs",
  ".css",
  ".cts",
  ".ico",
  ".jpeg",
  ".jpg",
  ".js",
  ".json",
  ".jsonc",
  ".jsx",
  ".lock",
  ".map",
  ".md",
  ".mdx",
  ".mjs",
  ".mts",
  ".otf",
  ".png",
  ".py",
  ".scss",
  ".sh",
  ".svg",
  ".toml",
  ".ts",
  ".tsx",
  ".ttf",
  ".txt",
  ".wasm",
  ".webp",
  ".woff",
  ".woff2",
  ".yaml",
  ".yml",
]);

const commentKinds = new Set([
  SyntaxKind.SingleLineCommentTrivia,
  SyntaxKind.MultiLineCommentTrivia,
]);
const triviaKinds = new Set([
  SyntaxKind.NewLineTrivia,
  SyntaxKind.WhitespaceTrivia,
  SyntaxKind.ShebangTrivia,
  SyntaxKind.ConflictMarkerTrivia,
  SyntaxKind.NonTextFileMarkerTrivia,
]);

/**
 * A `}` that closes a template's interpolation is rescanned as template text and
 * every `#` but the shebang's is neutralised, because the scanner is not a parser
 * and loops on a `#` before `{` or a digit.
 */
function scan(source) {
  const text = source.replace(/#/g, (hash, offset) => (offset === 0 ? hash : "_"));
  const scanner = createScanner(false, LanguageVariant.Standard, text);
  const comments = [];
  const templates = [];
  let token = scanner.scan();
  let guard = 0;
  while (token !== SyntaxKind.EndOfFile) {
    if (++guard > 2_000_000) throw new Error("the scanner never reached the end of the file");
    const start = scanner.getTokenStart();
    const end = scanner.getTokenEnd();

    if (commentKinds.has(token)) {
      comments.push({ end, start });
      token = scanner.scan();
      continue;
    }

    if (triviaKinds.has(token)) {
      token = scanner.scan();
      continue;
    }

    if (token === SyntaxKind.TemplateHead) {
      templates.push({ braces: 0, start });
      token = scanner.scan();
      continue;
    }

    if (token === SyntaxKind.NoSubstitutionTemplateLiteral) {
      token = scanner.scan();
      continue;
    }

    if (token === SyntaxKind.OpenBraceToken && templates.length > 0) {
      templates[templates.length - 1].braces++;
      token = scanner.scan();
      continue;
    }

    if (token === SyntaxKind.CloseBraceToken && templates.length > 0) {
      const frame = templates[templates.length - 1];
      if (frame.braces === 0) {
        const resumed = scanner.reScanTemplateToken(false);
        if (resumed === SyntaxKind.TemplateTail) templates.pop();
        else if (resumed !== SyntaxKind.TemplateMiddle)
          throw new Error(`expected a template continuation, got ${SyntaxKind[resumed]}`);
        token = scanner.scan();
        continue;
      }
      frame.braces--;
      token = scanner.scan();
      continue;
    }

    token = scanner.scan();
  }
  if (templates.length > 0) throw new Error("the file ends inside a template literal");
  return comments;
}

/**
 * CSS has only the block form, and the TypeScript scanner loops on a `#` before a
 * digit, so the two quote forms and the block comments are walked here instead.
 */
function scanCss(source) {
  const comments = [];
  let index = 0;
  while (index < source.length) {
    const character = source[index];
    if (character === '"' || character === "'") {
      index++;
      while (index < source.length && source[index] !== character) {
        if (source[index] === "\\") index++;
        index++;
      }
      index++;
      continue;
    }
    if (character === "/" && source[index + 1] === "*") {
      const start = index;
      const close = source.indexOf("*/", index + 2);
      const end = close === -1 ? source.length : close + 2;
      comments.push({ end, start });
      index = end;
      continue;
    }
    index++;
  }
  return comments;
}

/** The end of a Python string that starts at `index`; its quote may be part of triple. */
function pythonStringEnd(source, index) {
  const quote = source[index];
  const delimiter = source.startsWith(quote.repeat(3), index) ? quote.repeat(3) : quote;
  index += delimiter.length;
  while (index < source.length) {
    if (source[index] === "\\") {
      index += 2;
      continue;
    }
    if (source.startsWith(delimiter, index)) return index + delimiter.length;
    // A one-line string that reaches a newline is unterminated; the next line
    // starts cleanly, and treating its first `#` as a comment is the useful reading.
    if (delimiter.length === 1 && source[index] === "\n") return index;
    index++;
  }
  return source.length;
}

/**
 * Python's comments are read from tokens: a `#` starts one only outside a
 * string, and a single, double or triple quoted string is walked to its own
 * close, because a line regex would see the `#` in `f"{x:#x}"` or in a docstring.
 */
function scanPython(source) {
  const comments = [];
  let index = 0;
  while (index < source.length) {
    const character = source[index];
    if (character === '"' || character === "'") {
      index = pythonStringEnd(source, index);
      continue;
    }
    if (character === "#") {
      const start = index;
      const newline = source.indexOf("\n", index);
      const end = newline === -1 ? source.length : newline;
      comments.push({ end, start });
      index = end;
      continue;
    }
    index++;
  }
  return comments;
}

/** Whether a YAML quote opens a scalar rather than being an apostrophe inside a plain one. */
const yamlQuoteOpens = (source, index) => {
  let before = index - 1;
  while (before >= 0 && (source[before] === " " || source[before] === "\t")) before--;
  if (before < 0 || source[before] === "\n") return true;
  return ":,-[{?=".includes(source[before]);
};

/**
 * YAML's comments are quote-aware: a `#` starts one only at a line start or
 * after whitespace, and never inside a quoted scalar. A doubled `''` is YAML's
 * own escape, and the quote of a plain scalar's apostrophe does not open one.
 */
function scanYaml(source) {
  const comments = [];
  let index = 0;
  let quote = null;
  while (index < source.length) {
    const character = source[index];
    if (quote === '"') {
      if (character === "\\") {
        index += 2;
        continue;
      }
      if (character === '"') quote = null;
      index++;
      continue;
    }
    if (quote === "'") {
      if (character === "'" && source[index + 1] === "'") {
        index += 2;
        continue;
      }
      if (character === "'") quote = null;
      index++;
      continue;
    }
    if ((character === '"' || character === "'") && yamlQuoteOpens(source, index)) {
      quote = character;
      index++;
      continue;
    }
    if (character === "#" && (index === 0 || /\s/u.test(source[index - 1]))) {
      const start = index;
      const newline = source.indexOf("\n", index);
      const end = newline === -1 ? source.length : newline;
      comments.push({ end, start });
      index = end;
      continue;
    }
    index++;
  }
  return comments;
}

function lineStarts(source) {
  const starts = [0];
  for (let index = 0; index < source.length; index++) {
    if (source[index] === "\n") starts.push(index + 1);
  }
  return starts;
}

function lineOf(starts, position) {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (starts[middle] <= position) low = middle;
    else high = middle - 1;
  }
  return low + 1;
}

/** Every comment in one source, with the lines it starts and ends on. */
export function commentsOf(file, source) {
  const starts = lineStarts(source);
  const extension = extname(file).toLowerCase();
  const comments =
    extension === ".css"
      ? scanCss(source)
      : extension === ".py"
        ? scanPython(source)
        : extension === ".yml" || extension === ".yaml"
          ? scanYaml(source)
          : scan(source);
  return comments.map((comment) => ({
    ...comment,
    endLine: lineOf(starts, Math.max(comment.start, comment.end - 1)),
    line: lineOf(starts, comment.start),
  }));
}

/** A pointer's parts: the path before the anchor, and the anchor itself. */
function pointerOf(token) {
  if (noSpaces.test(token) || !token.includes("/")) return undefined;
  const hash = token.indexOf("#");
  const target = hash === -1 ? token : token.slice(0, hash);
  if (!pathCharacters.test(target)) return undefined;
  if (!topLevel.has(target.slice(0, target.indexOf("/")))) return undefined;
  if (!knownExtensions.has(extname(target).toLowerCase())) return undefined;
  const anchor = hash === -1 ? undefined : token.slice(hash + 1);
  return { anchor, target, token };
}

/** Every pointer a comment carries, with the line the pointer itself sits on. */
export function pointersOf(file, source) {
  const starts = lineStarts(source);
  const comments = commentsOf(file, source);
  const pointers = [];
  for (const comment of comments) {
    const body = source.slice(comment.start, comment.end);
    for (const match of body.matchAll(/`([^`\n]+)`/g)) {
      const pointer = pointerOf(match[1]);
      if (pointer === undefined) continue;
      pointers.push({
        ...pointer,
        file,
        line: lineOf(starts, comment.start + match.index),
      });
    }
  }
  return pointers;
}
