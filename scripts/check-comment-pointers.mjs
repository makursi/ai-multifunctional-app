#!/usr/bin/env node
/**
 * A comment's pointer resolves from the repository root, and
 * `docs/adr/0023-a-comment-carries-one-mechanism-and-knowledge-has-a-home.md` owns the rule.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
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

const require = createRequire(resolve(root, "apps/web/package.json"));
const typescript = dirname(require.resolve("typescript/package.json"));
const { createScanner } = await import(pathToFileURL(join(typescript, "dist/ast/scanner.js")).href);
const { SyntaxKind } = await import(
  pathToFileURL(join(typescript, "dist/enums/syntaxKind.js")).href
);
const { LanguageVariant } = await import(
  pathToFileURL(join(typescript, "dist/enums/languageVariant.js")).href
);

/** The allowlist is the coverage: a directory joins the check by being named here. */
const scope = {
  directories: ["apps/web/src", "apps/web/e2e", "apps/web/scripts", "scripts"],
  excluded: ["apps/web/src/components/ui"],
  files: [
    "apps/web/next.config.ts",
    "apps/web/playwright.config.ts",
    "apps/web/vitest.config.ts",
    "lint-staged.config.mjs",
  ],
  extensions: new Set([".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs", ".css"]),
};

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

/** A heading as GitHub anchors it: tags and marks dropped, spaces to hyphens, duplicates numbered. */
function headingAnchors(markdown) {
  const anchors = new Set();
  const counts = new Map();
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    const match = /^#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line);
    if (match === null) continue;
    const base = match[1]
      .toLowerCase()
      .replace(/<[^>]*>/g, "")
      .replace(/[`*~]/g, "")
      .replace(/[\u2000-\u206f\u2e00-\u2e7f\\'!"#$%&()*+,./:;<=>?@[\]^`{|}~]/g, "")
      .trim()
      .replace(/\s+/g, "-");
    let seen = counts.get(base) ?? 0;
    let anchor = seen === 0 ? base : `${base}-${seen}`;
    while (anchors.has(anchor)) {
      seen++;
      anchor = `${base}-${seen}`;
    }
    counts.set(base, seen);
    anchors.add(anchor);
  }
  return anchors;
}

const documentCache = new Map();

