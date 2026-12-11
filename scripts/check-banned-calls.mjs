#!/usr/bin/env node
/**
 * A rule is a row of `RULES` that a line-by-line text scan matches; the
 * reasoning is `docs/adr/0024-the-source-rule-guard-is-a-text-scan.md`.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const EXTENSIONS = new Set([".ts", ".tsx", ".mjs", ".js", ".jsx"]);

/** Every source rule a linter cannot express; `audit` reads this table and nothing else. */
const RULES = [
  {
    name: "a scroll listener on window",
    directory: "apps/web/src",
    patterns: [/window\.addEventListener\(\s*["']scroll["']/],
    document: "apps/web/docs/design/motion.md",
    message: "A scroll listener on `window` is forbidden.",
  },
  {
    name: "a layout-metric read in the gate",
    directory: "apps/web/e2e",
    patterns: [
      /\b(?:scrollWidth|clientWidth|scrollHeight|clientHeight|getBoundingClientRect|getClientRects|offsetWidth|offsetHeight)\b/,
    ],
    document: "docs/adr/0012-playwright-for-the-browser-gate.md",
    message:
      "A claim about how the page is drawn belongs to the instruments in `apps/web/scripts/`, not to the gate; this row catches the DOM metrics with which such a claim is taken.",
  },
];

// A whole-line comment is skipped: the file that records a ban quotes the call it bans.
const COMMENT = /^\s*(?:\/\/|\/\*|\*)/;

/**
 * One pure pass: `{ path, text }` sources in, the problems in them out; a path is
 * repository-relative and slash-separated, so a rule reads only the sources under
 * its own directory.
 */
function audit(sources) {
  const problems = [];
  for (const rule of RULES) {
    for (const source of sources) {
      if (!source.path.startsWith(`${rule.directory}/`)) continue;
      source.text.split("\n").forEach((line, index) => {
        if (COMMENT.test(line)) return;
        if (!rule.patterns.some((pattern) => pattern.test(line))) return;
        problems.push({ rule: rule.name, path: source.path, line: index + 1 });
      });
    }
  }
  return problems;
}

/** Every source file under one directory, absolute, skipping build output. */
function* walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".next") continue;
      yield* walk(path);
    } else if (EXTENSIONS.has(extname(entry.name))) {
      yield path;
    }
  }
}

// `audit` stays pure; a rule's owning document is a filesystem fact, read where the sources are loaded.
for (const rule of RULES) {
  if (existsSync(join(ROOT, rule.document))) continue;
  console.error(
    `check-banned-calls: the rule "${rule.name}" names a document that does not exist: ${rule.document}`,
  );
  process.exit(1);
}

// One load per path, so two rules whose directories overlap count a source once.
const byPath = new Map();
for (const rule of RULES) {
  for (const path of walk(join(ROOT, rule.directory))) {
    const sourcePath = relative(ROOT, path).split(sep).join("/");
    if (!byPath.has(sourcePath)) byPath.set(sourcePath, path);
  }
}

const sources = [...byPath].map(([sourcePath, path]) => ({
  path: sourcePath,
  text: readFileSync(path, "utf8"),
}));

/** A check's whole output is its result. */
// oxlint-disable-next-line no-console -- a check's whole output is its result.
const say = (message) => console.log(message);

function report(problems) {
  for (const rule of RULES) {
    const hits = problems.filter((problem) => problem.rule === rule.name);
    if (hits.length === 0) continue;
    const count = `${hits.length} hit${hits.length === 1 ? "" : "s"}`;
    // oxlint-disable-next-line no-console -- a check's whole output is its result.
    console.error(`${rule.name} — ${count}; owned by ${rule.document}`);
    // oxlint-disable-next-line no-console -- a check's whole output is its result.
    console.error(`  ${rule.message}`);
    for (const problem of hits) {
      // oxlint-disable-next-line no-console -- a check's whole output is its result.
      console.error(`  ${problem.path}:${problem.line}`);
    }
    // oxlint-disable-next-line no-console -- a check's whole output is its result.
    console.error("");
  }
}

/**
 * One injection per rule, a source under that rule's own directory, held in memory;
 * the claim is the line the run prints when it goes red.
 */
const INJECTIONS = [
  {
    rule: "a scroll listener on window",
    claim: "a scroll listener inside apps/web/src",
    source: {
      path: "apps/web/src/falsify-probe.ts",
      text: 'window.addEventListener("scroll", () => {});\n',
    },
  },
  {
    rule: "a layout-metric read in the gate",
    claim: "a layout-metric read inside apps/web/e2e",
    source: {
      path: "apps/web/e2e/falsify-probe.ts",
      text: "const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;\n",
    },
  },
];

function falsify() {
  say("Falsification run — every source rule's own claim, injected one at a time");

  const baseline = audit(sources);
  if (baseline.length > 0) {
    report(baseline);
    say("");
    say("FALSIFICATION FAILURE: the tree is already red, so an injection proves nothing");
    process.exitCode = 1;
    return;
  }
  const directories = RULES.map((rule) => rule.directory).join(", ");
  say(`  green — the tree as it is, ${sources.length} sources in ${directories}`);

  let failures = 0;
  for (const rule of RULES) {
    const injection = INJECTIONS.find((candidate) => candidate.rule === rule.name);
    if (injection === undefined) {
      failures++;
      say(`  STILL GREEN — ${rule.name} has no injection of its own`);
      continue;
    }
    const problems = audit([...sources, injection.source]);
    const red =
      problems.length === 1 &&
      problems[0].rule === rule.name &&
      problems[0].path === injection.source.path &&
      problems[0].line === 1;
    if (!red) failures++;
    say(`  ${red ? "red" : "STILL GREEN"} — ${injection.claim} (${problems.length} problem(s))`);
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
      ? "\nALL FALSIFIED — every rule's injection turned it red, and the tree came back green"
      : `\n${failures} FALSIFICATION FAILURE(S)`,
  );
  process.exitCode = failures === 0 ? 0 : 1;
}

if (process.argv.slice(2).includes("--falsify")) {
  falsify();
} else {
  const problems = audit(sources);
  if (problems.length > 0) {
    report(problems);
    process.exit(1);
  }
  say(
    `no banned calls in ${RULES.map((rule) => rule.directory).join(", ")} — ` +
      `${RULES.length} rules, ${sources.length} sources.`,
  );
}
