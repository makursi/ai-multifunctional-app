import { describe, expect, it } from "vitest";

import { slashTriggerAllowed } from "@/tools/rich-text-editor/core/slash-trigger";

/**
 * The slash menu's prefix rule: a line start or Unicode whitespace. The truth table is the rule, so every case is
 * spelled out; a hard break reaches the predicate as `""`, and U+FEFF is a case precisely because `\s` matches it.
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
