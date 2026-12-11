# The implementer brief

The invariant half of a background implementer's dispatch: what every
implementer does, whatever the ticket. A dispatch names the ticket, the
worktree, the branch and the integration branch; it adds the ticket's own scope
and nothing else. A dispatch names a section, a symbol or a document, never a
line number, because a line number rots on the next commit.

## Setup

- Confirm the base: `git log --oneline -3` shows the integration tip; if it does
  not, `git reset --hard <integration>`.
- Read the ticket and its spec (`gh issue view <n>`), then the rules the root
  and App `AGENTS.md` name. Before writing, read the prior Tool's file map and
  its own `rules.md`, not its README end to end; read the manual QA checklist
  only when the ticket touches a manual verification.
- A reason that wants a paragraph goes to the owning document first — the design
  module, the Tool's `rules.md`, an ADR, or the design notes — and the comment
  keeps one mechanism sentence and one root-relative pointer; before editing a
  comment, load the model-invoked `code-comments` skill.
- Build exactly the ticket. Anything it does not name is a later ticket.

## Checks

- The checks run under full access — the root `AGENTS.md` Gotchas says why and
  names the two strings — so ask for it once, before the first command, and if
  it cannot be granted, say so rather than hand-assembling the chain.
- When a second worktree holds the store lock, the package script run from
  `apps/web` is the same task without the extra pnpm layer.
- The gate with this worktree's own `PW_PORT`
  (`PW_PORT=<port> pnpm exec playwright test <spec>`); `.next` must exist from
  the build.
- Watch one new claim fail on purpose, restore it, rebuild, re-run.
- `pnpm gate` before reporting when the change touches code; if the chain cannot
  be run, running the steps by hand and reporting them is a different sentence
  from "the gate passed".

## Landing

- Commit in conventional-commit English.
- `git merge <integration>` before reporting, and resolve what comes up (a
  dispatch whose base is the branch itself has nothing to merge).
- Report once, in this order: what landed, the commands and their outcomes, what
  is unresolved, the branch and the commit. A survey or inventory report is a
  table of what exists with `file:line`, not a narrative (the 23,254-character
  inventory in #245 is the case it answers). Keep it to a few hundred words —
  the unresolved list is exempt — and put the reasoning in the Tool's `rules.md`
  and the commit body rather than in the report, because the parent reads the
  report to review the work. A second copy by message is processed as new input.

## What this file does not repeat

The repo's rules — copy, hit areas, dependencies, no third-party requests — are
in the root and App `AGENTS.md`, and an implementer reads them there. This file
carries only the dispatch protocol.
