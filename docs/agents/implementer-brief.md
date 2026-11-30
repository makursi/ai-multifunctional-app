# The implementer brief

The invariant half of a background implementer's dispatch: what every implementer does, whatever the ticket. A dispatch names the ticket, the worktree, the branch and the integration branch; it adds the ticket's own scope and nothing else.

## Setup

- Confirm the base: `git log --oneline -3` shows the integration tip; if it does not, `git reset --hard <integration>`.
- Read the ticket and its spec (`gh issue view <n>`), then the rules the root and App `AGENTS.md` name. Before writing, read the prior Tool's file map and its own `rules.md`, not its README end to end; read the manual QA checklist only when the ticket touches a manual verification. A Tool's own measuring in the App — placing a popover, a block handle — is product code and not the banned layout-metric read.
- Build exactly the ticket. Anything it does not name is a later ticket.

## Checks

- A session confined to writes cannot run the checks (`pnpm`'s store lock, oxfmt's spawn); the two error strings and the two cases are in `apps/web/AGENTS.md`. The checks run under full access — ask for it once, before the first command — and if it cannot be granted, say so rather than hand-assembling the chain.
- When a second worktree holds the store lock, the package script run from `apps/web` is the same task without the extra pnpm layer.
- The gate with this worktree's own `PW_PORT` (`PW_PORT=<port> pnpm exec playwright test <spec>`); `.next` must exist from the build.
- Watch one new claim fail on purpose, restore it, rebuild, re-run.
- `pnpm gate` before reporting when the change touches code; if the eight-step chain cannot be run, running the steps by hand and reporting them is a different sentence from "the gate passed".

## Landing

- Commit in conventional-commit English.
- `git merge <integration>` before reporting, and resolve what comes up; when the dispatch names no integration branch — one ticket, one branch — there is nothing to merge, and the branch is the base.
- Report once, in this order: what landed, the commands and their outcomes, what is unresolved, the branch and the commit. Keep it to a few hundred words — the unresolved list is exempt — and put the reasoning in the Tool's `rules.md` and the commit body rather than in the report, because the parent reads the report to review the work. A second copy by message is processed as new input.

## What this file does not repeat

The repo's rules — copy, hit areas, dependencies, no third-party requests — are in the root and App `AGENTS.md`, and an implementer reads them there. This file carries only the dispatch protocol.
