---
name: code-comments
description:
  Decides what a code comment may say and where the knowledge behind it lives.
  Use when writing or editing a comment; when a note is carrying a rule, a
  reason or a history; when a comment's reasoning should move into a document;
  or when adding a comment that points at one.
---

# code-comments

A comment is **one sentence stating a mechanism the code cannot show**. Every
other kind of knowledge a comment is asked to carry has a **home** somewhere
else, and the reader chooses the home.

The model and its measurements are
`docs/adr/0023-a-comment-carries-one-mechanism-and-knowledge-has-a-home.md`.
This skill is the test to apply to a sentence in front of you; the ADR is why
the test is shaped that way. `AGENTS.md` holds the three hard lines.

## The test

Ask in this order, and stop at the first **yes**:

1. **Does the reader need this to follow the line?** A byte layout, an ordering
   the browser enforces, a number that is not derivable, the reason a measured
   value is that value. Keep it, as one sentence, next to the line.
2. **Is this a rule for whoever edits the file next?** It goes to `AGENTS.md`
   when it binds the repository, the design doc set when it is site-level, and
   `src/tools/<slug>/rules.md` when it belongs to one Tool (ADR-0014). The
   comment becomes a pointer, or disappears.
3. **Is this why the structure is what it is?** It goes to an ADR when the
   decision is worth not re-litigating, to `docs/agents/design-notes.md` when it
   is a design tree a session settled, and to the design doc module that owns
   the area otherwise.
4. **Is this what a caller needs and the signature cannot say?** A precondition,
   a postcondition, a unit, a limit, a refusal, a side effect. It goes above the
   exported symbol, once, in either spelling: `/** */` is a convention here, not
   a separate category, and no tool in this repository reads a tag.

Anything left over is the fourth answer no one wants to give: it restates the
line, and the line already says it.

## The boundary

The test governs every comment you write or edit from now, including a `/** */`
block over a symbol that is not exported. The tree's older non-export JSDoc, and
the long paragraphs that cite no document, predate the rule: #314 did not sweep
them, and they are not re-opened here. The decision record states their
measurements; this skill points at it rather than restating them.

## The four homes

| the reader                                  | the home                                                 |
| ------------------------------------------- | -------------------------------------------------------- |
| the person reading this line                | the line, one sentence                                   |
| the person using this export                | the export's JSDoc, contract facts                       |
| the person editing this module next         | `AGENTS.md`, the design doc set, the Tool's `rules.md`   |
| the person asking why it is shaped this way | an ADR, `docs/agents/design-notes.md`, the design module |

## Moving a reason out

A reason that leaves a comment is a reason that must land somewhere first.

1. **Read the target document.** If it already states the sentence, the move is
   a deletion down to a pointer — the common case, because a comment that cites
   a document usually repeats it.
2. **Write it into the owning document when it is not there.** The target is the
   document the area already owns — an existing ADR, design module, Tool
   `rules.md`, or these notes — not a new file.
3. **Delete, leaving the sentence and the pointer.** A comment that keeps the
   reasoning and adds a pointer has made a second copy.

_Done when_ the document states the reason, the comment states one sentence and
one pointer, and the pointer resolves.

## Pointers

A pointer is a path written **from the repository root** —
`apps/web/docs/design/components.md`, never `docs/design/components.md` and
never `scripts/touch-targets.mjs` for a file under `apps/web/scripts/`.
`apps/web/AGENTS.md` states the rule, and `pnpm check:comment-pointers` holds
the half a machine can see.

A pointer names where the reasoning is; it does not promise the reasoning is
true. Resolving the path is the whole of the mechanical check — whether the
document actually states the sentence, or is the authority for it at all, is
review's job.

## Two shapes, from this tree

- **Kept** — `src/tools/image-to-pdf/core/sniff.ts:54`: the major brand sits at
  byte 8 and the compatible brands follow in four-byte groups. The line is
  unreadable without it, and nothing else in the repository says it.
- **Moved** — `src/tools/rich-text-editor/block-handle/block-handle.tsx:77-172`,
  96 lines that `src/tools/rich-text-editor/rules.md:765-960` already states.
  What survives beside the code is the sentence a reader needs at the handle,
  and a pointer.

## The sweep

The batches, their order and their evidence are decision 6 of the ADR. Two
habits while running one:

- **One batch, one reason.** A file touched for its comments is not touched for
  anything else in the same commit, so the diff stays comment-only and the move
  is provable.
- **Read before deleting.** A reason deleted from a file whose document does not
  state it is a reason destroyed, and no test will notice.
