#!/usr/bin/env node
/**
 * The generated Primitive directory carries no comment, read from tokens
 * because a comment-shaped string is not one — decision 4 of
 * `docs/adr/0023-a-comment-carries-one-mechanism-and-knowledge-has-a-home.md`.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { commentsOf } from "./comment-reader.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const generatedDirectory = "apps/web/src/components/ui";
const message = "a comment in the generated Primitive layer";

function walk(directory) {
  const files = [];
  for (const entry of readdirSync(resolve(root, directory), { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) files.push(...walk(path));
    else if (entry.isFile()) files.push(path);
  }
  return files;
}

const sources = walk(generatedDirectory)
  .toSorted()
  .map((file) => ({ file, source: readFileSync(resolve(root, file), "utf8") }));

function audit(sources) {
  const findings = [];
  for (const source of sources) {
    for (const comment of commentsOf(source.file, source.source)) {
      findings.push({ file: source.file, line: comment.line, message });
    }
  }
  return findings;
}

function report(findings) {
  // oxlint-disable-next-line no-console -- a check's whole output is its result.
  console.error(
    `the generated Primitive layer carries comments — the directory is regenerated, so a comment there is deleted by the next generation (decision 4 of \`docs/adr/0023-a-comment-carries-one-mechanism-and-knowledge-has-a-home.md\`):\n\n` +
      findings
        .map((finding) => `  ${finding.file}:${finding.line} — ${finding.message}`)
        .join("\n"),
  );
}

/** A line appended to a source in memory, so no injection ever reaches the tree. */
function withInjection(source, injection) {
  return { ...source, source: `${source.source}\n${injection}` };
}

function falsify() {
  // oxlint-disable-next-line no-console -- a check's whole output is its result.
  const say = (line) => console.log(line);
  say("Falsification run — the check's own claims, injected one at a time");

  const baseline = audit(sources);
  if (baseline.length > 0) {
    report(baseline);
    say("");
    say("FALSIFICATION FAILURE: the tree is already red, so an injection proves nothing");
    process.exitCode = 1;
    return;
  }
  if (sources.length === 0) {
    throw new Error(`no file to inject a comment into in ${generatedDirectory}`);
  }
  say(`  green — the tree as it is, ${sources.length} files in ${generatedDirectory}`);

  const injections = [
    {
      claim: "a comment in the generated directory",
      source: withInjection(sources[0], "// an injected comment"),
      expect: (findings) =>
        findings.length === 1 &&
        findings[0].file === sources[0].file &&
        findings[0].message === message,
    },
    {
      claim: "a comment-shaped string inside a template literal is not a comment",
      greenClaim: true,
      source: withInjection(
        sources[0],
        "const injected = `// a comment-shaped string, not a comment`;",
      ),
      expect: (findings) => findings.length === 0,
    },
    {
      claim: "a comment-only line inside a JSX expression container",
      source: withInjection(
        sources[0],
        "const injected = (\n  <div>\n    {\n      // an injected comment in a JSX expression container\n    }\n  </div>\n);",
      ),
      expect: (findings) =>
        findings.length === 1 &&
        findings[0].file === sources[0].file &&
        findings[0].message === message,
    },
  ];

  let failures = 0;
  for (const injection of injections) {
    const findings = audit([injection.source, ...sources.slice(1)]);
    const held = injection.expect(findings);
    if (!held) failures++;
    const verdict =
      injection.greenClaim === true ? (held ? "green" : "STILL RED") : held ? "red" : "STILL GREEN";
    say(`  ${verdict} — ${injection.claim} (${findings.length} problem(s))`);
  }

  const after = audit(sources);
  if (after.length > 0) {
    failures++;
    report(after);
    say("STILL RED — the tree did not come back green after the injections");
  } else {
    say("  green — the tree as it is, after every injection");
  }

  say(
    failures === 0
      ? "\nALL FALSIFIED — every injection produced the verdict its claim required, and the untouched tree came back green"
      : `\n${failures} FALSIFICATION FAILURE(S)`,
  );
  process.exitCode = failures === 0 ? 0 : 1;
}

if (process.argv.slice(2).includes("--falsify")) {
  falsify();
} else {
  const findings = audit(sources);
  if (findings.length > 0) {
    report(findings);
    process.exit(1);
  }
  // oxlint-disable-next-line no-console -- a check's whole output is its result.
  console.log(
    `${sources.length} generated Primitive files carry no comments: ${generatedDirectory}.`,
  );
}
