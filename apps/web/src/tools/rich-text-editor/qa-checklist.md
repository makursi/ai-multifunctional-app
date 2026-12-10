# Manual QA checklist

This is the Rich Text Editor's manual QA checklist; the Tool's contract — what
it does, its files, and how a run works — is in [`README.md`](./README.md).

`▣` marks what the browser gate asserts on every pull request, from
`apps/web/e2e/rich-text-editor.spec.ts`. An unmarked item is a person's: no
machine here re-runs it.

## The gate already asserts

- [ ] **▣** An empty document paints 无标题 on the title block
      and 开始写吧，输入 `/` 插入内容 on the body paragraph.
- [ ] **▣** The editor is a textbox named 文档内容.
- [ ] **▣** The first keystroke in the body replaces the body's placeholder, the
      body reads back the typed text, and the title's placeholder is still
      painted.
- [ ] **▣** A real keyboard types a sentence into the body; it reads back
      exactly.
- [ ] **▣** The text survives the scheme switch and a second block being typed
      above it: the document is not re-seeded from the initial content.
- [ ] **▣** Typing the title replaces the title's placeholder, and both
      placeholders are gone once both blocks have text.
- [ ] **▣** Each of 加粗, 斜体, 下划线, 删除线, 行内代码 and 高亮 toggles on and
      off when pressed at its coordinates in the selection toolbar, and its
      button's `aria-pressed` follows; 高亮's case does the same and a reload
      keeps the `<mark>`. (Since #251 this row is the marks' only resting
      surface: the row above the canvas no longer renders them.)
- [ ] **▣** 转换为 is the row's leading control: pressing it opens one menu of
      twelve rows in the command table's order with `aria-current` on 正文 for a
      body paragraph; 标题 2 turns the selected paragraph into an h2 while the
      row stays on screen and reopening the menu marks 标题 2; 正文 turns it
      back; 项目符号列表 wraps the selection in a `ul` and the row survives it;
      Escape closes the menu and leaves the focus on the trigger; a caret in
      another block takes both the menu and the row away. The menu's own box is
      the hit-area instrument's `convert-menu-box`.
- [ ] **▣** 对齐 is the second submenu of 块操作 since #249: opening it
      from 块操作's 对齐 row marks the value the named block carries with
      `aria-current` on that row and only it, each value sets the paragraph's or
      the heading's alignment, 左 leaves no style, one 撤销 takes the alignment
      back without the words, Escape and ArrowLeft close it into 对齐 and
      leave 块操作 open, and headings 1–6 take the attribute too.
