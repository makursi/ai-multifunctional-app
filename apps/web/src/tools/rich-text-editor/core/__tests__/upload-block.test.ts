import { describe, expect, it } from "vitest";

import type { ImageRefusal } from "@/tools/rich-text-editor/core/admission";
import {
  IMAGE_REFUSAL_TEXT,
  UPLOAD_STAGE_TEXT,
  UPLOAD_UNFINISHED_TEXT,
} from "@/tools/rich-text-editor/core/copy";
import {
  IMAGE_UPLOAD_NODE,
  UPLOAD_STAGES,
  newUploadIdentity,
  uploadBlockIdentity,
  uploadBlockState,
  type UploadBlockEntry,
} from "@/tools/rich-text-editor/core/upload-block";

/**
 * The upload block's state, derived from what the live map holds (#273).
 *
 * The document carries an identity and nothing else, so everything the block shows
 * is a function of `Map<string, UploadBlockEntry>`: no entry is the fourth state
 * (the upload did not finish), an entry in a stage is that stage's word, and a
 * refusal is the sentence of the rule that refused the file. The function is pure
 * and takes no document and no React, which is why this table can be the whole of
 * its test: there is no rendering here to be wrong, and the gate/pure split is
 * `docs/adr/0003-vitest-for-unit-tests.md`.
 *
 * The refusals are the shared three from `core/admission.ts`, not a new vocabulary
 * (#216). The block says a refusal with the same sentence an insert paints on the
 * alert line, which is what makes one refusal one sentence rather than two.
 */

const REFUSALS: readonly ImageRefusal[] = ["type", "count", "size"];

describe("uploadBlockState", () => {
  it("reads a block with no entry as the unfinished state", () => {
    expect(uploadBlockState(undefined)).toEqual({
      kind: "unfinished",
      text: UPLOAD_UNFINISHED_TEXT,
    });
  });

  it("names each stage's own word", () => {
    for (const stage of UPLOAD_STAGES) {
      expect(uploadBlockState({ kind: "busy", stage })).toEqual({
        kind: "busy",
        stage,
        text: UPLOAD_STAGE_TEXT[stage],
      });
    }
  });

  it("shows the sentence of the rule that refused the file", () => {
    for (const refusal of REFUSALS) {
      expect(uploadBlockState({ kind: "refused", refusal })).toEqual({
        kind: "refused",
        refusal,
        text: IMAGE_REFUSAL_TEXT[refusal],
      });
    }
  });

  it("keeps every stage and every refusal readable apart", () => {
    const stageWords = UPLOAD_STAGES.map((stage) => UPLOAD_STAGE_TEXT[stage]);
    const refusalSentences = REFUSALS.map((refusal) => IMAGE_REFUSAL_TEXT[refusal]);

    expect(new Set(stageWords).size).toBe(UPLOAD_STAGES.length);
    expect(new Set(refusalSentences).size).toBe(REFUSALS.length);
    // The unfinished sentence is not one of the three stage words either: a block
    // with no entry must not be able to be read as one that is still working.
    expect(stageWords).not.toContain(UPLOAD_UNFINISHED_TEXT);
  });

  it("only reads the entry, so an extra handle beside a stage changes no word", () => {
    const busy: UploadBlockEntry & { readonly abort: AbortController } = {
      abort: new AbortController(),
      kind: "busy",
      stage: "reading",
    };

    expect(uploadBlockState(busy)).toEqual(uploadBlockState({ kind: "busy", stage: "reading" }));
  });
});

describe("the upload block's identity", () => {
  it("is a fresh random identity for every block", () => {
    const first = newUploadIdentity();
    const second = newUploadIdentity();

    expect(first).not.toBe(second);
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u);
  });

  it("is the node type the document's JSON carries", () => {
    expect(IMAGE_UPLOAD_NODE).toBe("imageUpload");
  });

  it("reads a block's attribute as the one identity, or nothing for a block without one", () => {
    expect(uploadBlockIdentity({ id: "block-1" })).toBe("block-1");
    // The attribute has no schema default, so a hand-edited draft can carry null,
    // a number, or no attrs at all; each reads as the empty identity, which the
    // view and the insert path both treat as 未完成.
    expect(uploadBlockIdentity({ id: null })).toBe("");
    expect(uploadBlockIdentity({ id: 42 })).toBe("");
    expect(uploadBlockIdentity({})).toBe("");
    expect(uploadBlockIdentity(undefined)).toBe("");
  });
});
