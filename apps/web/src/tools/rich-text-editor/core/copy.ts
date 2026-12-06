import type { ImageRefusal } from "./admission";
import type { BlockDisabledReasonId } from "./block";
import type { SaveStatus } from "./save";
import type { UploadStage } from "./upload-block";

/**
 * The sentences the save status shows, in the Tool's pure copy layer.
 *
 * They live here rather than in the toolbar for the same reason Image to PDF's
 * failure sentences live in its `core/`: the wording is a rule, and a unit test can
 * hold it without a browser. The toolbar only chooses which one to paint.
 *
 * `failed` is a sentence, not a word, because it is the one state that has to tell
 * the visitor what happened to what they wrote: the canvas still holds it, and the
 * retry beside the sentence is what writes it again.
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
 * Why a history control is greyed out (#207).
 *
 * A disabled control that says nothing is a dead end
 * (`apps/web/docs/design/components.md`), and these two are the only controls in
 * the toolbar that are disabled at rest: a fresh document can neither be undone
 * nor redone. The sentences come from this layer rather than the component for the
 * same reason the save status does — the wording is a rule a unit test can hold,
 * and it has to follow the state rather than be one generic "nothing to do".
 *
 * The Tool carries them on the control (its `title` and an associated
 * description) rather than in a line beside it: the history group is two icon-only
 * buttons in a single pinned row, and a second line would move the canvas under the
 * visitor's caret the first time a step became available.
 */
export const HISTORY_DISABLED_REASON = {
  redo: "没有可重做的步骤。",
  undo: "没有可撤销的步骤。",
} as const;

/**
 * Why a block row is greyed out (#229, #236).
 *
 * A disabled row that says nothing is the same dead end the history controls
 * avoid: the visitor is left to guess whether the block is already first, the
 * clipboard is broken, or the control is dead. Each sentence names its own case,
 * so the three cannot quietly become one generic "nothing to do", and they live
 * in this layer rather than the component for the reason every sentence here does
 * — the wording is a rule a unit test can hold, and the gate spells the same
 * words out.
 *
 * 拷贝文字 is the third (#236): it is the one action in the menu whose success is
 * invisible, so a block with no words has to say that the row cannot do anything
 * rather than leaving a press that silently copies nothing.
 *
 * They are carried on the row itself (`title` plus an associated description)
 * rather than in a line beside the menu, which is transient and would grow a
 * second row of scrollable height for every cursor position.
 */
export const BLOCK_DISABLED_REASON = {
  "copy-text": "这个块没有文字可复制。",
  "move-down": "这已经是最后一个块，不能再下移。",
  "move-up": "这已经是第一个块，不能再上移。",
} as const satisfies Record<BlockDisabledReasonId, string>;

/**
 * What a refused clipboard write says (#236).
 *
 * 拷贝文字 writes through the browser's clipboard API, and that write can be
 * refused — by a permission prompt the visitor dismissed, or by an insecure
 * context, where the API does not exist at all. A refused copy that says nothing
 * is a press that appears to have worked, which is worse than one that explains
 * itself: copying is invisible even when it succeeds, so the failure is the only
 * moment the interface can say anything at all.
 *
 * It is painted on the line an image refusal already uses — the site's one place
 * for "the browser refused this" (`RichTextEditor.tsx`) — rather than in a toast,
 * because it is the same kind of answer and a toast would be a second channel for
 * it. The sentence also names the fallback a visitor still has, since a refusal
 * leaves the document untouched and the words are still on screen.
 */
export const CLIPBOARD_REFUSAL_TEXT = "浏览器拒绝了剪贴板写入，请手动选中文字复制。";

/**
 * The words the two keyboard-first surfaces carry, in one place.
 *
 * They live in the pure core for the reason every sentence in this Tool does: the
 * browser gate spells the same sentences out and would otherwise agree with the
 * component whether or not the component is right. The command labels and their
 * icons are not here: those are the command table's (`core/commands.ts`), and a
 * second copy is the thing this slice is here to prevent.
 *
 * The punctuation rules are `apps/web/docs/design/copy.md`'s: full-width marks in
 * Chinese, and no em dash or `——` anywhere a visitor can read.
 */

/** The accessible name of the slash menu, and what a menu region is called. */
export const SLASH_MENU_LABEL = "插入内容";

/** What the slash menu says when the typed query matches no command. */
export const SLASH_MENU_EMPTY = "没有匹配的命令";

/**
 * 转换为, the word three surfaces draw (#286).
 *
 * 块操作's conversion submenu, the slash menu's first group and the selection row's
 * leading control are one action on three subjects: the block a handle names, the
 * line a `/` was typed on and the words a selection holds. The word was declared
 * once beside the block menu and once beside the slash menu while two surfaces were
 * all that drew it; a third reader is what turns a duplicate into a drift, so it
 * lives in this layer now and the block menu's row plan, the slash menu's group and
 * the selection row's control all read it from here.
 *
 * The row it opens from keeps its own name, 选中文本的格式: a block construct is a
 * format of the selected text, and renaming the row would move two gate locators,
 * the hit-area Instrument's declaration and three documents for no reader's gain.
 * The menu itself is named by this word, the way the block menu's submenu is.
 */
export const CONVERT_LABEL = "转换为";

/**
 * The slash menu's two labelled groups (#248).
 *
 * 转换为 is the twelve rows whose `convertsBlock` is true — the constructs the line
 * the slash was typed on can become — and 插入 is the three rows in the menu's own
 * set that put a new node there instead (分隔线, 图片, 表格). The partition is that
 * existing predicate rather than a field on the command table: "this command
 * replaces a block's construct in place" is exactly what the first heading says.
 *
 * The labels live here with the menu's other sentences for the reason every
 * sentence in this Tool does: the wording is a rule, and the gate spells the same
 * words out. The first reads `CONVERT_LABEL` because three surfaces now draw it
 * (#286); the internal names are `convert` and `insert`, and the menu draws a
 * heading whenever a row's `convertsBlock` differs from the previous row's, which
 * is why `core/__tests__/commands.test.ts` pins that the twelve conversion rows
 * all come before the three insert rows.
 */
