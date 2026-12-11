import type { ImageRefusal } from "./admission";
import type { BlockDisabledReasonId } from "./block";
import type { SaveStatus } from "./save";
import type { UploadStage } from "./upload-block";

/**
 * The sentences the save status shows; `failed` is a sentence because it is the one
 * state that has to say what happened to what the visitor wrote
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export const SAVE_STATUS_TEXT = {
  dirty: "未保存",
  saving: "保存中",
  saved: "已保存到本机",
  failed: "保存失败，草稿还在页面上。",
} as const satisfies Record<SaveStatus, string>;

/** The retry control's own name, beside the failure sentence. */
export const SAVE_RETRY_LABEL = "重试";

/**
 * Why a history control is greyed out: a disabled control that says nothing is a dead
 * end (`apps/web/docs/design/components.md`), and each sentence names its own case.
 *
 * The Tool carries them in the control's `title` and an associated description, not
 * in a line beside it, because the row is 44px and pinned.
 */
export const HISTORY_DISABLED_REASON = {
  redo: "没有可重做的步骤。",
  undo: "没有可撤销的步骤。",
} as const;

/**
 * Why a block row is greyed out: each of the three names its own case, and 拷贝文字
 * says it because a copy that copies nothing is invisible.
 *
 * They live on the row (`title` plus a description), like the history reasons
 * (`apps/web/docs/design/components.md`).
 */
export const BLOCK_DISABLED_REASON = {
  "copy-text": "这个块没有文字可复制。",
  "move-down": "这已经是最后一个块，不能再下移。",
  "move-up": "这已经是第一个块，不能再上移。",
} as const satisfies Record<BlockDisabledReasonId, string>;

/**
 * What a refused clipboard write says: copying is invisible even when it succeeds, so
 * the failure is the only moment the interface can say anything, and the sentence
 * names the fallback.
 *
 * It is painted on the line an image refusal already uses
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export const CLIPBOARD_REFUSAL_TEXT = "浏览器拒绝了剪贴板写入，请手动选中文字复制。";

/**
 * The words the two keyboard-first surfaces carry. Punctuation is
 * `apps/web/docs/design/copy.md`'s.
 */

/** The accessible name of the slash menu, and what a menu region is called. */
export const SLASH_MENU_LABEL = "插入内容";

/**
 * 转换为, the word three surfaces draw; the row it opens from keeps its own name,
 * 选中文本的格式.
 */
export const CONVERT_LABEL = "转换为";

/**
 * The slash menu's two labelled groups, drawn from `convertsBlock`: 转换为 for the
 * twelve conversion rows, 插入 for the three insert rows.
 *
 * The menu draws a heading whenever that predicate flips, which is why the twelve
 * must stay contiguous (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
export const SLASH_MENU_GROUP_LABEL = {
  convert: CONVERT_LABEL,
  insert: "插入",
} as const;

/**
 * The accessible name of the toolbar that follows a selection: named, so it does not
 * read as a second copy of the pinned row.
 */
export const SELECTION_TOOLBAR_LABEL = "选中文本的格式";

/**
 * What the same row is called when it exists for the link field alone: the region is
 * the link's, anchored at the caret.
 */
export const LINK_ONLY_TOOLBAR_LABEL = "链接";

/**
 * The import confirmation's words; the dialog exists only after a file is chosen, so
 * holding them here lets the punctuation rule be read without a browser.
 */
export const IMPORT_DIALOG_TITLE = "替换当前文档？";
export const IMPORT_DIALOG_DESCRIPTION = "导入的文件会替换当前文档，取消则保持原样。";
export const IMPORT_CANCEL_LABEL = "取消";
export const IMPORT_CONFIRM_LABEL = "替换";

/**
 * The three sentences an image is refused with: a refusal names the rule it broke,
 * because the visitor's next move depends on which one it was.
 *
 * The limits are written out rather than derived from `core/admission.ts`, so a
 * changed limit reddens a test instead of making the sentence lie.
 */
export const IMAGE_REFUSAL_TEXT = {
  count: "一份文档最多放十张图片。",
  size: "图片太大了：JPEG、PNG、WebP 不超过 5 MB，GIF 不超过 2 MB。",
  type: "只支持 JPEG、PNG、WebP 和 GIF 图片。",
} as const satisfies Record<ImageRefusal, string>;

/**
 * The toolbar control that opens the image picker: an action whose name says what
 * pressing it does, unlike the command table's row 图片.
 */
export const IMAGE_INSERT_LABEL = "插入图片";

/**
 * The alt text an image gets when its file's name says nothing: a word a screen
 * reader can read, and the same word the panel's alt field shows.
 */
export const IMAGE_ALT_FALLBACK = "图片";

/**
 * What an upload block says while it is working: three stage words, because reading,
 * normalising and sending are stages a slow connection makes visibly different.
 *
 * `satisfies Record<UploadStage, string>` makes a fourth stage with no word a `tsc`
 * error.
 */
export const UPLOAD_STAGE_TEXT = {
  reading: "读取中",
  normalising: "处理中",
  uploading: "上传中",
} as const satisfies Record<UploadStage, string>;

/** The busy block's one control: it stops the upload the block is reporting. */
export const UPLOAD_CANCEL_LABEL = "取消上传";

/**
 * The block's sentence when no upload is behind it: a sentence, because a status word
 * would read as the state of a live thing, and the state is 未完成 rather than 已中断
 * because the tool cannot tell a reload from an undone upload.
 */
export const UPLOAD_UNFINISHED_TEXT = "这张图片没有上传完成。";

/** The unfinished and refused block's control: hand this block another file. */
export const UPLOAD_CHOOSE_LABEL = "换一个文件";
