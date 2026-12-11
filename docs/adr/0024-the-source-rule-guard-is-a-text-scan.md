# The source-rule guard is a text scan, and falsification proves a rule can still fire

> **Scope**: this decision binds `scripts/check-banned-calls.mjs` — its `RULES`
> table, its `audit` pass, its injections and its two runs — and the two
> documents that own the rules it carries: `apps/web/docs/design/motion.md` and
> `docs/adr/0012-playwright-for-the-browser-gate.md`. It points at the two files
> that hold the shapes the guard deliberately leaves alone,
> `apps/web/e2e/rich-text-editor-page.ts` and `apps/web/e2e/tool-page.ts`, and
> at `scripts/gate.mjs` and `.github/workflows/ci.yml`, which run it. It does
> not reach the instruments' own check
> (`docs/adr/0022-the-instruments-knowledge-lives-in-a-skill.md`), the comment
> convention that sent this reasoning here
> (`docs/adr/0023-a-comment-carries-one-mechanism-and-knowledge-has-a-home.md`),
> or the lint config: the guard exists because the linter cannot express these
> rules.

The repository has source rules no linter can express. Oxlint has no
`no-restricted-syntax` — checked against its rule table — so a rule that is a
shape of source rather than a style lives in a repository script with a table of
its own. Two stand today. A `scroll` listener on `window` in `apps/web/src`,
which `apps/web/docs/design/motion.md` owns: the site's entrance is
load-triggered, it installs no animation library, and a scroll listener is the
doorway a scroll-driven animation comes in through. And a DOM layout-metric read
in `apps/web/e2e`, which `docs/adr/0012-playwright-for-the-browser-gate.md`
owns: a claim about how the page is drawn belongs to the instruments in
`apps/web/scripts/`, not to the gate.

The guard carried a 50-line header arguing its own design: what it catches, what
it deliberately cannot, why it reads text instead of an AST, and what
`--falsify` proves. That reasoning had no home besides the comment, and the
convention that landed in ADR-0023 says a comment states one mechanism while the
reasoning moves to the document that owns it. This record is that home; the
header is now one sentence and a pointer, and the behaviour and output it
described are unchanged.

## Decision

1. **A rule is a row, and the audit is one text pass.** `RULES` holds every
   rule: a `name`, the `directory` it reads, its `patterns`, the `document` that
   owns it, and the `message` a hit prints. `audit` takes sources as
   `{ path, text }`, reads each source under the row's directory line by line,
   skips a whole-line comment, and records `{ rule, path, line }` for every
   other line a pattern matches. The walk covers `.ts`, `.tsx`, `.mjs`, `.js`
   and `.jsx` files, skips `node_modules` and `.next`, and the path is
   repository-relative and slash-separated, so a row's directory is a prefix
   rather than a resolved path. Nothing else decides a hit.

2. **The two rows, and what each catches.** The first names the literal
   `window.addEventListener("scroll")` in `apps/web/src`; the second names the
   eight DOM layout metrics — `scrollWidth`, `clientWidth`, `scrollHeight`,
   `clientHeight`, `getBoundingClientRect`, `getClientRects`, `offsetWidth`,
   `offsetHeight` — in `apps/web/e2e`. A hit prints the rule's count, its owning
   document, the sentence it exists for, and each `path:line`; a green run
   prints the directories, the rule count and the source count.

3. **A line that only explains a rule is not a violation.** The file that
   records a ban quotes the call it bans, and so does the document it points at;
   the whole-line comment skip is what lets a rule live beside its own
   documentation. The scan does not know syntax, so the skip is a line
   judgement, not a parse: a call quoted after code in a trailing comment is a
   hit, and the limits below say so.

4. **Each rule names the document that owns it, and the guard refuses to run
   without it.** Before the audit, every `document` is resolved with
   `existsSync`; a missing one exits 1 naming the rule and the path rather than
   reporting a rule whose authority has moved. `audit` stays pure — this is a
   filesystem fact, read where the sources are loaded — so a renamed document
   fails loudly instead of leaving a citation that names nothing.

5. **One load per path, and the table is the list.** A source is loaded once
   even when two rule directories overlap, so the green line's source count is
   the number of files read rather than the number of rows that read them.
   Adding a rule is a row plus its injection — `--falsify` fails a rule that has
   none — so a new rule cannot land uncovered, and the guard has one list rather
   than a second script.

## What it deliberately does not catch

The two rows are narrower than the rules they stand for. These are outside them
on purpose:

