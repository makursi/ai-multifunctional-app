# The review brief

The invariant half of a review axis's dispatch: what every review does, whatever
the ticket. A dispatch names the ticket, the worktree, the branch and the fixed
point the diff is taken from, and which axis the reviewer is — standards or
spec; it adds the ticket's own scope and nothing else. The dispatch protocol it
shares with an implementer, including why a pointer names a section, a symbol or
a document rather than a line, is the implementer brief's; this file adds only
what a review does with it.

## Setup

- **The axis is read-only.** It reads, measures and reports; it edits no file,
  commits nothing, pushes nothing and merges nothing, and the one file it writes
  is the diff dump in the OS temp directory. A repair belongs to an apply pass
  with a dispatch of its own.
- Confirm the base: `git -C <worktree> rev-parse <fixed-point>` resolves,
  `git -C <worktree> log --oneline <fixed-point>..HEAD` lists the commits, and
  `git -C <worktree> status --porcelain` is empty. A bad ref or an empty diff
  fails here, not after the reading.
- When the dispatch names a ticket, read it and its spec (`gh issue view <n>`);
  otherwise the diff's commit messages name the issues. The spec axis measures
  the diff against them; the standards axis measures it against the sources
  below.
- Issue every command with `git -C <worktree>`, never a `cd <worktree>;` prefix:
  the tree is named on the command, so a line copied out of the report still
  runs against the tree it was run on.

## Checks

- **Dump the diff once, then window it.**
  `git -C <worktree> diff <fixed-point>...HEAD > <temp>/review-<axis>.diff`,
  then read it by `offset` and `limit`. A `git diff` of a thousand lines is
  truncated by the tool, and ten narrowed `git diff -- <path>` calls is what
  that costs.
- **The standards sources, by name**: the root `AGENTS.md` and
  `apps/web/AGENTS.md`; ADR-0023,
  `docs/adr/0023-a-comment-carries-one-mechanism-and-knowledge-has-a-home.md`,
  and the model-invoked `code-comments` skill, read unconditionally because any
  diff can add or change a comment; the other ADRs by number under `docs/adr/`
  that the diff touches; `apps/web/docs/design.md` and the module under
  `apps/web/docs/design/` for each area the change touches; and the Tool's own
  `apps/web/src/tools/<slug>/rules.md` where the change touches a Tool.
  `CONTEXT.md` defines the words. Anything tooling already enforces is not a
  finding.
- **Every added or changed comment answers one question**: is it (a) one
  mechanism sentence the code cannot show, (b) a contract fact above an export,
  or (c) a pointer to the document that states the reason? A second unexplained
  sentence, history, a restatement of the line, and a pointer whose target does
  not state the sentence are findings.
- **A changed document still owns its pointers.** When the diff edits a
  document, read the comments that name it and check the sentence they point at
  is still stated; a documentation fix that orphans its pointers is a finding.
- **The spec axis** reads the ticket and its spec: quote the requirement a
  finding breaks, and name behaviour the spec did not ask for.
- **The diff is the subject**: read it and the files it names, not the
  repository end to end. A finding you cannot tie to one of the sources above is
  a judgement call, and says so.

## Landing

- The implementer brief owns the report — its shape, its budget and its
  single-report rule; read them there. This axis changes one part of the shape:
  the verdict and the findings go where the implementer brief's "what landed"
  goes, so a parent reads both reports the same way.
- What this axis adds is what a finding is: its kind (a documented breach, or a
  judgement call), its `file:symbol`, the source or spec line it breaks and the
  repair, worst first — a sentence and its evidence, not an essay, with the
  reasoning in the source the finding names rather than in the report.

## What this file does not repeat

The repo's rules are in the root and App `AGENTS.md` and in the sources named
above, and a review reads them there. This file carries only the dispatch
protocol: read-only, the diff once, the tree on every command, and the report.
