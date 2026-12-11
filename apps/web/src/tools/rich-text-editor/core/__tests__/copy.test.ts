import { describe, expect, it } from "vitest";

import {
  BLOCK_DISABLED_REASON,
  CLIPBOARD_REFUSAL_TEXT,
  HISTORY_DISABLED_REASON,
  IMAGE_ALT_FALLBACK,
  IMAGE_INSERT_LABEL,
  IMAGE_REFUSAL_TEXT,
  IMPORT_CANCEL_LABEL,
  IMPORT_CONFIRM_LABEL,
  IMPORT_DIALOG_DESCRIPTION,
  IMPORT_DIALOG_TITLE,
  SAVE_RETRY_LABEL,
  SAVE_STATUS_TEXT,
  SELECTION_TOOLBAR_LABEL,
  SLASH_MENU_LABEL,
  UPLOAD_CANCEL_LABEL,
  UPLOAD_CHOOSE_LABEL,
  UPLOAD_STAGE_TEXT,
  UPLOAD_UNFINISHED_TEXT,
} from "@/tools/rich-text-editor/core/copy";

/**
 * The save status's words, held as wording: the test spells them out so a copy change is a visible diff in two
 * places. Punctuation is `apps/web/docs/design/copy.md`'s.
 */
/**
 * The history controls' reasons: a disabled control that says nothing is the dead end
 * `apps/web/docs/design/components.md` forbids, and each sentence names its own case.
 */
describe("the history reasons", () => {
  it("says which history step is missing, per control", () => {
    expect(HISTORY_DISABLED_REASON.undo).toContain("撤销");
    expect(HISTORY_DISABLED_REASON.redo).toContain("重做");
    expect(HISTORY_DISABLED_REASON.undo).not.toBe(HISTORY_DISABLED_REASON.redo);
  });

  it("ends with a full-width stop and carries no dash", () => {
    for (const sentence of Object.values(HISTORY_DISABLED_REASON)) {
      expect(sentence.endsWith("。")).toBe(true);
      expect(sentence).not.toMatch(/[—–]/);
      expect(sentence).not.toContain("——");
    }
  });
});

/**
 * The block menu's disabled reasons: 上移 on the first block, 下移 on the last and 拷贝文字 on a block with no
 * words, each naming its own case so they cannot become one generic sentence.
 */
describe("the block reasons", () => {
  it("names every disabled row's reason, and only those", () => {
    // The exact set rather than one assertion per known id: a fourth disabled row
    // without a sentence, or a sentence that stops being reachable, is a change to
    // this object and has to be a change here.
    expect(BLOCK_DISABLED_REASON).toEqual({
      "copy-text": "这个块没有文字可复制。",
      "move-down": "这已经是最后一个块，不能再下移。",
      "move-up": "这已经是第一个块，不能再上移。",
    });
  });

  it("ends with a full-width stop and carries no dash", () => {
    for (const sentence of Object.values(BLOCK_DISABLED_REASON)) {
      expect(sentence.endsWith("。"), sentence).toBe(true);
      expect(sentence, sentence).not.toMatch(/[—–]/);
      expect(sentence, sentence).not.toContain("——");
      expect(sentence, sentence).not.toMatch(/[,.;:!?]$/);
    }
  });
});

/**
 * The clipboard refusal: copying is invisible when it succeeds, so this sentence is the only moment the interface
 * can say what happened, and it names the fallback.
 */
describe("the clipboard refusal copy", () => {
  it("says the browser refused, and what the visitor can do instead", () => {
    expect(CLIPBOARD_REFUSAL_TEXT).toContain("剪贴板");
    expect(CLIPBOARD_REFUSAL_TEXT).toContain("手动");
    expect(CLIPBOARD_REFUSAL_TEXT).toContain("浏览器拒绝");
  });

  it("is a sentence: full-width stop, no dash, no Latin mark at the end", () => {
    expect(CLIPBOARD_REFUSAL_TEXT.endsWith("。")).toBe(true);
    expect(CLIPBOARD_REFUSAL_TEXT).not.toMatch(/[—–]/);
    expect(CLIPBOARD_REFUSAL_TEXT).not.toContain("——");
    expect(CLIPBOARD_REFUSAL_TEXT).not.toMatch(/[,.;:!?]$/);
  });
});

describe("the save status copy", () => {
  it("names every state in the words the ticket uses", () => {
    expect(SAVE_STATUS_TEXT).toEqual({
      dirty: "未保存",
      saving: "保存中",
      saved: "已保存到本机",
      failed: "保存失败，草稿还在页面上。",
    });
  });

  it("tells a failed visitor what is still there and offers the retry", () => {
    expect(SAVE_STATUS_TEXT.failed).toContain("保存失败");
    expect(SAVE_STATUS_TEXT.failed).toContain("草稿还在页面上");
    expect(SAVE_RETRY_LABEL).toBe("重试");
  });

  it("keeps the copy out of the banned punctuation", () => {
    for (const sentence of [...Object.values(SAVE_STATUS_TEXT), SAVE_RETRY_LABEL]) {
      expect(sentence, sentence).not.toContain("—");
      expect(sentence, sentence).not.toContain("–");
      expect(sentence, sentence).not.toContain("——");
    }

    // The failure sentence is the one with punctuation in it, and it is full-width.
    expect(SAVE_STATUS_TEXT.failed).toContain("。");
  });
});

/**
 * The sentences the two menu surfaces carry, held where their punctuation can be read without a browser
 * (`apps/web/docs/design/copy.md`).
 */