- [ ] **▣** A heading typed as `####` is named 标题 4 by the 转换为 submenu's
      `aria-current` (#251 retired the 块类型 trigger), and the row carrying it
      is that level's.
- [ ] **▣** An aligned H4, H5 and H6 export as `<h4 style="text-align: center">`
      (and so on for 5 and 6), the Markdown file keeps the level's markers and
      drops the layout, and importing that HTML file back draws the alignment at
      every level.
- [ ] **▣** Alignment is offered by neither the slash menu (a body paragraph's
      fifteen rows) nor 转换为 (twelve rows).
- [ ] **▣** The Markdown export writes `<mark>` and drops the alignment; the
      HTML export writes `<mark>`, the stylesheet's `mark` rule and
      `style="text-align: center"`, and importing that file back draws both.
- [ ] **▣** The block menu's 转换为 names 正文 / 标题 1 / 标题 2 / 标题 3
      / 标题 4 / 标题 5 / 标题 6 as the block the handle points at changes, and
      each row turns the paragraph into that heading and back.
- [ ] **▣** 项目符号列表 nests a second item with Tab, and 任务列表's checkbox
      checks the item.
- [ ] **▣** 引用, 代码块 and 分隔线 insert their block; 清空 empties the
      document.
- [ ] **▣** After 清空, a press at the empty body paragraph's own coordinates
      leaves the caret in the body — the block is read before the key — and one
      character typed there lands in the body while the title stays empty.
- [ ] **▣** A fresh page has no stored record and reports 已保存到本机; typing
      and pausing writes one record with schema version 1, a numeric timestamp
      and the typed document, and the status says 已保存到本机.
- [ ] **▣** A reload restores the title, the body and the bold run exactly, and
      no dialog asks whether to open the draft.
- [ ] **▣** Hiding the page while the status is still 未保存 writes immediately,
      and 已保存到本机 follows without waiting for the debounce.
- [ ] **▣** 清空 empties the canvas and removes the record; a reload finds both
      the canvas and the store empty.
- [ ] **▣** A refused write shows 保存失败，草稿还在页面上。 with a
      visible 重试, and pressing 重试 writes the document that failed.
- [ ] **▣** 链接 sets, edits and removes a link on selected text, and `Mod-K`
      with a caret and nothing selected opens the address field at the caret;
      with the caret inside an existing link the field arrives holding that
      link's address (#253).
- [ ] **▣** 插入图片 opens the file picker; the chosen PNG first appears as an
      upload block reading 上传中 with a 取消上传 control, then becomes a
      picture whose `src` is the same-origin `/api/images/<pathname>` and whose
      alt is the file's name, drawn at 100 % of the measure; the stored draft
      holds that path and no `data:` URL, and a reload brings the same picture
      back.
- [ ] **▣** A dropped image and a pasted image file each go through the same
      upload path and land as pictures whose `src` is the same-origin path and
      whose alt is the file's name.
- [ ] **▣** A file that is not an image and one over its format's size ceiling
      each leave an upload block carrying that rule's own sentence
      and 换一个文件, with no picture added and nothing on the shared refusal
      line; an eleventh image leaves a block reading 一份文档最多放十张图片; a
      file the rules take becomes its own picture while the refused blocks stay
      in the document.
- [ ] **▣** `/图片` lists 图片 in the slash menu, and Enter or Tab opens the
      same picker.
- [ ] **▣** Pressing an image shows the panel, and a caret in the title takes it
      away; its four controls are 替换, 替代文本, 删除 and 宽度 25 % / 50 % / 75
      % / 100 %.
- [ ] **▣** Each width preset writes the image's own `style` width and the
      `width` in the stored draft, and a reload draws the same share of the
      measure.
- [ ] **▣** 替代文本 opens holding the current alt, sets it, and both the draft
      and a reload keep the new sentence.
- [ ] **▣** 删除 removes the node and 撤销 brings it back with its bytes and its
      alt.
- [ ] **▣** 替换 replaces the picture's bytes and keeps the alt and the width; a
      refused replacement shows its rule's sentence on the shared refusal line
      and changes nothing, and the document still holds one image.
- [ ] **▣** At 390px pressing an image still opens the panel and its three
      actions are reachable; that it is drawn inside the viewport, clear of the
      picture, and below the pinned row is the hit-area instrument's
      `image-panel-clearance`.
- [ ] **▣** 块手柄 is always on the page and in the tab order; pressing it at
      its coordinates opens the 块操作 menu with the six
      actions 上移, 下移, 删除, 复制块, 拷贝文字, 清除格式 and one 转换为 row
      carrying `aria-haspopup="menu"` and a following `aria-expanded`,
      and 下移 on the last block / 上移 on the first / 拷贝文字 on a block with
      no words are disabled with the sentence that says why (`title` and
      `aria-describedby`).
- [ ] **▣** 复制块 puts a copy with the same text, marks and node type directly
      after the named block and one 撤销 removes it; 清除格式 leaves a plain
      paragraph with unmarked text and one 撤销 restores the node type and the
      marks; 拷贝文字 puts the block's words on the clipboard, and a refused
      write paints 浏览器拒绝了剪贴板写入，请手动选中文字复制。 on the image
      refusal line with the document unchanged.
- [ ] **▣** 下载图片 appears only for an image — a stored picture carries the
      row — and on a `data:` picture that an old draft holds, it writes exactly
      those bytes under `<alt>-YYYY-MM-DD.<ext>`; a paragraph carries neither
      node row. 清空表格内容 appears only for a table, empties every cell while
      the frame and the row/column count stay, and one 撤销 restores the
      contents.
- [ ] **▣** 在上方插入 is a 44×44 real button carrying `.touch-target`; it opens
      the same 插入内容 menu `/` opens (the fifteen block commands in the
      same 转换为 and 插入 groups), the arrow keys move the highlight and Enter
      applies it, 标题 2 lands an H2 above the block the handle names and the
      draft records h1, h2, paragraph, paragraph, and Escape closes it with the
      focus back on the button and the document unchanged — no `/`, no empty
      paragraph. Choosing its 图片 row opens the file picker and leaves the
      document alone until a file is chosen: dismissing the dialog keeps the
      blocks, their types, their words and the stored draft as they were
      (nothing is saved at all), and choosing a file lands the image above the
      named block with the draft keeping it. The next image after a dismissal —
      from 插入图片 or from the input itself — still lands at the caret.
- [ ] **▣** 代码语言 appears only on a code block: the row
      reads 代码语言：无 before the field and 代码语言：ts after it, the field
      opens prefilled from the node, and 应用 writes the trimmed value to the
      draft and both exports — the Markdown fence's info string and the HTML
      `class="language-ts"` — and the HTML file imports back with the language
      on the same block.
- [ ] **▣** Submitting an empty 代码语言 field clears the language: the row
      reads 代码语言：无 and neither export carries one (no info string, no
      `class`, not `class=""`); a paragraph and an image offer no 代码语言 row.
- [ ] **▣** 转换为 opens a second menu named 转换为 with the twelve conversion
      commands in the table's order
      (正文, 标题 1–6, 项目符号列表, 编号列表, 任务列表, 引用, 代码块); each row
      is pressed at its coordinates and turns the block the handle names into
      that construct while the caret waits in another block, the menus close and
      the caret is back in the canvas; an image or a table carries
      no 转换为 row.
- [ ] **▣** The arrow keys reach and open 转换为 and move through its rows;
      Escape closes the submenu back into 转换为 and leaves 块操作 open, and a
      second Escape closes 块操作 to the handle. At 390px both menus are open
      and every row of both is reachable, and the page gains no horizontal
      scrollbar.
- [ ] **▣** The menu's 上移, 下移, 删除, 复制块, 拷贝文字, 清除格式 and 标题 2
      act on the block the handle names — moved there by hovering it while the
      caret is in another block — and not on the caret's block.
- [ ] **▣** With the caret in a table cell and the pointer off the content
      column, 块操作 names the table: 清空表格内容 is present and 转换为 is
      not; 上移 / 下移 move the whole table above and below the heading as one
      block; 删除 takes the table out in one transaction, and exactly
      one 撤销 restores it with its cells.
- [ ] **▣** With the caret in a code block and the pointer off the content
      column, 块操作 names the code block — the row reads 代码语言：无 —
      and 删除 removes the fence with its content in one transaction that
      one 撤销 reverses.
- [ ] **▣** With the caret in a list item two levels deep, the handle names the
      whole top-level list and not the item: 删除 removes the nested item and
      its top-level sibling together, and one 撤销 restores the whole list.
      `rules.md` records the same sentence.
- [ ] **▣** With the handle over a table while the caret sits in the heading,
      the menu is the six actions and 清空表格内容 only — the
      heading's 转换为 and the other node types' 下载图片 and 代码语言 are
      absent — so the type-specific row follows the named node.
- [ ] **▣** A pointer drag from 块手柄 reorders the document, a
      single 撤销 restores the order, the source block carries the drag
      decoration while the pointer is down, and the 2px drop line is drawn;
      scrolling the page without moving the pointer moves the line with the
      document; Escape during the drag changes nothing.
- [ ] **▣** A press that moves less than 4px is a press: the menu opens and
      nothing reorders. The rail geometry (both buttons 44×44, clear of the
      block's text, below the pinned row, inside the viewport) is the hit-area
      instrument's `block-handle-clearance`.
- [ ] **▣** Tab reaches 块手柄 and 在上方插入, Enter or Space opens each menu,
      its first enabled row takes the focus, and Escape closes it.
- [ ] **▣** 表格 exists only inside a table: with the caret anywhere else there
      is no such control at all (not a disabled one), and `/表格` inserts the
      documented 3 × 3 table with a header row, and typing in a cell edits that
      cell.
- [ ] **▣** Inside a table the control appears under the same name, always with
      `aria-haspopup="menu"`, and opens the seven-row 表格 menu; each action
      adds or removes the row, column or table it names, 删除表格 leaves a
      paragraph to type in, and the control disappears with the table.
- [ ] **▣** `/表格` inserts the documented 3 × 3 table; deleting it
      with 删除表格 leaves exactly one empty paragraph, and the caret types into
      it.
- [ ] **▣** 撤销 and 重做 work from the toolbar and from the keyboard; a mark
      (`Control+B`), the link (`Control+K`), a heading (`Control+Alt+1`) and a
      list (`Control+Shift+8`) also work from the keyboard.
- [ ] **▣** `/` opens the slash menu with the fifteen block commands in the
      table's order, under two labelled groups: 转换为 with the twelve
      conversions (正文, 标题 1–6, the three lists, 引用, 代码块), 插入 with the
      three inserts (分隔线, 图片, 表格). `标题` filters it to six and leaves
      no 插入 heading; `分隔线` leaves 插入 alone, with no empty 转换为 heading.
      The arrow keys move the highlighted row as one flat list and Enter or Tab
      applies 标题 2, closes the menu, leaves no `/标题` in the document and
      leaves the focus in the editor. A query that matches no row closes the
      menu rather than drawing an empty box — `/标题a` is one — and one
      Backspace back to `/标题` brings it back, without the slash being retyped.
- [ ] **▣** Escape closes the slash menu and leaves the slash it opened on as
      text.
- [ ] **▣** `/` also opens after a space in the middle of a body paragraph and
      after a hard break; a slash glued to a character is a slash (`and/or`,
      `https://`, `12/06`, `一段话/后面`), and so is a slash in the document
      title or a code block. A 转换为 row chosen mid-line converts the whole
      line, and 分隔线, 图片 and 表格 insert at the caret with the words on both
      sides surviving.
- [ ] **▣** `/` opens the same menu in a body heading, a list item's first
      paragraph, a quote's paragraph and a table cell's paragraph, with only the
      rows that block can take: all fifteen in a quote and in a cell; 正文, the
      six headings, 引用, 代码块 and the three inserts in a heading (no list
      rows — withheld by the #298 decision, not because the command cannot
      act); 正文, the three lists and the three inserts in a list item (no
      heading, 引用 or 代码块 rows). A row the block cannot take is absent
      rather than disabled, and one of the context's own rows is applied in
      each: 正文 turns the heading back into a paragraph, 编号列表 converts the
      list, 标题 2 converts the quoted line and the cell's line.
- [ ] **▣** A document whose first block is a paragraph and whose second is a
      heading still has its title at that second block: the slash typed after a
      space there stays text and opens no menu (the title is the first top-level
      heading, not the first block).
- [ ] **▣** A slash query whose matches the caret's block cannot take closes the
      menu the way an empty match does — `/li` in a heading is one — and one
      Backspace back to `/l` brings it back.
- [ ] **▣** Each Markdown block rule makes its block: `#`, `##`, `###`, `####`,
      `#####`, `######`, `-`, `1.`, `>`, a fenced backtick block and `---`.
- [ ] **▣** Each Markdown mark rule marks its words: `**`, `*`, `~~` and a
      backtick pair, with the delimiters gone from the document.
- [ ] **▣** A paragraph that begins with the same characters but makes no rule
      stays text (`#没有空格`, `>没有空格`, `-没有空格`, `1.没有空格`, an
      unclosed backtick, an unclosed `**`), and a slash glued to a character
      inside a sentence is a slash.
- [ ] **▣** The selection toolbar shows the six marks and the link on a
      selection, applies 加粗 at its own coordinates, and is gone once the
      selection is a caret, and gone when a picture or an upload block is
      selected — the picture's own panel and the block's 换一个文件 are those
      states' surfaces (#284). Its placement (clear of the words, below the
      pinned row, inside the viewport) is the hit-area instrument's
      `selection-toolbar-clearance`.
- [ ] **▣** 导出 Markdown downloads a GFM file whose bytes are the document, and
      the filename is `<title>-YYYY-MM-DD.md`.
- [ ] **▣** 导出 HTML downloads a complete document with a doctype, a charset,
      the title in `<title>` and an embedded stylesheet, and the filename is
      `<title>-YYYY-MM-DD.html`.
- [ ] **▣** An untitled document's exports are named `文档-YYYY-MM-DD.<ext>`,
      and the HTML file's `<title>` is 无标题.
- [ ] **▣** A document holding a stored picture and a table exports in both
      formats: the Markdown file writes the picture as the store's absolute URL
      and the table as GFM pipes, the HTML file writes the same absolute URL,
      the image's width and a semantic `<table>`, and the width is the one thing
      the Markdown file drops. Neither file carries a `data:` URL or base64
      bytes.
- [ ] **▣** 导入 a Markdown file through the file menu produces the fixture's
      headings, paragraph and its marks, nested lists, checked and unchecked
      task items, quote, fenced code with its language, link and rule; the
      imported document is editable, and exporting it again carries the added
      words.
- [ ] **▣** 导入 an HTML file produces the same blocks, and its `<head>`,
      stylesheet and script do not survive.
- [ ] **▣** 导入 a Markdown file with a GFM pipe table and a `data:` image
      produces the table's header and body rows and the picture, and exporting
      it again writes the same table and the same image line.
- [ ] **▣** 导入 an HTML file with a `<table>` and a `data:` `<img>` produces
      the same blocks; the image keeps its percentage width, and its `onerror`
      does not survive. An image over the limits is refused with the insert
      path's sentence, and its alt text stays as text; a remote image leaves its
      alt text and no picture.
- [ ] **▣** A non-empty draft asks 替换当前文档？ before the import; 取消 leaves
      the title and the body untouched, and 替换 replaces them.
- [ ] **▣** Pasted HTML is sanitised by the editor's own paste path: a pasted
      `<script>` does not run or reach the document, while its words and marks
      do.
- [ ] **▣** At 390px the file menu still opens and every row in it is there. The
      resting row is 324px wide, centred over the canvas and narrower than its
      column (#255); the page's horizontal overflow is the hit-area instrument's
      `horizontal-overflow` claim, the row's box — centred and no wider than the
      column — is the pinning claim's third reading, and the measured widths are
      in `rules.md`.
- [ ] **▣** In a document long enough to scroll, the row stays at the viewport's
      top and pressing 文件 where it now is still opens the menu with all four
      rows (#252). The gate presses at the row's measured box after the page has
      scrolled; the row's exact position, the unchanged measure and the caret's
      line are the instrument's `pinned-toolbar-row`.
- [ ] **▣** The homepage card links to `/tools/rich-text-editor`, and the
      sitemap lists the route.
- [ ] **▣** The page makes only same-origin requests — the upload's POST to
      `/api/images` and the read route included — while typing, formatting,
      saving, exporting both formats, importing a file and inserting a picture,
      writes no console error or warning, and raises no uncaught error.

## A person must still check

- [ ] Both colour schemes: the row pinned at the top has no seam behind its
      rounded corners and its hairline still reads against the page background;
      the three fixed surfaces (the selection row, the image panel, the rail)
      never sit in the row's 60px band while the page is scrolled.
- [ ] With a picture selected, `Control+K` opens no link field — a link is a
      mark on text — and with words selected the same key still opens it in the
      row (#284). The press is a person's: the gate can only assert an absence
      straight after a keypress, which would pass before the page had a chance
      to draw anything.
- [ ] Both colour schemes, at a wide window and at 768px: the row reads as one
      compact bar centred on the canvas's centre line, with no empty stretch
      between 插入图片 and the save status, and the text below is centred under
      it. The first paint before hydration shows the same centred box — a
      324px-wide rectangle — rather than a wide card that then shrinks (#255).
- [ ] The row pins while a person scrolls with a trackpad or a phone's momentum
      scrolling, and the document under it does not jump when it arrives.
      Typing, arrow keys and End/Home in a long document keep the caret's line
      below the row: the instrument prints the caret line and the
      `scroll-padding-top` (68px at the measured row height), while the feel —
      whether the reserved strip looks like a dead gap, and whether a real IME's
      composition caret lands differently — is a person's.
- [ ] Both colour schemes: the toolbar's hairlines, the pressed ink state, the
      highlight's fill with its ink and the exported file's own `mark` rule, the
      save status in 未保存 / 保存中 / 已保存到本机 and the failure sentence,
      the slash menu's card and highlighted row, the floating row, the import
      confirmation's overlay and card, the canvas's type and the two placeholder
      sentences are readable, and the placeholder colour is the measured one.
- [ ] Both colour schemes: the highlight fill is visibly a tint rather than a
      second page — on the canvas and in the exported HTML file — and the ink on
      it reads as body text. The measured pair is `highlight` / `highlightInk`
      in `src/lib/tokens.ts`.
- [ ] 对齐's submenu in both schemes: 块操作's 对齐 row, the three rows with
      their own glyphs, the `aria-current` row's treatment and the card's
      hairline read as one surface, and the column is the same box 转换为's rows
      are drawn in beside 块操作. The two submenus' columns and their 44px rows
      are `block-submenus`'.
- [ ] Both submenus in both schemes at 360px: their rows are not squeezed, and
      opening 转换为 or 对齐 beside 块操作 at that width still shows both
      columns without the card running off the viewport (its own scroll, not a
      page scroll).
- [ ] The import confirmation in both schemes: the overlay dims the page rather
      than washing it out, the title and the description read as one question,
      focus lands on 取消, Escape cancels, Tab reaches both buttons, and both
      are 44px tall.
- [ ] A real file from another Markdown tool: tables, images, reference-style
      links and other syntax this reader does not know stay as their words
      rather than refusing or crashing, and the blocks it does know keep their
      order.
- [ ] A full page saved from a browser as HTML: its head, scripts, styles and
      layout wrappers are gone, its lists, quotes, code and links survive, and a
      `javascript:` link arrives as plain text.
- [ ] Pasting rich content copied from another tab: the words and the marks are
      kept, the scripts and styles are not, and the pasted link does not carry
      an event handler.
- [ ] In the browser's application panel the draft is one IndexedDB database,
      one object store and one record under one key, holding `version: 1`, the
      `type: "doc"` JSON and a timestamp; a second tab sees the same draft
      rather than a second one.
- [ ] Closing a real tab and opening the page again restores the draft; a reload
      is only the gate's version of that path, and a tab close gives the flush
      less time.
- [ ] A browser that refuses the write for quota (or a private window with
      storage disabled) reaches 保存失败，草稿还在页面上。 rather than losing
      the text silently, and 重试 recovers once the refusal is gone.
- [ ] A screen reader announces the save region politely as it moves through the
      four states, reads the failure sentence, and reaches 重试 by the keyboard.
- [ ] Chinese input through a real IME composes into the paragraph and the first
      committed character takes the body placeholder away, and composing after a
      `/` filters the slash menu rather than applying a command mid-composition.
      The gate types characters, not composition events.
- [ ] A screen reader announces the editing surface as 文档内容, the row above
      the canvas as 编辑器工具栏, each control by its name
      (撤销, 重做, 插入图片, 文件, and表格 only inside a table), and the pressed
      state of a mark in the floating row; whether it also reads the
      placeholders (they are CSS `::before` content, which screen readers are
      not obliged to announce); and whether the slash menu and the floating row
      are announced by their names, with the slash menu's fifteen rows reading
      as two groups, 转换为 and 插入.
- [ ] A screen reader announces 块手柄 and 在上方插入 as menu buttons
      (`aria-haspopup`), the handle's menu as 块操作, each row as a menu
      item, 转换为 and 对齐 as two menu items that open a menu, the second menus
      as 转换为 with its twelve rows and 对齐 with its three (the block's own
      value marked `aria-current`), and the disabled 上移 / 下移 / 拷贝文字 rows
      with the sentence that says why; Escape in either submenu returns the
      reader to the row that opened it before it closes 块操作, and 在上方插入's
      menu is announced as 插入内容 with the same fifteen rows, in the
      same 转换为 and 插入 groups, as `/`. On a code block the 代码语言 row is
      announced with the language in force (代码语言：无 or 代码语言：ts), and
      its form's label names the input and the submit is 应用.
- [ ] The rail reads as one pair: at a wide window both buttons sit in the page
      gutter beside the canvas, and at 390px they sit in the canvas's 100px
      inset with the text measure narrowed rather than covered. A person checks
      the crossing at a few widths around 952px, that neither button is ever
      drawn on a glyph and that the pair still reads as this block's controls on
      a one-line block, that the hovered block and the caret's block both get
      the rail, and that it is back at the caret's block once the pointer leaves
      the column.
- [ ] A drag with a real mouse and on a real phone: the source block dims, the
      2px line follows the boundary, the drop is one undo step, and a finger
      that starts on the handle reorders rather than scrolling the page. The
      gate's drag is a mouse; the browser's own touch gesture arbitration is not
      something it can simulate, so this is the pointer half a person owns.
- [ ] A real file dialog, opened from 在上方插入's 图片 row: dismissing it (Esc
      or the dialog's own cancel) changes nothing — the blocks, their types,
      their words and the saved draft are the ones the page had, and nothing is
      saved — while choosing a real picture puts it above the named block. The
      gate cannot close the operating system's dialog; it dispatches the
      `cancel` event a real dismissal fires, so the browser's own dialog is the
      half a person owns.
- [ ] The 块操作 menu in both colour schemes: its card, the hairline, the
      disabled rows' dimming and the focused row read as one surface, and
      the 转换为 column reads as a second menu rather than a wider row of the
      first — including at a narrow window, where the card may scroll its last
      rows into view. The rail's two buttons read as one column in both schemes,
      and 在上方插入's 插入内容 menu reads as the same card the slash menu
      draws.
- [ ] The slash menu's two headings read as headings rather than as menu rows in
      both colour schemes — 转换为 above the twelve conversions, 插入 above the
      three inserts — and a filter that leaves one group shows that group's
      heading alone. 在上方插入's menu reads the same way, because it is the
      same component.
- [ ] The 代码语言 form in both colour schemes: the row that names the value,
      its label, the prefilled input and 应用 read as one surface with
      the 块操作 card, and 代码语言：无 reads as a value rather than as a
      missing control.
- [ ] Tab reaches the row's controls in order, the file menu opens and closes
      with the keyboard, and the block menu and its submenus work from the
      keyboard.
- [ ] Tab reaches the editing surface, the canvas's hairline becomes ink while
      it holds the focus (not the browser's blue ring), the caret is visible,
      and the line is back to the hairline after the focus leaves.
- [ ] At 360, 375, 390, 768 and 1024 px the canvas keeps its reading measure;
      the instrument prints the row's fit (the page's horizontal overflow, the
      row's centring over the canvas and its cap at the column, and the two
      wider states' fit inside the card), the slash menu's fifteen rows, the
      file menu's rows and every control's hit area, and a person reads those
      numbers.
- [ ] At 390px the failure sentence and 重试 together still leave the file menu
      on screen and the page without horizontal overflow: that is the widest the
      right end ever gets. The row is capped by the column there, the middle
      region scrolls sideways to make room (a swipe, no drawn scrollbar), and
      the row's own height does not change (#253, #255).
- [ ] With the caret inside a table at 360 / 375 / 390px, the
      conditional 表格 control is partly off the middle region's right edge and
      reached by swiping it; the row grows to the column's cap and stops there,
      and the resting row, without it, still fits without scrolling (#253,
      #255).
- [ ] At 360 and 375px the selection row scrolls sideways inside its own box:
      six marks and the link are reachable by a swipe, none is cut below 44px,
      and the box stays inside the viewport. The instrument prints the row's box
      at all five widths; the swipe itself is a person's, and a real phone's
      touch arbitration is not something the gate can simulate.
- [ ] At 360 / 375 / 390px, 转换为 is the row's leading control and the menu it
      opens stays inside the viewport: the twelve rows scroll inside the menu
      itself so 代码块 is reachable by swiping the menu, the page does not move
      sideways, and a thumb on the trigger does not scroll the page under it.
      The row's link now sits behind the same sideways swipe that already
      reached it. The menu's box, its cap and its own scroll are the
      instrument's `convert-menu-box`; the swipe, the real thumb and the feel of
      a twelve-row menu under one are a person's. (#286)
- [ ] The slash menu opens where the caret is, and the selection toolbar follows
      a page scroll while it is open. Where it sits at rest — above a one-line
      selection, below one near the top of the viewport, inside the viewport at
      either margin — is the instrument's `selection-toolbar-clearance`; a
      person checks the follow. With the row pinned, a tall menu that flips
      above a low caret is drawn **over** the row, not behind it: `SlashMenu`'s
      root carries `relative z-50` for exactly that overlap.
- [ ] Pressing Enter at the end of the paragraph creates a second paragraph that
      paints no placeholder of its own: the starting sentence belongs to the
      document's first body block, not to every empty line.
- [ ] A heading made in the body and left empty paints no 无标题: that sentence
      belongs to the document's first block, not to every heading.
- [ ] The link popover opens with the caret in the field, an address without a
      scheme is read as `https`, and the remove action appears only when the
      selection is a link.
- [ ] The exported HTML opens on its own from the filesystem in another browser
      profile: its tab reads the document title, the stylesheet is the file's
      own, the nesting and the checked task item read, and the file requests
      nothing except the stored pictures' own absolute URLs.
- [ ] The exported Markdown opens in a GFM viewer: the headings, nested lists,
      checked task item, quote, fenced code with its language, rule and link
      read as the document, and underline shows as underlined text in a viewer
      that renders inline HTML (and as `<u>` where it does not, which is the one
      construct GFM has no form for).
- [ ] A long title is cut at 40 characters in the filename, and an empty one
      falls back to 文档. The file menu's four rows, their names and their 44px
      are the hit-area instrument's `hit-areas` reading, which opens the menu
      itself and prints every row; a person reads those numbers rather than
      opening the menu to measure it.
- [ ] A long code line scrolls inside its block instead of widening the canvas,
      and a checked task item's line-through and dimmed text are legible in both
      schemes.
- [ ] Against a deployment with the real store — a public Vercel Blob store
      created in the dashboard, `BLOB_STORE_ID` in the deployment's environment
      (the platform supplies the short-lived OIDC token),
      `NEXT_PUBLIC_BLOB_HOST` set when the build runs, and no `BLOB_FAKE` —
      choose a real photograph in the editor. The block appears, then the
      picture; a reload draws it from `/api/images/<pathname>`; the stored draft
      holds that path and no `data:` URL. The browser gate runs the fake store,
      so this pass is the only proof that the real SDK writes and reads.
- [ ] Open a stored picture's absolute URL — the one an exported Markdown
      carries — in a fresh incognito window with no cookie and no page around
      it. It loads, which is what "the store is public" means for a file someone
      else opens.
- [ ] Open the stored object itself and check what normalisation sent: the long
      edge is at most 1600 pixels, a still picture is WebP, and an animated GIF
      is untouched. The encoding is the browser's and has no unit test, so this
      is where its output is read.
- [ ] Export Markdown and HTML from a document holding a stored picture and open
      both away from this site: the picture resolves through the absolute URL,
      and a `data:` picture in an old draft still travels inside the file.
- [ ] 下载图片 on a stored picture writes a file whose bytes are the ones
      `/api/images/<pathname>` serves and whose name is the alt text, the day
      and the stored type's extension. The gate presses the row on a stored
      picture but reads the bytes of an imported `data:` one, so this half is a
      person's.
- [ ] 替换 a picture and 删除 one, then look at the store: the document shows
      the new bytes and loses the deleted picture, while the objects those
      operations replaced or removed are still there. Nothing deletes, so no
      document can point at bytes that are gone.
- [ ] Take the network down, or stop the server, while a picture is uploading:
      the block reaches 未完成 with 换一个文件, the document keeps the block,
      and choosing the file again uploads it. A real dropped connection is this
      item; the gate's abort is a dispatched event.
- [ ] With a production build and the fake store (`BLOB_FAKE=1`), start the
      server with `BLOB_INVENTORY_TOKEN` unset: `GET /api/images/inventory`
      answers 404 with an empty body and the two hardening headers — the same
      answer a missing picture gets — whatever `Authorization` the request
      carries. Start it again with the token set: no header and a wrong token
      are that same 404, and the right one answers the JSON summary with a
      `no-store` cache header. The fake's directory holds the objects earlier
      runs left there, so read the numbers as totals, not as an expected count.
- [ ] Against a deployment with the real store and `BLOB_INVENTORY_TOKEN` set,
      curl the inventory before and after uploading one picture: `count` grows
      by one, `totalBytes` grows by the normalised file's size, and the new
      object falls in the `day` bucket. The token is a secret sent over HTTPS;
      no page links the route and the sitemap does not list it, which is checked
      by reading both.
- [ ] The inventory is sight, not a deleter: nothing in the editor calls it, and
      nothing anywhere in the repository deletes a stored object. If the
      operator deletes an old object outside this App, a draft that still points
      at it loses that picture on its next render — so an object's age alone is
      not proof it is orphaned, and deletion stays the operator's decision.

## Last pass against the real store

- **2026-12-02**: one photograph, uploaded from the production deployment. The
  object landed as `4d868376-cca9-4ca6-b7c8-206865181d43.webp`, 190,784 bytes,
  under `p2icda4rzjizidyt.public.blob.vercel-storage.com` — the write route's
  UUID name, the normalised `.webp` bytes, and the host `NEXT_PUBLIC_BLOB_HOST`
  names. The picture was seen on the page, a reload kept it, and the exported
  Markdown carried that absolute URL. Not covered by this pass: 替换, 取消上传,
  a dropped connection, a second browser or a phone, and the inventory route.
  The environment, the numbers and the one trap met on the way (a hand-added
  `BLOB_STORE_ID` blocking the store's own connection) are in
  `apps/web/docs/design/log.md`.
