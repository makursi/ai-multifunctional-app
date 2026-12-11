# The tier boundary

The repository splits browser checks by **what they claim**, not by the tool
they use. Both tiers run in a real browser; one measures, the other asserts.

| Tier           | Lives in                             | Answers                                                                                                    | Runs in CI                              |
| -------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| **Instrument** | `apps/web/scripts/`                  | what the rendered page draws, and how big a hit area is — numbers, not a verdict about behaviour           | the hit areas, yes; the fingerprint, no |
| **Gate**       | `apps/web/e2e/` (`@playwright/test`) | what the site does — the bytes it exports, the records it stores, the blocks it imports, a control pressed | yes                                     |

`docs/adr/0012-playwright-for-the-browser-gate.md` owns the split. A claim about
how something is drawn goes in `scripts/`; a claim about what it does goes in
`e2e/`; when it could be either, `scripts/` wins, because geometry wants pixels
rather than an expectation. Reaching a state is not asserting it: an instrument
may type, press, drop a file or open a menu to get the page to the state it
measures, but it must not then assert that the press did what the press was for.

The **axe** accessibility check is the gate's
(`apps/web/e2e/accessibility.spec.ts`), not an instrument: one pass/fail with no
number to print and no injection route that could serve as a falsification
table. It rides `pnpm e2e`; CI stays eight steps. The instruments keep the 44px
hit-area rule; axe's `target-size` rule is not a substitute for it.

`docs/adr/0022-the-instruments-knowledge-lives-in-a-skill.md` records why the
scripts' knowledge is this model-invoked skill rather than comments: the rule
reader opens the design module, the run/edit reader opens the code, and only a
description reaches the second reader at the moment of the task without loading
the knowledge for the first.