export const SLASH_MENU_GROUP_LABEL = {
  convert: CONVERT_LABEL,
  insert: "插入",
} as const;

/**
 * The accessible name of the toolbar that follows a selection.
 *
 * It is named rather than anonymous on purpose: a second row of the same marks as
 * the pinned toolbar reads as a duplicate to a screen reader unless the region
 * says which one it is.
 */
export const SELECTION_TOOLBAR_LABEL = "选中文本的格式";

/**
 * What the same row is called when it exists for the link field alone (#253).
 *
 * `Mod-K` with a collapsed caret has no selection to put six marks beside, so the
 * row is mounted by that request and draws only the link action. It is not a format
 * row then, and the name says what it is: the region is the link's, anchored at the
 * caret. The command table still names the button itself (链接); this is the region
 * around it, which is the thing a screen reader announces before the button.
 */
export const LINK_ONLY_TOOLBAR_LABEL = "链接";

/**
 * The import confirmation's words (#211).
 *
 * The dialog exists only after a file is chosen while the draft says something, so
 * its sentences are in no pre-rendered HTML until then; holding them here is what
 * lets the punctuation rule be read without a browser, the same reason the slash
 * menu's sentences are here.
 */
export const IMPORT_DIALOG_TITLE = "替换当前文档？";
export const IMPORT_DIALOG_DESCRIPTION = "导入的文件会替换当前文档，取消则保持原样。";
export const IMPORT_CANCEL_LABEL = "取消";
export const IMPORT_CONFIRM_LABEL = "替换";

/**
 * The three sentences an image is refused with (#216, #270).
 *
 * Admission decides which rule was broken, and these say it: a refusal that does
 * not name the rule leaves the visitor to guess whether the fix is a smaller file,
 * a different format, or deleting an image first. They are here rather than in the
 * insert module for the reason every sentence in this Tool is — the wording is a
 * rule a unit test can read, and the gate spells out the same sentences.
 *
 * The limits are written out, not derived from `core/admission.ts`, so a number
 * changed in one place and not the other is a red test rather than a sentence that
 * promises 5 MB while the rule takes 2. The document-wide byte total's sentence is
 * gone with the rule (#270's fourteenth decision): a sentence for a limit that no
 * longer refuses anything would be the same lie in the copy layer.
 *
 * `satisfies Record<ImageRefusal, string>` is what makes a fourth rule with no
 * sentence a `tsc` error, the same way `SAVE_STATUS_TEXT` covers every save state.
 */
export const IMAGE_REFUSAL_TEXT = {
  count: "一份文档最多放十张图片。",
  size: "图片太大了：JPEG、PNG、WebP 不超过 5 MB，GIF 不超过 2 MB。",
  type: "只支持 JPEG、PNG、WebP 和 GIF 图片。",
} as const satisfies Record<ImageRefusal, string>;

/**
 * The toolbar control that opens the image picker.
 *
 * The command table calls the row 图片, because that is the word the slash menu
 * lists and the visitor types; on the toolbar the same row is an action whose name
 * says what pressing it does, which is the name the hit-area instrument declares.
 */
export const IMAGE_INSERT_LABEL = "插入图片";

/**
 * The alt text an image gets when its file's name says nothing (#216).
 *
 * A file's name without its extension is the only description the Tool has at
 * insert time (`editor/insert-image.ts`), and the name can be empty of meaning: a
 * screenshot arrives as `image.png`, a download as `.png`. An `<img>` with no alt
 * is announced by its file name at best and skipped at worst, so the fallback is a
 * word a screen reader can read, and it is a word the visitor sees in the panel's
 * field — which is why it lives here rather than in the module that inserts.
 */
export const IMAGE_ALT_FALLBACK = "图片";

/**
 * What an upload block says while it is working (#273).
 *
 * Three stages, three words, because the wait is not one wait: reading the file
 * from the disk, normalising it to what may be uploaded, and sending it are stages
 * a slow connection makes visibly different, and one generic 加载中 would say
 * nothing about which one the visitor is in. They are status words rather than
 * sentences for the reason 未保存 and 保存中 are: the block is a status line, and a
 * full stop there would read as something that has happened rather than something
 * that is happening.
 *
 * `satisfies Record<UploadStage, string>` is what makes a fourth stage with no
 * word a `tsc` error, the same way `SAVE_STATUS_TEXT` covers every save state.
 */
export const UPLOAD_STAGE_TEXT = {
  reading: "读取中",
  normalising: "处理中",
  uploading: "上传中",
} as const satisfies Record<UploadStage, string>;

/** The busy block's one control: it stops the upload the block is reporting. */
export const UPLOAD_CANCEL_LABEL = "取消上传";

/**
 * The block's sentence when no upload is behind it (#273).
 *
 * It is a sentence and not the word 未完成, because a status word on its own reads
 * as the current state of a live thing: the block is not loading, it is a picture
 * that is not there. The sentence says which picture and what happened to it, and
 * the control beside it is the way out. The state is named 未完成 rather than
 * 已中断 in the model (`core/upload-block.ts`): after a reload and after an undo
 * past a finished upload the tool cannot tell the two apart, and this sentence is
 * true in both cases.
 */
export const UPLOAD_UNFINISHED_TEXT = "这张图片没有上传完成。";

/** The unfinished and refused block's control: hand this block another file. */
export const UPLOAD_CHOOSE_LABEL = "换一个文件";
