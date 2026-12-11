# A comment carries one mechanism, and the knowledge behind it has a home

> **Scope**: this decision binds the comments in first-party source —
> `apps/web/src`, `apps/web/e2e`, `scripts/`, and the config files that carry a
> reason. It excludes three places on purpose. The six instrument scripts under
> `apps/web/scripts/` keep their own owner,
> `docs/adr/0022-the-instruments-knowledge-lives-in-a-skill.md`; its rule is now
> an instance of this one rather than an exception to it. The vendored Primitive
> layer, `apps/web/src/components/ui/`, is regenerated, so a comment there is a
> comment the next generation deletes. And the design doc set's own prose is not
> governed here: it is where the reasoning goes. Commit messages keep their own
> convention.

Measured on 2026-12-11, across 302 first-party files: **3,611 comments, 15,840
lines, in 264 files.** That is not one surface. It is three, and the convention
had no verdict for the largest of them:

| surface                     |     lines |      share |
| --------------------------- | --------: | ---------: |
| non-JSDoc notes (`//`)      |     4,707 |     29.7 % |
| JSDoc on an exported symbol |     4,399 |     27.8 % |
| **JSDoc on anything else**  | **6,734** | **42.5 %** |

The tree is closer to a target than its volume suggests. There is not one TODO,
FIXME, HACK, XXX or BUG marker in it — the only `todo` in the repository is a
slash-menu search keyword (`src/tools/rich-text-editor/core/commands.ts:300`) —
not one line of commented-out code, and not one section banner. What it does
carry is 121 trailing notes, 59 file-header blocks, 40 `oxlint-disable`
directives (39 with their `-- reason`), and **150 comments that name a
document**, of which 129 repeat a reason the document already states.

ADR-0019 measured the same disease in the instrument scripts and named it: _"27
passages in the scripts had a counterpart in the docs, and the copies rotted."_
It answered by keeping the reasons beside the code. ADR-0022 then answered
differently for the same scripts. Both answers were local; nothing said what the
general rule is, so a third round re-derived it.

## Decision

1. **The cut is the reader, not the content.** A piece of knowledge has one
   home, chosen by who reads it and when:

   | the reader                                       | the home                                                                           |
   | ------------------------------------------------ | ---------------------------------------------------------------------------------- |
   | the person reading this line                     | the line, as one sentence                                                          |
   | the person using this export                     | the export's JSDoc, as a contract fact                                             |
   | the person editing this module next              | `AGENTS.md`, the design doc set, or the Tool's `rules.md`                          |
   | the person asking why it is shaped this way      | an ADR, `docs/agents/design-notes.md`, or the design doc module that owns the area |
   | the agent that must act without opening anything | a skill                                                                            |

2. **A comment states one mechanism, in one sentence.** The sentence says what
   the code cannot show: a byte layout, an ordering the browser enforces, a
   number that is not derivable, the reason a measured value is that value. It
   carries no rationale, no history, and no restatement of the line beneath it.
   A second sentence is a document that has not been moved yet.

3. **A contract fact may be stated once, above the exported symbol.** What a
   caller needs and the signature cannot say: a precondition, a postcondition, a
   unit, a limit, a refusal, a side effect. **JSDoc is a spelling, not a
   category** — `/** */` and `//` carry the same kind of sentence, and in this
   repository no JSDoc block carries a tag at all (`@param`, `@returns`,
   `@throws`, `@see`, `@deprecated`: zero occurrences in 1,623 blocks) and no
   tool reads them. The shape rule of decision 2 applies to both spellings; only
   the allowance for a contract fact distinguishes the export.

4. **The vendored Primitive layer carries no comment.** The generator rewrites
   the directory, so a comment there is lost silently at the next generation.
   The six blocks that stand there today state how a component deviates from the
   registry; those statements move to `apps/web/docs/design/components.md`,
   where a reader who is not regenerating anything can hold them.

5. **A pointer names a path from the repository root.** A comment that cites a
   document, an ADR, a script or a design module is a pointer, and its target is
   written the way `apps/web/AGENTS.md` already requires: root-relative, never
   bare. A pointer that does not resolve is a defect of the comment, not of the
   document. Three do not resolve today —
   `src/tools/rich-text-editor/command-toggle/command-toggle.tsx:12` names
   `docs/design/components.md`, and `e2e/interaction.spec.ts:34` and
   `e2e/rich-text-editor.spec.ts:3332` name `scripts/touch-targets.mjs` — and
   three more resolve to the wrong authority:
   `components/tool-page/tool-page.tsx:8` cites ADR-0001 for a sentence in
   `apps/web/docs/adding-a-tool.md:57`,
   `tools/image-to-pdf/core/__tests__/pdf.test.ts:311` cites ADR-0020 for a
   sentence in that Tool's `rules.md:227`, and `app/globals.css:477` cites
   `layout.md` for a sentence in `cover-generator/rules.md:42`.

6. **The sweep is a move, and it runs in three batches.** The 13 reasons that
   exist in no document move into their receiving document first (198 lines).
   The 129 reasons the cited document already carries are deleted down to a
   sentence and a pointer (1,976 lines). The six defects of decision 5 are
   repaired in the batch that touches their file. The evidence for a batch is
   that the diff is comment-only and that every deleted reason matches a
   sentence in the document that owns it; a reason that cannot be matched has
   not been moved yet. **Batch 1 result (2026-12-11):** the reasons landed as
   eight moves plus the source-rule guard's own record, and the re-derived
   eight-row list with its reconciliation is in `docs/agents/design-notes.md`
   under `One mechanism per comment`.