| the shape                                  | why it is not a hit                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getComputedStyle`                         | The gate legitimately reads a pseudo-element's computed `content` today (`apps/web/e2e/rich-text-editor-page.ts`): the placeholder a visitor's eye sees is a `::before`, and the computed value is the only place those words exist. That is a claim about painted words, not about the page's metrics; the rule is the layout metric, not the API that can also read one. |
| `boundingBox()` and `viewportSize()`       | The gate presses coordinates it has checked are on screen — root `AGENTS.md` prescribes that idiom and `apps/web/e2e/tool-page.ts` implements it. They are how a press reaches the control, not a claim about how the page draws it; a claim about drawing is still the instruments'.                                                                                      |
| a layout metric read through a helper      | The helper's line is under `apps/web/src`, where this row does not read, and the gate's line names no metric; a helper written inside `apps/web/e2e` is caught at its own line, because that is where the metric is spelled.                                                                                                                                               |
| a metric whose name is spelled in a string | When the string is built rather than written — `el["scroll" + "Width"]` — the text never spells the property, so there is nothing to match. A literal `"scrollWidth"` is still source text and is a hit; that is the false positive named below, not a deliberate exclusion.                                                                                               |
| a computed event name                      | `window.addEventListener(eventName, …)` is not the literal `"scroll"` the row names; the pattern is the event, and a name that arrives from a variable or a template is outside it.                                                                                                                                                                                        |
| a call outside the row's directory         | A layout metric in product code — placing a popover, a block handle — is `apps/web/src` and outside the gate's row by design. The walk also reads only the five extensions and skips `node_modules` and `.next`.                                                                                                                                                           |
| a call broken across lines                 | The patterns are tested line by line: `window` on one line and `.addEventListener(` on the next are not the pattern. This is a blind spot rather than a decision, recorded so a green run is not read as proof the call is absent.                                                                                                                                         |

The scan is a line scan, so it has the costs a line scan has. A banned call
quoted after code on the same line is a hit, because only a line that is wholly
a comment is skipped; a call split across lines is not, because no line holds
the pattern. The first is a false positive a reader can fix by moving the
quotation to its own comment line; the second is a blind spot no check here can
close.

## Why source text, and not an AST

The rules are literals. `window.addEventListener("scroll")` and the eight metric
property names are text before they are syntax, and an AST would add one thing:
it would know the literal is a string rather than an argument. It would not turn
the cases above into hits. A metric reached through a helper is a call graph, a
name built at runtime is a value, and a computed event name is data — none of
those is a syntax question, and the layout claim behind them stays review's.

A parser would also be a dependency and a version to pin in a root script that
imports only `node:` modules, for two rules whose patterns a reader can run by
hand against a line. Where the subject is the comment boundary, this repository
does use the TypeScript scanner (`scripts/check-instrument-comments.mjs`,
ADR-0022): a line regex cannot tell `//` in an `http://` URL from a comment, and
that check's subject is exactly that distinction. Here the subject is a literal,
and text is the right resolution for it.

The falsification shape depends on the same choice. An injection is one more
`{ path, text }` in the list `audit` already takes — no program to build, no
parse to succeed — so the run exercises the same pass on the same data with one
element more, and writes nothing to disk. An AST would keep the run possible,
but it would make the probe a source that has to parse and the audit's purity a
claim about a parser rather than about an array.

If a rule ever needs to know that a metric was read through a helper, this
decision is the one to revisit: at that point the guard has stopped being a text
rule, and the linter that could express it is a different thing.

## What the falsification run means

`pnpm check:banned-calls --falsify` is the guard's own regression test, and it
has to be, because the guard has no other seam: its whole output is its result,
like the other repository-level checks. The run has one contract, in four steps.

1. **The tree must be green before anything is injected.** The run loads the
   sources once, audits them, and prints the green line with the source count.
   If the tree is red it prints the problems and
   `FALSIFICATION FAILURE: the tree is already red, so an injection proves nothing`,
   and exits 1 — an injection on a red tree cannot say whether the red is its
   own rule or an unrelated violation.

2. **Each rule gets its own injected source, in memory.** The injection is a
   source under that rule's own directory, appended to the loaded list; nothing
   is written to the tree, so a crashed run leaves no probe and a second run
   cannot see the first. The run audits the augmented list and requires exactly
   one problem, that rule's own, at the injection's path and line 1. It prints
   `red — <claim>` when that holds and `STILL GREEN — <claim> (N problem(s))`
   when it does not. A rule with no injection prints
   `STILL GREEN — <rule> has no injection of its own` and fails the run.

3. **The untouched tree must come back green.** The run audits the original
   sources again and prints `green — the tree as it is, after every injection`.
   This is the second half of the contract: the injection must not have mutated
   the list, and the green line after every injection says the run read the
   tree, not a cached result.

4. **The terminal line is the verdict.**
   `ALL FALSIFIED — every rule's injection turned it red, and the tree came back green`,
   or `N FALSIFICATION FAILURE(S)`, with exit 1 on any failure. The vocabulary —
   a green line per phase, `red — <claim>` per injection, the terminal line — is
   `scripts/check-doc-pointers.mjs`'s, so the repository's falsification modes
   read alike.

In-memory is not an implementation detail. A probe written to disk would leave a
file behind on a crash, race a concurrent run in the same worktree, and make
"the tree came back green" a fact about the filesystem; the injection here is a
map entry, and the only difference between the two audits is one element of the
array.

**What a stale rule looks like.** The mode exists for one failure: a rule that
has stopped matching anything. A pattern edited until it no longer matches its
own probe — a typo in the regex, a renamed API, a row whose injection was never
added — prints `STILL GREEN` and exits 1, so the decay is loud rather than
remembered. That is what the run is for. It is not proof that the rule still
protects anything: a rule whose subject has changed shape but whose pattern
still matches its probe is green on the tree and red on the probe, and nothing
in this run can tell the difference. The rule's owning document, the green
line's source count, and a reader who checks that the shape the rule names still
exists in the directory are what catch that. The guard's green means "no line
spells the banned shape in the directory the row reads" — never "the rule is
still needed", and never "no claim about drawing was taken".

## Rejected options

- **An AST — the TypeScript compiler, or this repository's scanner — over the
  sources.** It would know a literal is a string rather than an argument, and it
  would not see the helper, the runtime name or the computed event. The parser
  is a dependency and a version in a root script that imports only `node:`, for
  two rules that are literals. The falsification mode also stays a list element
  rather than a parse.
- **An oxlint rule.** `no-restricted-syntax` does not exist in oxlint 1.82.0's
  rule table; a custom rule would be a plugin, a build and a dependency for two
  rows. The repository's linter is the first resort, and it cannot express
  these.
- **Treating `getComputedStyle`, `boundingBox()` or `viewportSize()` as banned
  APIs.** It would fail the gate's legitimate readings: the placeholder's
  computed content (`apps/web/e2e/rich-text-editor-page.ts`) and the coordinate
  idiom every press uses (`apps/web/e2e/tool-page.ts`). The claim, not the API,
  is what a rule is about.
- **A semantic rule for "a layout metric read", with type information.** It
  would be a second linter, a project service and a slow pass for two rules, and
  the judgement "this reads a metric to claim how the page is drawn" is the one
  no check can make; ADR-0023 already assigns it to review.
- **A probe file written to disk and the whole check re-run.** It leaves a probe
  behind on a crash, races a second run, and makes "the tree came back green" a
  fact about a file rather than about the list the audit was given. The
  in-memory injection is the same audit with one more element.
- **Falsifying by deleting a rule, or by asserting the table is non-empty.**
  That proves the table has rows, not that a pattern still matches a source; the
  injection is what proves the scan still reports.
- **A second script per rule.** The table is the list; the falsification mode
  reads it, so a new rule is a row and a probe rather than another gate step.
- **A check that also asserts the owning document states the rule.** It would be
  reading meaning. A pointer can resolve and lie (ADR-0023), so existence is the
  mechanical half and review holds the sentence.

## Consequences

- **A rule has two homes and one edit.** The row and the document it names are
  changed together; the guard exits 1 if the document is renamed, and
  `--falsify` exits 1 if the row loses its probe.
- **The blind spots are stated once.** A reader who asks why `getComputedStyle`
  passes, or why the gate's coordinate idiom is allowed, finds the answer here
  rather than in the header, and a reviewer can check a new rule against the
  same list.
- **A green run is evidence of a shape, not of a claim.** No line spells the
  banned call in the directory the row reads; that is not a statement that the
  rule still matters or that no metric was read through a helper. Review owns
  the difference, as it owns ADR-0023's two judgements.
- **The next rule is cheap and covered.** A row, a pattern, an owning document
  and an injection; the gate's fast list already runs both modes, and the table
  is the only list.
- **The guard shares the source checks' shape.** A table, one pass, a green
  line, a per-rule injection and a terminal line, as
  `scripts/check-doc-pointers.mjs` set it. If the rule count grows or one rule
  needs semantics, this record is the one to supersede.
- **The header is a sentence and a pointer.** The reasoning is here; a change to
  the design edits this record, and the header changes only when the mechanism
  sentence does.
