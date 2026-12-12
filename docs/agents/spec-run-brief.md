# The spec-run brief

The invariant half of a spec run's dispatch: what the lead does, whatever the
tickets. The user-global `/implement-spec` skill owns the run's steps; a
ticket's own protocol is the implementer brief's and a review's is the review
brief's. This file adds only the lead's half.

## Dispatch

- **Dispatch the whole frontier in one message, then stop.** Every ready ticket
  starts from that message, each with its worktree, branch and integration
  branch, and a number that is its pointer. A background agent's closing message
  arrives by itself; a poll costs a full context re-send and returns only a
  timeout. Waiting is not a step.
- A ticket's worktree is `<temp>/toolbox-wt-<ticket>`, on
  `ticket/<ticket>-<slug>`, branched from the integration tip. The integration
  branch is checked out in the repository's own tree, the clone the person works
  in, and only that tree merges.
- **The tree a branch lives in owns its gate.** A ticket worktree runs
  `pnpm gate` with its own `PW_PORT`
  (`apps/web/AGENTS.md#running-two-worktrees-at-once`); the integration tree
  gates the tree each merge produced, and that is the run's sign-off.
- **Merging and pushing are full-access operations**: the root `AGENTS.md`
  gotcha names the action only a person can take; settle it before the merge,
  not at it.
- **A refactor's dispatch says its evidence is the findings and the exit code**,
  not a coverage line that counts files. A ticket that asks for byte identity
  says which stream and which line must not move.

## The finish

- **The pull request.** Open it from the integration branch, or mark the draft
  ready; its body names the spec, what closed each ticket, and `Closes #<n>` for
  every one of them.
- **The merge.** Merge it; where no pull request exists, close each ticket with
  the tracker's `gh issue close <n> --comment "<merge commit>"`.
- **The cleanup.** Remove every ticket worktree, delete its local branch and
  whatever was pushed; then put the integration tree on `main`, delete the
  integration branch locally and on the remote, and `git worktree prune`.