7. **The rule has three homes, and none restates the others.** `AGENTS.md` holds
   the hard lines an agent must not need to look up. The model-invoked
   `code-comments` skill holds the test to apply to a sentence in front of you.
   This ADR holds the model, the measurements and the sweep. The skill does not
   restate this reasoning; this ADR does not restate the skill's test.

## Why the reader, and not the content

The document's own three classes — algorithm, instruction, context — are content
kinds, and content kinds have no owner: a "why" sentence is context to one
reader and the only thing keeping a line alive to another. The reader is a fact
about the sentence, so it decides the home without a judgement call.

The measurement supports the shape too. In a sample of 40 notes, short comments
survive (35 %) and long paragraphs do not (16 % by line): every paragraph is a
document standing in the wrong file. Extrapolated, ~24 % of the 4,707 note lines
stay in source and ~50 % relocate.

And the relocation is mostly deletion, not writing. Of the 150 comments that
name a document, 129 repeat a reason the document already carries — the design
doc set is, in effect, the comment archive. A sweep that reads the target
document before deleting is therefore cheap; a sweep that writes new documents
first would do the work twice.

## Rejected options

- **Zero comments everywhere, as ADR-0022 did for the scripts.** The scripts had
  no export surface; `src/` has 626 exported symbols whose JSDoc is 4,399 lines
  that a caller reads, and the sample found nothing there worth deleting (0 %).
  The instruments purge was also 2,400 lines against 4,707 governed note lines
  and a different act: it removed the only copy, because the module already held
  it.
- **Keep the rationale in the code and maintain it by hand.** Measured: 129 of
  150 pointer comments already duplicate a document, and ADR-0019's 27
  duplicated passages rotted twice. A reason with two homes has two answers to
  "where do I edit it".
- **Require a pointer on every comment.** Only two of the 150 are pointer-only
  today, so the rule would manufacture pointers — and the three broken ones show
  the failure mode is a stale target, not a missing one. A pointer is worth
  having when the reader standing there needs the reasoning.
- **A baseline or ratchet in the gate: tolerate today's violations, fail the new
  ones.** The repository's checks require zero violations and refuse to falsify
  on a red tree, because an injection on a red tree proves nothing. Inventing a
  fifth kind of mechanism to avoid a decision is the sediment this ADR is about.
  `pnpm census:comments` is not that mechanism: it is a local report, its
  baseline is a point in time, and no check reads it
  (`docs/agents/design-notes.md#the-post-sweep-baseline-2026-12-11`).
- **An oxlint rule.** oxlint 1.82.0 has no rule that bans comments. Its eight
  comment-named rules are content and style rules — `capitalized-comments`,
  `no-inline-comments`, `no-warning-comments`, the two `ban-ts*comment` rules,
  `react/jsx-no-comment-textnodes`, and the two `no-commented-out-tests` — the
  categories holding most of them are off, and the only one live here flags JSX
  text, not a comment. A rule that cannot see "this restates the code" belongs
  to the tier that can: review.
- **Leave JSDoc on non-exported symbols out of scope.** It is 6,734 lines, 42.5
  % of the mass, and mostly the mechanism sentence the rule keeps. Excluding it
  would leave the largest bucket with no verdict for the second time.
- **Move the reasoning into the design doc set wholesale.** That set is Chinese
  and UI-shaped, and a comment's reader is standing at a line of TypeScript. The
  reader cut sends each sentence to the home that is already the right one,
  which is usually a Tool's `rules.md` — where 129 of the 150 already point.

## Consequences

- **The work is deletion with a check on the other side.** ~1,976 comment lines
  go, ~198 go after a document edit, and ~750 stay verbatim. The batch that
  deletes reads the target document first, because a reason deleted from a
  source file whose document does not state it is a reason destroyed.
- **Half of this rule is review's, permanently.** "This restates the code" and
  "the reason is in the wrong home" are judgements no check can make. The
  pointer rule is the part a machine can hold, and it lands as its own change;
  until it does, the three broken pointers are repaired by hand.
- **Thirteen reasons acquire a document.** The largest is
  `scripts/check-banned-calls.mjs`'s own 50-line guard design, which has no home
  today and needs one before its comment can shrink.
- **The rule begins at this decision, not at the tree it measured.** It governs
  every comment written or edited after this decision — JSDoc on a non-exported
  symbol included. The measured 6,734-line non-export JSDoc mass and the 107
  long non-citing paragraphs were not swept by #314 and are not re-opened by
  this change; the area tickets' line-level bar applied to the comments their
  sweeps touched. Batch 1's count is settled as recorded in
  `docs/agents/design-notes.md` under `One mechanism per comment`; this decision
  neither re-derives it nor pads it.
- **The instruments' convention becomes a special case of this one.** ADR-0022's
  rule keeps its force for six files that have no export surface; this ADR
  explains why it does not generalise.
- **Language is unchanged.** Code comments, ADRs and this skill are English; the
  design doc set stays Chinese, and a pointer crosses that boundary without
  translation.
