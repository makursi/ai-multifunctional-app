#!/usr/bin/env node
/**
 * The six instrument scripts under `apps/web/scripts/` carry no comments: their
 * knowledge lives in the `instruments` skill and their rules in the Design doc
 * module, and this check keeps the convention from decaying into a preference.
 *
 * A line regex cannot see the difference between a comment and comment-shaped
 * text inside a string — the scripts contain `http://`, template literals that
 * send whole programs to the page, and selectors — so this reads tokens with the
 * repository's TypeScript scanner, not lines. It fails on:
 *
 *   - any comment trivia anywhere in a script;
 *   - any comment-only line inside a template literal, which is string content
 *     to the file and comment trivia to the page-side program it emits. Those
 *     lines are exactly what #311 removed from the expressions, and a new one is
 *     a comment in the program even though no line-comment token exists.
 *
 * The scripts are read from `apps/web/scripts/instruments.manifest.json`, the
 * same list the doc check reads; there is no second list here.
 *
 * `--falsify` proves the check can go red. It injects one comment in code and
 * one inside a template literal in memory, requires each to be reported, and
 * then requires the untouched tree to come back green. A check that has stopped
 * matching anything is a defect, not a habit.
 *
 * Run with `pnpm check:instrument-comments`; CI runs it and its falsification
 * mode in the existing Docs step.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const instrumentsDirectory = "apps/web/scripts";
const manifestFile = `${instrumentsDirectory}/instruments.manifest.json`;

/**
 * TypeScript is a dev dependency of `apps/web`, not of the repository root, and
 * its scanner is not on the package's public export map in a form a plain import
 * from the root can name. Resolving it through the package that depends on it is
 * what keeps this a repository-level check with no new dependency.
 */
const require = createRequire(resolve(root, "apps/web/package.json"));
const typescript = dirname(require.resolve("typescript/package.json"));
const { createScanner } = await import(pathToFileURL(join(typescript, "dist/ast/scanner.js")).href);
const { SyntaxKind } = await import(
  pathToFileURL(join(typescript, "dist/enums/syntaxKind.js")).href
);
const { LanguageVariant } = await import(
  pathToFileURL(join(typescript, "dist/enums/languageVariant.js")).href
);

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
 * One script's tokens and template ranges. The driver has to resume a template
 * after the `}` that closes each interpolation — a scanner left to itself treats
 * the rest of the template as ordinary tokens — so it counts braces inside the
 * expression and calls `reScanTemplateToken` at the brace that closes it.
 */
function scan(source) {
  const scanner = createScanner(false, LanguageVariant.Standard, source);
  const comments = [];
  const templates = [];
  const stack = [];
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
      stack.push({ braces: 0, start });
      token = scanner.scan();
      continue;
    }

    if (token === SyntaxKind.NoSubstitutionTemplateLiteral) {
      templates.push({ end, start });
      token = scanner.scan();
      continue;
    }

    if (token === SyntaxKind.OpenBraceToken && stack.length > 0) {
      stack[stack.length - 1].braces++;
      token = scanner.scan();
      continue;
    }

    if (token === SyntaxKind.CloseBraceToken && stack.length > 0) {
      const frame = stack[stack.length - 1];
      if (frame.braces === 0) {
        const resumed = scanner.reScanTemplateToken(false);
        if (resumed === SyntaxKind.TemplateTail) {
          templates.push({ end: scanner.getTokenEnd(), start: frame.start });
          stack.pop();
        } else if (resumed !== SyntaxKind.TemplateMiddle) {
          throw new Error(`expected a template continuation, got ${SyntaxKind[resumed]}`);
        }
        token = scanner.scan();
        continue;
      }
      frame.braces--;
      token = scanner.scan();
      continue;
    }

    token = scanner.scan();
  }
  if (stack.length > 0) throw new Error("the file ends inside a template literal");
  return { comments, templates };
}

