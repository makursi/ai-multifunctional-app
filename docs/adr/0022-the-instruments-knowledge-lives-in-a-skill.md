# The instruments' knowledge lives in a skill

> **Scope**: this decision binds the **Instrument tier** — the six scripts under
> `apps/web/scripts/` (`touch-targets.mjs`, `touch-target-claims.mjs`,
> `ui-fingerprint.mjs`, `cdp.mjs`, `cdp-response.mjs`, `instrument-browser.mjs`)
> — and the two files that now hold their knowledge: the model-invoked project
> skill `.agents/skills/instruments/` and the manifest
> `apps/web/scripts/instruments.manifest.json`. It does not reach the Gate
> (`apps/web/e2e/`, `docs/adr/0012-playwright-for-the-browser-gate.md`), the
> 44px rule (`apps/web/docs/design/components.md`), the layer order
> (`apps/web/docs/design/checklist.md`), or a Tool's own rules
> (`docs/adr/0014-tool-scoped-rules-live-with-the-tool.md`). It supersedes
> `docs/adr/0019-the-instruments-rules-live-in-the-design-doc-set.md`'s "what
> deliberately stayed in the scripts".

The six instrument scripts carried roughly 2,400 lines of comments. ADR-0019
moved the **rules** into `apps/web/docs/design/instruments.md` and deliberately
left four things beside the code: each Claim's prose and its route to red, the
reason beside every function and wait, the machine-read directive lines inside
the page-side template literals, and the usage block. That split had three costs
that grew with the scripts:

- **The scripts could not be read as code.** A maintainer scrolling to a
  function waded through paragraphs, and the file whose first code line had once
  been line 117 was a document with code in it.
- **The prose was invisible to the agent that had to act on it.** A comment is
  not a context pointer: nothing loaded it when a session was asked to run the
  instruments, add a Claim, or explain why a reading reads 43. The design module
  is loaded only by whoever opens it, and the comments were never reachable by a
  trigger at all.
- **The owner asked for the comments to be gone.** The request was explicit: no
  comment line in the instrument scripts, and everything the comments carried in
  a skill.

The one convention in the way was the first-line pointer that named the module
owning each script's rules. Zero comments deletes that anchor, so the
replacement had to keep the guarantee rather than quietly weaken it.

## Decision

1. **The six scripts are code only.** No comment line anywhere, including the
   comment-shaped lines inside the page-side template literals. Those lines are
   string content to the file and comment trivia to the program the expression
   sends to the page; a backtick in one would end the outer template, which is
   why they existed as comments rather than as prose outside. No
   `oxlint-disable` directive either: `no-console` is turned off for the three
   scripts that print (`instrument-browser.mjs`, `touch-targets.mjs`,
   `ui-fingerprint.mjs`) in the App's lint config, because a script's output is
   its result.

2. **A model-invoked, repository-scoped skill, `instruments`, is the reader's
   companion.** It lives under `.agents/skills/instruments/`. Its description
   carries the trigger branches — run either instrument; add a Claim, page,
   section, hook or reading; read a red run or diff a fingerprint; change what
   the instruments measure; explain a script — so a fresh session reaches it
   without a slash command. `SKILL.md` carries the run recipe and the routing
   table; the reference files carry the code map, each Claim's prose, the
   per-function and per-wait reasons, and the arithmetic that used to sit inside
   the expressions. The skill is English, like the scripts and the ADRs; the
   design module stays Chinese.

3. **The rules stay in the design module.** The module owns what each instrument
   reads, how a Reading is taken, the shared reading semantics, what each
   deliberately refuses to read, and every exit-1 condition. The skill points at
   it and does not restate it; a comment that only restated the module became a
   pointer, not a copy.

4. **A manifest replaces the pointer line.** A small data file beside the
   scripts, `apps/web/scripts/instruments.manifest.json`, maps each script to
   the design module section that covers it. The existing two-way check reads
   the manifest: every `.mjs` in the directory is in it, every entry names a
   real script and a real section, and the module names every script back. The
   anchor is resolved as an existing heading — the manifest's whole job is the
   mapping, so a heading rename is a finding here, a deliberate reversal of
   ADR-0019's "the anchor is not read".

