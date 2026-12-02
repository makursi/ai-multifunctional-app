import { describe, expect, it } from "vitest";

import type { ImageRefusal } from "@/tools/rich-text-editor/core/admission";
import { UPLOAD_STAGES } from "@/tools/rich-text-editor/core/upload-block";
import {
  uploadEntries,
  type UploadEntry,
  type UploadEntryAction,
} from "@/tools/rich-text-editor/core/upload-entries";

/**
 * The live map's transitions, as data (#275).
 *
 * The map is where an upload's state lives while the document holds only the
 * block's identity (#273). Its six transitions are pure functions of the map and
 * one action, so they are the testable half of the wiring: the browser half —
 * inserting the block, reading the file, sending the bytes — is `RichTextEditor.tsx`
 * and the gate's, while every state a block can be in is decided here.
 *
 * The table is `core/upload-entries.ts`'s, beside `upload-block.ts`, because it is
 * pure and this is a Node test: the editor layer dispatches into it and the React
 * context carries it, and neither defines it. Before the move the editor module
 * held the table and imported its entry type from a React component, which is the
 * upward dependency `docs/adr/0003-vitest-for-unit-tests.md` is here to prevent.
 *
 * The tests read like the visitor's story rather than like the action union: a
 * block appears busy, moves through the three stages, and then one of three things
 * happens — it becomes a picture (`stored`), it keeps the rule that refused its
 * file (`refused`), or its entry goes away so the block reads 未完成 (`unfinished`,
 * `cancelled`). A stage that arrives after the entry is gone must not resurrect it,
 * because a block with no entry is the honest fourth state.
 */

const IDENTITY = "0b6e2c1d-0000-4000-8000-000000000000";

type Entries = ReadonlyMap<string, UploadEntry>;

const EMPTY: Entries = new Map();

/** The map after one block's insertion, which is where every story starts. */
function inserted(abort = new AbortController()): Entries {
  return uploadEntries(EMPTY, { abort, identity: IDENTITY, kind: "inserted" });
}

/** The map after the visitor chooses another file for the same block. */
function refused(refusal: ImageRefusal): Entries {
  return uploadEntries(inserted(), { identity: IDENTITY, kind: "refused", refusal });
}

describe("uploadEntries", () => {
  it("puts a chosen file in the map as busy in the first stage, with its abort handle", () => {
    const abort = new AbortController();

    const entries = inserted(abort);

    expect(entries.get(IDENTITY)).toEqual({ abort, kind: "busy", stage: "reading" });
    expect(entries.size).toBe(1);
  });

  it("moves the block through every stage the vocabulary names, in order", () => {
    let entries = inserted();

    for (const stage of UPLOAD_STAGES) {
      entries = uploadEntries(entries, { identity: IDENTITY, kind: "staged", stage });

      expect(entries.get(IDENTITY)).toMatchObject({ kind: "busy", stage });
    }
  });

  it("keeps the abort handle across a stage, so cancel still reaches the request", () => {
    const abort = new AbortController();

    const entries = uploadEntries(inserted(abort), {
      identity: IDENTITY,
      kind: "staged",
      stage: "uploading",
    });

    expect(entries.get(IDENTITY)).toEqual({ abort, kind: "busy", stage: "uploading" });
  });

  it("takes the entry out when the bytes are stored", () => {
    const entries = uploadEntries(inserted(), { identity: IDENTITY, kind: "stored" });

    expect(entries.has(IDENTITY)).toBe(false);
  });

  it("keeps the rule that refused the file, so the block can paint its sentence", () => {
    for (const rule of ["type", "count", "size"] as const satisfies readonly ImageRefusal[]) {
      const entries = refused(rule);

      expect(entries.get(IDENTITY)).toEqual({ kind: "refused", refusal: rule });
    }
  });

  it("takes the entry out when the upload did not finish", () => {
    const entries = uploadEntries(inserted(), { identity: IDENTITY, kind: "unfinished" });

    expect(entries.has(IDENTITY)).toBe(false);
  });

  it("takes the entry out when the upload is cancelled", () => {
    const entries = uploadEntries(inserted(), { identity: IDENTITY, kind: "cancelled" });

    expect(entries.has(IDENTITY)).toBe(false);
  });

  it("does not bring a block back when a stage arrives after its entry is gone", () => {
    const gone = uploadEntries(inserted(), { identity: IDENTITY, kind: "cancelled" });

    const entries = uploadEntries(gone, {
      identity: IDENTITY,
      kind: "staged",
      stage: "uploading",
    });

    expect(entries.has(IDENTITY)).toBe(false);
  });

  it("replaces a refusal with a fresh busy entry when another file is chosen", () => {
    const abort = new AbortController();
    const again = uploadEntries(refused("size"), {
      abort,
      identity: IDENTITY,
      kind: "inserted",
    });

    expect(again.get(IDENTITY)).toEqual({ abort, kind: "busy", stage: "reading" });
  });

  it("leaves the map it was given alone", () => {
    const before = inserted();

    const after = uploadEntries(before, { identity: IDENTITY, kind: "stored" });

    expect(before.has(IDENTITY)).toBe(true);
    expect(after.has(IDENTITY)).toBe(false);
  });

  it("ignores an action that names no block it holds", () => {
    const entries = inserted();
    const actions: readonly UploadEntryAction[] = [
      { identity: "another-block", kind: "staged", stage: "uploading" },
      { identity: "another-block", kind: "refused", refusal: "type" },
      { identity: "another-block", kind: "stored" },
      { identity: "another-block", kind: "unfinished" },
      { identity: "another-block", kind: "cancelled" },
    ];

    for (const action of actions) {
      expect(uploadEntries(entries, action)).toBe(entries);
    }
  });
});
