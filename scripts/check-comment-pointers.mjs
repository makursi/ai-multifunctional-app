#!/usr/bin/env node
/**
 * A comment's pointer resolves from the repository root: a pointer is a path
 * written from the repository root whose first segment is a repository
 * directory, and a package-relative module citation (`core/image.ts`) is not a
 * document pointer
 * (`docs/adr/0023-a-comment-carries-one-mechanism-and-knowledge-has-a-home.md`).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { pointersOf } from "./comment-reader.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** A second reading of the same path, from a package root, names the package it belongs to. */
const packageRoots = ["apps", "packages"].flatMap((parent) =>
  readdirSync(join(root, parent), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `${parent}/${entry.name}`),
);

/** The allowlist is the coverage: a directory joins the check by being named here. */
const scope = {
  directories: ["apps/web/src", "apps/web/e2e", "apps/web/scripts", "scripts"],
  // The shared reader is the check's own implementation, not a governed surface.
  excluded: ["apps/web/src/components/ui", "scripts/comment-reader.mjs"],
  files: [
    ".github/workflows/ci.yml",
    "apps/web/next.config.ts",
    "apps/web/playwright.config.ts",
    "apps/web/vitest.config.ts",
    "lint-staged.config.mjs",
  ],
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

/** The package a root-relative path would resolve under, when the root does not hold it. */
function packageRootOf(target) {
  for (const packageRoot of packageRoots) {
    let isFile = false;
    try {
      isFile = statSync(join(root, packageRoot, target)).isFile();
    } catch {
      isFile = false;
    }
    if (isFile) return packageRoot;
  }
  return undefined;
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
    const packageRoot = packageRootOf(pointer.target);
    if (packageRoot !== undefined) {
      return {
        ...pointer,
        message: `\`${pointer.token}\` resolves under \`${packageRoot}\`, so it is written from the package root — write it from the repository root (\`${packageRoot}/${pointer.target}\`)`,
      };
    }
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
  const groups = new Map();
  for (const finding of findings) {
    const group = groups.get(finding.target) ?? [];
    group.push(finding);
    groups.set(finding.target, group);
  }
  const body = [...groups]
    .map(
      ([target, group]) =>
        `${target}\n${group
          .map((finding) => `  ${finding.file}:${finding.line} — ${finding.message}`)
          .join("\n")}`,
    )
    .join("\n\n");
  // oxlint-disable-next-line no-console -- a check's whole output is its result.
  console.error(
    `a comment's pointer does not resolve — a pointer is a path written from the repository root whose first segment is a repository directory; a package-relative module citation is not a document pointer:\n\n${body}`,
  );
}

/** A pointer appended to a code source in memory, so no injection ever reaches the tree. */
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
      claim: "a comment citing a path written from a package root instead of the repository root",
      pointer: "scripts/touch-targets.mjs",
      expect: (findings) =>
        findings.some(
          (finding) =>
            finding.token === "scripts/touch-targets.mjs" &&
            finding.message.includes("package root"),
        ),
    },
  ];

  let failures = 0;
  const injectionTarget = sources.findIndex((source) =>
    [".cjs", ".cts", ".js", ".jsx", ".mjs", ".mts", ".ts", ".tsx"].includes(extname(source.file)),
  );
  if (injectionTarget === -1) throw new Error("no code source to inject a comment into");
  for (const injection of injections) {
    const injected = sources.map((source, index) =>
      index === injectionTarget ? withInjection(source, injection.pointer) : source,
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
