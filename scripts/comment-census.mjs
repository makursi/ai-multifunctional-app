#!/usr/bin/env node
/**
 * A line is counted once per file however many comments cover it, and the
 * surfaces print in a fixed order, so two runs on one tree are byte-identical
 * (`docs/agents/design-notes.md#the-post-sweep-baseline-2026-12-11`).
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { commentsOf, pointersOf } from "./comment-reader.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** The generated Primitive layer is rebuilt by its generator, so it is not a readable surface. */
const generated = "apps/web/src/components/ui";

/** The extensions the shared reader understands, so every walked file can be counted. */
const extensions = new Set([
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
]);

/** The governed surfaces, in the order the report prints them. */
const surfaces = [
  { directory: "apps/web/src", label: "apps/web/src" },
  { directory: "apps/web/e2e", label: "apps/web/e2e" },
  { directory: "apps/web/scripts", label: "apps/web/scripts" },
  { directory: "scripts", label: "scripts" },
  ...[
    ".github/workflows/ci.yml",
    "apps/web/next.config.ts",
    "apps/web/playwright.config.ts",
    "apps/web/vitest.config.ts",
    "lint-staged.config.mjs",
  ].map((file) => ({ file, label: file })),
];

function walk(directory) {
  const files = [];
  for (const entry of readdirSync(resolve(root, directory), { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`;
    if (path === generated) continue;
    if (entry.isDirectory()) files.push(...walk(path));
    else if (entry.isFile() && extensions.has(extname(entry.name))) files.push(path);
  }
  return files;
}

function censusOf(files) {
  let commentLines = 0;
  let pointerComments = 0;
  let longestBlock = 0;
  for (const file of files) {
    const source = readFileSync(resolve(root, file), "utf8");
    const comments = commentsOf(file, source);
    const pointers = pointersOf(file, source);
    const covered = new Set();
    for (const comment of comments) {
      for (let line = comment.line; line <= comment.endLine; line++) covered.add(line);
      if (
        pointers.some((pointer) => pointer.line >= comment.line && pointer.line <= comment.endLine)
      ) {
        pointerComments++;
      }
      longestBlock = Math.max(longestBlock, comment.endLine - comment.line + 1);
    }
    commentLines += covered.size;
  }
  return { commentLines, longestBlock, pointerComments };
}

const rows = surfaces.map((surface) => {
  const files =
    surface.directory === undefined ? [surface.file] : walk(surface.directory).toSorted();
  return { label: surface.label, ...censusOf(files) };
});

const total = rows.reduce(
  (sum, row) => ({
    commentLines: sum.commentLines + row.commentLines,
    longestBlock: Math.max(sum.longestBlock, row.longestBlock),
    pointerComments: sum.pointerComments + row.pointerComments,
  }),
  { commentLines: 0, longestBlock: 0, pointerComments: 0 },
);

const columns = ["comment lines", "pointer comments", "longest block"];
const width = (values) => Math.max(...values.map((value) => String(value).length));
const widths = [
  width([...rows.map((row) => row.label), "surface", "total"]),
  width([...rows.map((row) => row.commentLines), total.commentLines, columns[0]]),
  width([...rows.map((row) => row.pointerComments), total.pointerComments, columns[1]]),
  width([...rows.map((row) => row.longestBlock), total.longestBlock, columns[2]]),
];

const line = (label, values) =>
  `${label.padEnd(widths[0])}  ${String(values[0]).padStart(widths[1])}  ${String(values[1]).padStart(widths[2])}  ${String(values[2]).padStart(widths[3])}`;

// oxlint-disable-next-line no-console -- a report's whole output is its result.
const say = (text) => console.log(text);
say("comment census — a report, not a check");
say("");
say("Rules:");
say(
  "  comment line     a line covered by any comment from the shared reader; a line covered twice counts once",
);
say("  pointer comment  a comment whose line range holds at least one pointer from pointersOf");
say("  longest block    the largest endLine - line + 1 among a surface's comments");
say("  total            the columns summed; the longest block is the tree's largest block");
say(`  excluded         ${generated}, the generated Primitive layer; no other path is excluded`);
say("");
say(line("surface", columns));
for (const row of rows) {
  say(line(row.label, [row.commentLines, row.pointerComments, row.longestBlock]));
}
say(line("total", [total.commentLines, total.pointerComments, total.longestBlock]));