describe("the menu copy", () => {
  const sentences = [SLASH_MENU_LABEL, SELECTION_TOOLBAR_LABEL];

  it("says something", () => {
    for (const sentence of sentences) {
      expect(sentence.trim()).not.toBe("");
    }
  });

  it("carries no em dash, en dash or Chinese dash", () => {
    for (const sentence of sentences) {
      expect(sentence).not.toMatch(/[—–]/);
      expect(sentence).not.toContain("——");
    }
  });

  it("ends a Chinese sentence with full-width punctuation rather than a Latin mark", () => {
    for (const sentence of sentences) {
      expect(sentence).not.toMatch(/[,.;:!?]$/);
    }
  });
});

/**
 * The import confirmation's words: the dialog asks a question, its second sentence says what replacing loses, and
 * the answers are the buttons' verbs.
 */
describe("the import confirmation copy", () => {
  const sentences = [
    IMPORT_DIALOG_TITLE,
    IMPORT_DIALOG_DESCRIPTION,
    IMPORT_CANCEL_LABEL,
    IMPORT_CONFIRM_LABEL,
  ];

  it("asks before replacing, and says what the two answers do", () => {
    expect(IMPORT_DIALOG_TITLE).toBe("替换当前文档？");
    expect(IMPORT_DIALOG_DESCRIPTION).toContain("替换当前文档");
    expect(IMPORT_DIALOG_DESCRIPTION).toContain("取消");
    expect(IMPORT_CANCEL_LABEL).toBe("取消");
    expect(IMPORT_CONFIRM_LABEL).toBe("替换");
  });

  it("carries no em dash, en dash or Chinese dash, and uses full-width marks", () => {
    for (const sentence of sentences) {
      expect(sentence).not.toMatch(/[—–]/);
      expect(sentence).not.toContain("——");
      expect(sentence).not.toMatch(/[,.;:!?]$/);
    }

    expect(IMPORT_DIALOG_TITLE.endsWith("？")).toBe(true);
    expect(IMPORT_DIALOG_DESCRIPTION.endsWith("。")).toBe(true);
  });
});

/**
 * The three image refusal sentences, held apart with the limits they enforce spelled out: the numbers exist in two
 * places, and only one of them can be wrong without this test noticing.
 */
describe("the image refusal copy", () => {
  it("has one different sentence for each of the three rules", () => {
    const sentences = Object.values(IMAGE_REFUSAL_TEXT);

    expect(sentences).toHaveLength(3);
    expect(new Set(sentences).size).toBe(3);
  });

  it("names the formats it takes and the two per-file limits", () => {
    expect(IMAGE_REFUSAL_TEXT.type).toContain("JPEG");
    expect(IMAGE_REFUSAL_TEXT.type).toContain("PNG");
    expect(IMAGE_REFUSAL_TEXT.type).toContain("WebP");
    expect(IMAGE_REFUSAL_TEXT.type).toContain("GIF");
    expect(IMAGE_REFUSAL_TEXT.size).toContain("5 MB");
    expect(IMAGE_REFUSAL_TEXT.size).toContain("2 MB");
  });

  it("says what the document's one limit is", () => {
    expect(IMAGE_REFUSAL_TEXT.count).toContain("十张");
  });

  it("is a sentence: full-width stop, no dash, no Latin mark at the end", () => {
    for (const sentence of Object.values(IMAGE_REFUSAL_TEXT)) {
      expect(sentence.endsWith("。"), sentence).toBe(true);
      expect(sentence, sentence).not.toMatch(/[—–]/);
      expect(sentence, sentence).not.toContain("——");
      expect(sentence, sentence).not.toMatch(/[,.;:!?]$/);
    }
  });

  it("names the toolbar control the visitor opens", () => {
    expect(IMAGE_INSERT_LABEL).toBe("插入图片");
  });

  it("has a word for the alt text when the file's name says nothing", () => {
    // A file called `image.png` or `.png` leaves no words, and an `<img>` with no
    // alt is skipped or read out as its file name: the fallback is the only
    // description a screen reader gets, so its wording is held here.
    expect(IMAGE_ALT_FALLBACK).toBe("图片");
    expect(IMAGE_ALT_FALLBACK).not.toMatch(/[—–,.;:!?]/);
  });
});

/**
 * The upload block's words: the three stage words carry the distinction the block exists for, the two controls are
 * named after their actions, and the unfinished sentence is the fourth state's whole face.
 */
describe("the upload block copy", () => {
  it("names each stage in its own word", () => {
    expect(UPLOAD_STAGE_TEXT).toEqual({
      reading: "读取中",
      normalising: "处理中",
      uploading: "上传中",
    });
  });

  it("names the two controls after what they do", () => {
    expect(UPLOAD_CANCEL_LABEL).toBe("取消上传");
    expect(UPLOAD_CHOOSE_LABEL).toBe("换一个文件");
  });

  it("says an unfinished block did not finish, as a sentence", () => {
    expect(UPLOAD_UNFINISHED_TEXT).toBe("这张图片没有上传完成。");
  });

  it("carries no em dash, en dash or Chinese dash, and uses full-width marks", () => {
    for (const sentence of [
      ...Object.values(UPLOAD_STAGE_TEXT),
      UPLOAD_CANCEL_LABEL,
      UPLOAD_CHOOSE_LABEL,
      UPLOAD_UNFINISHED_TEXT,
    ]) {
      expect(sentence, sentence).not.toMatch(/[—–]/);
      expect(sentence, sentence).not.toContain("——");
      expect(sentence, sentence).not.toMatch(/[,.;:!?]$/);
    }
  });
});