5. **A check keeps "no comments" a check rather than a habit.** A
   repository-level script, `scripts/check-instrument-comments.mjs`, reads the
   scripts' tokens (the repository's TypeScript scanner, not a line regex) and
   fails on any comment and on any comment-only line inside a template literal.
   It reads the scripts through the manifest, runs in the existing Docs step and
   the gate's fast list, and has its own falsification mode: one comment in code
   and one inside an expression must each go red before the tree comes back
   green.

6. **The migration is proved as a move.** Comment trivia was removed with the
   TypeScript scanner, blanks kept the line count, and the formatter settled the
   whitespace. The evidence: every non-comment token stream and all 324
   expression programs are equal to the pre-purge scripts; the non-comment line
   count is unchanged before formatting; `touch-targets`' sweep and `--falsify`
   print byte-identical output to a baseline captured before the purge; two
   fingerprint captures of one build are byte-identical and compare
   `ALL IDENTICAL`, before and after. No dependency, no new CI step, and CI is
   still the eight steps.

## Why a skill and not the design module

ADR-0019's own argument was that a rule and a usage block have different
readers. That distinction is the reason for this shape, not a rejection of it:
the rule reader opens the design module, the run/edit reader opens the code, and
only a model-invoked description reaches the second reader at the moment of the
task without being permanently loaded by the first. A usage block in the doc set
would be read by whoever opens the module for a rule; a usage block in the code
is read by whoever scrolls past it. The skill is the companion to the module,
not a second owner of its rules.

**The skill is not a comments graveyard.** A per-line reason loses the line it
explained when it moves, so the references are keyed by the function or section
the comment sat beside (`### measureFileMenu`, `### WALK`,
`### the falsification table`). A reason that could not survive the move had to
be named as dropped; the work produced a mapping from every comment block to its
destination and audited it rather than assuming it.

## Rejected options

- **Keep the comments, maintained by hand.** Rejected for the reasons above: the
  scripts read as documents, the prose was unreachable by trigger, and the owner
  asked for zero comments. The pointer would also have kept the old split's
  second problem — the usage block in a file that is no longer the place a run
  is looked up.
- **Move everything into the design module** (ADR-0019's own rejected
  alternative). Rejected with one change: "everything" goes to the skill, not
  the doc set. The doc set would have become a second copy of the Claim
  registry, and a reason a reader needs while editing would have moved to
  another file, read by the wrong reader.
- **Keep the first-line pointer comments as an exception.** Rejected: "no
  comments" with one comment is a preference, and the pointer is exactly the
  sentence the owner asked to remove. The manifest is the replacement that keeps
  the two-way guarantee without an exception.
- **A user-invoked skill.** Rejected: the agent must reach it when the work is
  instrument work, and no human wants to remember a slash command for a run
  recipe. The description is the context pointer.
- **A router skill.** Rejected: one skill with disclosed references is enough; a
  router would add a second call and a second thing to remember.
- **No no-comments check.** Rejected: two years of sediment is the default fate,
  and a convention enforced only by memory decays into a preference. The check
  is the falsifiable kind, not a reminder.
- **A line regex instead of a scanner.** Rejected: the scripts contain
  `http://`, selectors and whole programs inside template literals; a regex
  would either miss a comment or fail on string content. The scanner is what
  makes "no comments" checkable.
- **An exception for `oxlint-disable-next-line`.** Rejected: an exception in the
  rule for a linter directive is still a comment, and the directive was only
  needed because a script prints. The lint config now says that once, for the
  directory.

## Consequences

- **A rule has one home, and knowledge has one home.** A change to a rule
  touches the design module and the code; a change to usage, the code map, a
  Claim's prose or a reason touches the skill and the code.
- **A new script is covered without a second list.** It is added to the
  manifest; the doc check and the no-comments check both read that list.
- **The scripts' token streams are the proof.** A later edit that is meant to be
  a comment move can compare the same streams; a later edit that changes a token
  is a redesign and says so.
- **The skill's prose is held by review, not by a check.** No check can read a
  reference and say it is still true; the manifest catches a missing script or
  section, the falsification mode catches a guard that cannot fail, and the
  instrument's own numbers catch a reading that moved. The skill's accuracy is a
  review obligation, recorded here rather than implied.
- **The tier boundary is unchanged.** The axe check stays the gate's, the hit
  areas and snapshots stay the instruments', and ADR-0012 still owns the split.
