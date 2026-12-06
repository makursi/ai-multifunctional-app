# The review brief

The invariant half of a review axis's dispatch: what every review does, whatever
the ticket. A dispatch names the ticket, the worktree, the branch and the fixed
point the diff is taken from, and which axis the reviewer is — standards or
spec; it adds the ticket's own scope and nothing else. A dispatch names a
section, a symbol or a document, never a line number, because a line number rots
on the next commit.

## Setup

- **The axis is read-only.** It reads, measures and reports; it edits no file,
  commits nothing, pushes nothing and merges nothing, and the one file it writes
  is the diff dump in the OS temp directory. A repair belongs to an apply pass
  with a dispatch of its own.
- Confirm the base: `git -C <worktree> rev-parse <fixed-point>` resolves,
  `git -C <worktree> log --oneline <fixed-point>..HEAD` lists the commits, and
  `git -C <worktree> status --porcelain` is empty. A bad ref or an empty diff
  fails here, not after the reading.
- Read the ticket and its spec (`gh issue view <n>`). The spec axis measures the
  diff against them; the standards axis measures it against the sources below.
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
  `apps/web/AGENTS.md`; the ADRs by number under `docs/adr/` that the diff
  touches; `apps/web/docs/design.md` and the module under
  `apps/web/docs/design/` for each area the change touches; and the Tool's own
  `apps/web/src/tools/<slug>/rules.md` where the change touches a Tool.
  `CONTEXT.md` defines the words. Anything tooling already enforces is not a
  finding.
- **The spec axis** reads the ticket and its spec: quote the requirement a
  finding breaks, and name behaviour the spec did not ask for.
- **The diff is the subject**: read it and the files it names, not the
  repository end to end. A finding you cannot tie to one of the sources above is
  a judgement call, and says so.

## Landing

- Report once, in this order: the verdict and the findings — each finding as its
  kind (a documented breach, or a judgement call), its `file:symbol`, the source
  or spec line it breaks and the repair, worst first — then the commands and
  their outcomes, what is unresolved, and the branch and the commit reviewed.
  Those are the implementer brief's four parts, with the findings where its
  "what landed" goes, so a parent reads both reports the same way.
- Keep it to a few hundred words — a finding is a sentence and its evidence, not
  an essay — and put the reasoning in the source the finding names rather than
  in the report, because the parent reads the report to decide what to apply. A
  second copy by message is processed as new input.

## What this file does not repeat

The repo's rules are in the root and App `AGENTS.md` and in the sources named
above, and a review reads them there. This file carries only the dispatch
protocol: read-only, the diff once, the tree on every command, and the report.