function documentAt(target) {
  if (!documentCache.has(target)) {
    let text;
    try {
      text = readFileSync(join(root, target), "utf8");
    } catch {
      text = undefined;
    }
    documentCache.set(target, text);
  }
  return documentCache.get(target);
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
function pointersOf(file, source) {
  const starts = lineStarts(source);
  const pointers = [];
  for (const comment of extname(file) === ".css" ? scanCss(source) : scan(source)) {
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

/** One pointer's verdict: it resolves, or the finding that says why it does not. */
function findingFor(pointer) {
  const absolute = join(root, pointer.target);
  let isFile = false;
  try {
    isFile = statSync(absolute).isFile();
  } catch {
    isFile = false;
  }
  if (!isFile) {
    return {
      ...pointer,
      message: `\`${pointer.token}\` does not resolve from the repository root`,
    };
  }
  if (pointer.anchor === undefined || pointer.anchor === "") return undefined;
  let anchor = pointer.anchor;
  try {
    anchor = decodeURIComponent(anchor);
  } catch {
    // A malformed escape is the anchor as written.
  }
  const text = documentAt(pointer.target);
  const anchors = text === undefined ? new Set() : headingAnchors(text);
  if (anchors.has(anchor)) return undefined;
  return {
    ...pointer,
    message: `\`${pointer.token}\` names an anchor that ${pointer.target} does not have`,
  };
}

function audit(sources) {
  const findings = [];
  let checked = 0;
  for (const source of sources) {
    for (const pointer of pointersOf(source.file, source.source)) {
      checked++;
      const finding = findingFor(pointer);
      if (finding !== undefined) findings.push(finding);
    }
  }
  findings.sort(
    (left, right) =>
      left.target.localeCompare(right.target) ||
      left.file.localeCompare(right.file) ||
      left.line - right.line,
  );
  return { checked, findings };
}

function walk(directory) {
  const files = [];
  for (const entry of readdirSync(resolve(root, directory), { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`;
    if (scope.excluded.includes(path)) continue;
    if (entry.isDirectory()) files.push(...walk(path));
    else if (entry.isFile() && scope.extensions.has(extname(entry.name))) files.push(path);
  }
  return files;
}

const sources = [...scope.directories.flatMap(walk), ...scope.files]
  .toSorted()
  .map((file) => ({ file, source: readFileSync(resolve(root, file), "utf8") }));

function report(findings) {
  // oxlint-disable-next-line no-console -- a check's whole output is its result.
  console.error(
    `a comment's pointer does not resolve — write it from the repository root, the way \`apps/web/AGENTS.md\` requires:\n\n` +
      findings
        .map((finding) => `  ${finding.file}:${finding.line} — ${finding.message}`)
        .join("\n"),
  );
}

/** A pointer appended to the first source in memory, so no injection ever reaches the tree. */
function withInjection(source, pointer) {
  return {
    ...source,
    source: `${source.source}\n// an injected comment citing \`${pointer}\`\n`,
  };
}

function falsify() {
  // oxlint-disable-next-line no-console -- a check's whole output is its result.
  const say = (line) => console.log(line);
  say("Falsification run — the check's own claims, injected one at a time");

  const baseline = audit(sources);
  if (baseline.findings.length > 0) {
    report(baseline.findings);
    say("");
    say("FALSIFICATION FAILURE: the tree is already red, so an injection proves nothing");
    process.exitCode = 1;
    return;
  }
  say(`  green — the tree as it is, ${baseline.checked} pointers checked`);

  const injections = [
    {
      claim: "a comment citing a file that does not exist",
      pointer: "apps/web/docs/design/not-a-document.md",
      expect: (findings) =>
        findings.some(
          (finding) =>
            finding.token === "apps/web/docs/design/not-a-document.md" &&
            finding.message.includes("does not resolve"),
        ),
    },
    {
      claim: "a comment citing an existing file with a missing anchor",
      pointer:
        "docs/adr/0023-a-comment-carries-one-mechanism-and-knowledge-has-a-home.md#not-a-heading",
      expect: (findings) =>
        findings.some(
          (finding) =>
            finding.token ===
              "docs/adr/0023-a-comment-carries-one-mechanism-and-knowledge-has-a-home.md#not-a-heading" &&
            finding.message.includes("names an anchor"),
        ),
    },
    {
      claim: "a comment citing a path written from the package root instead of the repository root",
      pointer: "scripts/touch-targets.mjs",
      expect: (findings) =>
        findings.some(
          (finding) =>
            finding.token === "scripts/touch-targets.mjs" &&
            finding.message.includes("does not resolve"),
        ),
    },
  ];

  let failures = 0;
  for (const injection of injections) {
    const injected = sources.map((source, index) =>
      index === 0 ? withInjection(source, injection.pointer) : source,
    );
    const { findings } = audit(injected);
    const red = injection.expect(findings);
    if (!red) failures++;
    say(`  ${red ? "red" : "STILL GREEN"} — ${injection.claim} (${findings.length} problem(s))`);
  }

  const after = audit(sources);
  if (after.findings.length > 0) {
    failures++;
    report(after.findings);
    say("STILL RED — the tree did not come back green after the injections");
  } else {
    say("  green — the tree as it is, after every injection");
  }

  say(
    failures === 0
      ? "\nALL FALSIFIED — every injection turned its claim red, and the tree came back green"
      : `\n${failures} FALSIFICATION FAILURE(S)`,
  );
  process.exitCode = failures === 0 ? 0 : 1;
}

if (process.argv.slice(2).includes("--falsify")) {
  falsify();
} else {
  const { checked, findings } = audit(sources);
  if (findings.length > 0) {
    report(findings);
    process.exit(1);
  }
  // oxlint-disable-next-line no-console -- a check's whole output is its result.
  console.log(`${checked} pointers in ${sources.length} files resolve from the repository root.`);
}
