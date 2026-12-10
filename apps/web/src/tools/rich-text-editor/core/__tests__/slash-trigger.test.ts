import { describe, expect, it } from "vitest";

import { slashTriggerAllowed } from "@/tools/rich-text-editor/core/slash-trigger";

/**
 * The slash menu's prefix rule (#295): a line start or Unicode whitespace.
 *
 * The predicate takes the character before the trigger — `""` when the block has
 * no character before the slash — and answers whether the menu may open. Its truth
 * table is the rule, so every case is spelled out rather than derived: a predicate
 * tested against itself would agree with a broken one.
 *
 * A hard break is not a case here. It reaches the predicate as `""` because the
 * leaf node contributes no text before the slash; the browser gate proves that
 * end to end. The byte-order mark is a case precisely because JavaScript's `\s`
 * matches it: U+FEFF is not a space, and an invisible character pasted at the
 * start of a paragraph must not open a menu.
 */
describe("the slash trigger's prefix", () => {
  it("opens at a line start and after every whitespace a writer can type", () => {
    for (const before of ["", " ", "\t", "\u00a0", "\u3000", "\u2003", "\n"]) {
      expect(slashTriggerAllowed(before), JSON.stringify(before)).toBe(true);
    }
  });

  it("keeps the slash as text when any other character is glued to it", () => {
    for (const before of ["一", "a", "Z", "0", "9", ":", "/", "-", ".", "\ufeff"]) {
      expect(slashTriggerAllowed(before), JSON.stringify(before)).toBe(false);
    }
  });
});
