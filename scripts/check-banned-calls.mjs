#!/usr/bin/env node
/**
 * The source rules no linter in this repository can express.
 *
 * Oxlint has no `no-restricted-syntax` (checked against its rule table), so the
 * rules are rows in `RULES` below: a name, the directory it reads, its patterns,
 * the document that owns it, and the sentence a hit prints. The scan is a text
 * scan — a rule here names a literal (`window.addEventListener("scroll")`, a
 * layout metric's property name), which is enough for a rule a linter cannot
 * express, and adding another is a row plus its injection — `--falsify` fails a
 * rule that has none — rather than a second script.
 *
 * The first row is unchanged behaviour: `apps/web/docs/design/motion.md` forbids
 * a `scroll` listener on `window`, because it is the doorway a scroll-driven
 * animation comes in through.
 *
 * The second row enforces `docs/adr/0012-playwright-for-the-browser-gate.md`:
 * `apps/web/e2e/` is the gate, and a measurement of how the page is drawn belongs
 * to the instruments in `apps/web/scripts/`. A claim about geometry is the
 * instruments' — the App's own measuring (placing a popover, a block handle) is
 * product code and does not live in this rule's directory.
 *
 * A line that only explains a rule is not a violation: the file that records a
 * ban quotes the call it bans, and so does the document it points at. Neither
 * row reads an AST, and a computed event name would not be the pattern.
 *
 * What this deliberately does not catch: `getComputedStyle`. The gate
 * legitimately reads a pseudo-element's `content` today
 * (`apps/web/e2e/rich-text-editor-page.ts`) to assert painted words, and a
 * computed-style read is how a claim about the words rather than the metrics is
 * taken; the rule is the layout metric, not the API that can also read one.
 * Playwright's `boundingBox()` and `viewportSize()` are outside it too: the gate
 * presses coordinates it has checked are on screen, at thirteen sites including
 * `apps/web/e2e/tool-page.ts`, and the root `AGENTS.md` prescribes that idiom.
 * They are how the gate reaches the control, not a claim about how the page
 * draws it — a claim about drawing is still the instruments'. Nor is a layout
 * metric read through a helper, or spelled in a string, a hit — the scan reads
 * source text, not behaviour.
 *
 * `--falsify` proves the rules can still go red. It loads the sources once,
 * audits them (which must be green), then feeds the audit one injected source per
 * rule — in memory, no file written to disk — requires each injection to produce
 * that rule's own problem, and requires the untouched tree to come back green.
 * It prints the vocabulary `scripts/check-doc-pointers.mjs` established: a green
 * line per phase, `red — <claim>` per injection, and `ALL FALSIFIED` or
 * `N FALSIFICATION FAILURE(S)` at the end. CI runs it beside that check's own
 * falsification run, so a rule that has stopped matching anything is loud rather
 * than remembered.
 *
 * Run with `pnpm check:banned-calls`.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const EXTENSIONS = new Set([".ts", ".tsx", ".mjs", ".js", ".jsx"]);

/**
 * Every source rule a linter cannot express. Adding one is a row plus its
 * injection: name its directory, its patterns, the document that owns it, and
 * the sentence a hit prints. `audit` reads this table and nothing else.
 */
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

// A line that only explains a rule is not a violation: the file that records a
// ban quotes the call it bans, and so does the document it points at.
const COMMENT = /^\s*(?:\/\/|\/\*|\*)/;

/**
 * One pure pass: a list of `{ path, text }` in, the problems in them out.
 * `path` is repository-relative and slash-separated, and a rule only reads the
 * sources under its own directory.
 *
 * @param {{ path: string, text: string }[]} sources
 * @returns {{ rule: string, path: string, line: number }[]}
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

// A rule's owning document is a citation, and a renamed document leaves it
// dangling with nothing else in the chain to notice. `audit` stays pure: this is
// a filesystem fact, read where the sources are loaded.
for (const rule of RULES) {
  if (existsSync(join(ROOT, rule.document))) continue;
  console.error(
    `check-banned-calls: the rule "${rule.name}" names a document that does not exist: ${rule.document}`,
  );
  process.exit(1);
}

// One load per path: a future rule whose directory overlaps another's must not
// count the same source twice in the green line's "N sources".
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
 * One injection per rule, each a source under that rule's own directory — in
 * memory, so nothing is written to the tree and a run cannot leave a probe
 * behind. The claim is the sentence the run prints when the injection goes red.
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