function lineNumber(source, position) {
  return source.slice(0, position).split("\n").length;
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

/** The line ranges a template literal covers, so a comment-shaped line in it is a finding. */
function templateLines(source, templates) {
  const starts = lineStarts(source);
  const lines = new Set();
  for (const template of templates) {
    for (let line = lineOf(starts, template.start); line <= lineOf(starts, template.end); line++) {
      lines.add(line);
    }
  }
  return lines;
}

function audit(scripts) {
  const problems = [];
  for (const script of scripts) {
    const { comments, templates } = scan(script.source);
    for (const comment of comments) {
      problems.push(
        `${script.file}:${lineNumber(script.source, comment.start)} — a comment in an instrument script`,
      );
    }
    const inTemplate = templateLines(script.source, templates);
    const text = script.source.split("\n");
    for (let index = 0; index < text.length; index++) {
      const line = text[index];
      if (!inTemplate.has(index + 1)) continue;
      if (/^\s*(\/\/|\/\*|\*)/.test(line)) {
        problems.push(
          `${script.file}:${index + 1} — a comment-only line inside a template literal, which is a comment in the page-side program`,
        );
      }
    }
  }
  return problems;
}

const manifest = JSON.parse(readFileSync(resolve(root, manifestFile), "utf8"));
const scripts = Object.keys(manifest.scripts)
  .toSorted()
  .map((name) => ({
    file: `${instrumentsDirectory}/${name}`,
    name,
    source: readFileSync(resolve(root, instrumentsDirectory, name), "utf8"),
  }));

function report(problems) {
  // oxlint-disable-next-line no-console -- a check's whole output is its result.
  console.error(
    `the instruments carry comments — the instrument scripts are code only, and the knowledge they used to hold is in the instruments skill and ${manifest.module}:\n\n` +
      problems.map((problem) => `  ${problem}`).join("\n"),
  );
}

function withComment(script) {
  return { ...script, source: `${script.source}\n// an injected comment\n` };
}

function withTemplateComment(script) {
  const { templates } = scan(script.source);
  const template = templates.find((entry) =>
    script.source.slice(entry.start, entry.end).includes("\n"),
  );
  if (template === undefined) return undefined;
  const newline = script.source.indexOf("\n", template.start);
  const source =
    script.source.slice(0, newline + 1) +
    "// an injected comment inside a template literal\n" +
    script.source.slice(newline + 1);
  return { ...script, source };
}

function falsify() {
  // oxlint-disable-next-line no-console -- a check's whole output is its result.
  const say = (line) => console.log(line);
  say("Falsification run — the check's own claims, injected one at a time");

  const baseline = audit(scripts);
  if (baseline.length > 0) {
    report(baseline);
    say("");
    say("FALSIFICATION FAILURE: the tree is already red, so an injection proves nothing");
    process.exitCode = 1;
    return;
  }
  say(`  green — the tree as it is, ${scripts.length} scripts checked`);

  const templateTarget = scripts.findIndex((script) => withTemplateComment(script) !== undefined);

  const injections = [
    {
      claim: "a comment in code",
      index: 0,
      script: withComment(scripts[0]),
      expect: (problems) =>
        problems.some(
          (problem) =>
            problem.includes(scripts[0].file) &&
            problem.includes("a comment in an instrument script"),
        ),
    },
    {
      claim: "a comment-only line inside a template literal",
      index: templateTarget,
      script: templateTarget === -1 ? undefined : withTemplateComment(scripts[templateTarget]),
      expect: (problems) =>
        problems.some(
          (problem) =>
            problem.includes(scripts[templateTarget].file) &&
            problem.includes("comment-only line inside a template literal"),
        ),
    },
  ];

  let failures = 0;
  for (const injection of injections) {
    if (injection.script === undefined) {
      failures++;
      say(
        `  STILL GREEN — ${injection.claim} (no script has a multi-line template to inject into)`,
      );
      continue;
    }
    const audited = scripts.map((script, index) =>
      index === injection.index ? injection.script : script,
    );
    const problems = audit(audited);
    const red = injection.expect(problems);
    if (!red) failures++;
    say(`  ${red ? "red" : "STILL GREEN"} — ${injection.claim} (${problems.length} problem(s))`);
  }

  const after = audit(scripts);
  if (after.length > 0) {
    failures++;
    report(after);
    say("STILL RED — the tree did not come back green after the injections");
  } else {
    say("  green — the tree as it is, after both injections");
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
  const problems = audit(scripts);
  if (problems.length > 0) {
    report(problems);
    process.exit(1);
  }
  // oxlint-disable-next-line no-console -- a check's whole output is its result.
  console.log(
    `${scripts.length} instrument scripts carry no comments, and none of them puts a comment in a page-side expression: ${scripts.map((script) => script.name).join(", ")}.`,
  );
}
