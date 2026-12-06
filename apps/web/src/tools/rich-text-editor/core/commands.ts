/**
 * The one command table: every block, mark, list and insert this editor offers,
 * in the order the toolbar draws them.
 *
 * The table is pure data plus the filters the surfaces use. Nothing here knows
 * about TipTap: a command says what it applies to and what it is called, and the
 * toolbar's executor map turns its id into a TipTap chain. One table is the
 * point: a command added here is a command the toolbar, the slash menu and the
 * block menu's conversion list all render, so they cannot disagree about what
 * exists.
 *
 * The `block` field names the document construct a command applies: a node name
 * for a block, a mark name for an inline command, and `document` for the ones
 * that act on the whole document. It is the field the slash menu reads when it
 * has to say what a command will produce, not a description of the executor.
 * `convertsBlock` is the second axis the block menu reads (#235): whether the
 * command replaces a block's construct in place. It is deliberately not a group,
 * because 引用 and 代码块 convert while their group (insert) also holds 分隔线,
 * which does not. The slash menu reads the same boolean as its two-group
 * partition (#248), which is the second reason it is not a group.
 */

export type CommandGroup = "history" | "block" | "mark" | "list" | "align" | "insert";

export type CommandId =
  | "undo"
  | "redo"
  | "paragraph"
  | "heading-1"
  | "heading-2"
  | "heading-3"
  | "heading-4"
  | "heading-5"
  | "heading-6"
  | "bold"
  | "italic"
  | "underline"
  | "strike"
  | "code"
  | "highlight"
  | "bullet-list"
  | "ordered-list"
  | "task-list"
  | "align-left"
  | "align-center"
  | "align-right"
  | "blockquote"
  | "code-block"
  | "horizontal-rule"
  | "link"
  | "image"
  | "table";

export type CommandBlock =
  | "paragraph"
  | "heading"
  | "bold"
  | "italic"
  | "underline"
  | "strike"
  | "code"
  | "highlight"
  | "bulletList"
  | "orderedList"
  | "taskList"
  | "textBlock"
  | "blockquote"
  | "codeBlock"
  | "horizontalRule"
  | "link"
  | "image"
  | "table"
  | "document";

export interface CommandSpec {
  /** What the executor map is keyed by, and what the slash menu applies. */
  readonly id: CommandId;
  /** The words a visitor reads, on the toolbar and in the slash menu. */
  readonly label: string;
  /** Which part of the toolbar renders it; the slash menu groups by this too. */
  readonly group: CommandGroup;
  /** Chinese and English words the filter matches, including the label's own. */
  readonly keywords: readonly string[];
  /** The document construct the command applies, for the slash menu's summary. */
  readonly block: CommandBlock;
  /**
   * Whether the command replaces a block's construct in place (#235).
   *
   * 转换为 reads this field and nothing else: a conversion turns the block the
   * handle names into another construct, so the rows that insert a new node
   * (分隔线, 图片, 表格), that need a selection (the marks and the link) or that act
   * on the whole document (撤销, 重做) are `false`, as are alignment's three rows
   * (they change an attribute of a block rather than its construct). `group` is
   * the toolbar's axis, not this one: 引用 and 代码块 live in `insert` and still
   * convert, and the three lists live in `list`.
   *
   * The slash menu reads it too (#248): the rows whose value is `true` are drawn
   * under 转换为 and the rows whose value is `false` under 插入, so the partition
   * costs no field and no group.
   */
  readonly convertsBlock: boolean;
  /** A Phosphor literal, compiled into the CSS at build time. */
  readonly icon: string;
}

/**
 * The table, in the toolbar's order.
 *
 * `history` is first and `insert` last because that is where the toolbar puts
 * them: undo/redo at the left, the insert actions before the file menu at the
 * right. The middle groups are the block menu, the inline marks, the lists and
 * the alignment popover (`align`, #230), each in this table's own order.
 *
 * The file menu's 导入, 导出 and 清空 are not rows here. They are not editor
 * commands: two of them surround the document instead of changing it, and 清空 is
 * the draft store's removal rather than a `setContent` (the two `setContent`
 * definitions this table once carried disagreed). They live in
 * `file-menu/file-menu.tsx`, which is the one surface that draws them.
 *
 * Keywords are both the Chinese word and the English one a writer may type
 * after a slash: `#208` filters this list as the visitor types, and a command
 * that only matched its label would be unreachable to anyone typing `h1`.
 */
export const COMMANDS: readonly CommandSpec[] = [
  {
    block: "document",
    convertsBlock: false,
    group: "history",
    icon: "icon-[ph--arrow-u-up-left-bold]",
    id: "undo",
    keywords: ["撤销", "回退", "undo"],
    label: "撤销",
  },
  {
    block: "document",
    convertsBlock: false,
    group: "history",
    icon: "icon-[ph--arrow-u-up-right-bold]",
    id: "redo",
    keywords: ["重做", "恢复", "redo"],
    label: "重做",
  },
  {
    block: "paragraph",
    convertsBlock: true,
    group: "block",
    icon: "icon-[ph--paragraph-bold]",
    id: "paragraph",
    keywords: ["正文", "段落", "paragraph", "text", "p"],
    label: "正文",
  },
  {
    block: "heading",
    convertsBlock: true,
    group: "block",
    icon: "icon-[ph--text-h-one-bold]",
    id: "heading-1",
    keywords: ["标题", "一级标题", "heading", "h1"],
    label: "标题 1",
  },
  {
    block: "heading",
    convertsBlock: true,
    group: "block",
    icon: "icon-[ph--text-h-two-bold]",
    id: "heading-2",
    keywords: ["标题", "二级标题", "heading", "h2"],
    label: "标题 2",
  },
  {
    block: "heading",
    convertsBlock: true,
    group: "block",
    icon: "icon-[ph--text-h-three-bold]",
    id: "heading-3",
    keywords: ["标题", "三级标题", "heading", "h3"],
    label: "标题 3",
  },
  /*
   * Levels 4–6 (#234). The document has always held them: StarterKit's `Heading`
   * keeps its default six levels, its input rule turns `####` into an H4 as it is
   * typed, both imports keep `h1`–`h6`, and a hand-edited draft is JSON. The rows
   * are the whole fix — `Heading.configure({ levels })` is a renderer rather than
   * a validator, so an out-of-range level would paint as `<h1>`, and a JSON path
   * never passes through `parseHTML` anyway. Naming the level is what the trigger,
   * the slash menu and the block menu need; the schema node is untouched.
   */
  {
    block: "heading",
    convertsBlock: true,
    group: "block",
    icon: "icon-[ph--text-h-four-bold]",
    id: "heading-4",
    keywords: ["标题", "四级标题", "heading", "h4"],
    label: "标题 4",
  },
  {
    block: "heading",
    convertsBlock: true,
    group: "block",
    icon: "icon-[ph--text-h-five-bold]",
    id: "heading-5",
    keywords: ["标题", "五级标题", "heading", "h5"],
    label: "标题 5",
  },
  {
    block: "heading",
    convertsBlock: true,
    group: "block",
    icon: "icon-[ph--text-h-six-bold]",
    id: "heading-6",
    keywords: ["标题", "六级标题", "heading", "h6"],
    label: "标题 6",
  },
  {
    block: "bold",
    convertsBlock: false,
    group: "mark",
    icon: "icon-[ph--text-b-bold]",
    id: "bold",
    keywords: ["加粗", "粗体", "bold", "b"],
    label: "加粗",
  },
  {
    block: "italic",
    convertsBlock: false,
    group: "mark",
    icon: "icon-[ph--text-italic-bold]",
    id: "italic",
    keywords: ["斜体", "倾斜", "italic", "i"],
    label: "斜体",
  },
  {
    block: "underline",
    convertsBlock: false,
    group: "mark",
    icon: "icon-[ph--text-underline-bold]",
    id: "underline",
    keywords: ["下划线", "underline", "u"],
    label: "下划线",
  },
  {
    block: "strike",
    convertsBlock: false,
    group: "mark",
    icon: "icon-[ph--text-strikethrough-bold]",
    id: "strike",
    keywords: ["删除线", "strike", "strikethrough", "s"],
    label: "删除线",
  },
  {
    block: "code",
    convertsBlock: false,
    group: "mark",
    icon: "icon-[ph--code-bold]",
    id: "code",
    keywords: ["行内代码", "代码", "code", "inline code"],
    label: "行内代码",
  },
  /*
   * 高亮 is the sixth mark (#230), and it is a mark rather than a colour: the
   * command says a run is highlighted, and the fill behind it is the site's
   * token, so the document carries no colour for either export to disagree with.
   * It joins this group, which is what makes both the pinned toolbar and the
   * selection toolbar render it without a second list.
   */
  {
    block: "highlight",
    convertsBlock: false,
    group: "mark",
    icon: "icon-[ph--highlighter-bold]",
    id: "highlight",
    keywords: ["高亮", "标记", "highlight", "marker"],
    label: "高亮",
  },
  {
    block: "bulletList",
    convertsBlock: true,
    group: "list",
    icon: "icon-[ph--list-bullets-bold]",
    id: "bullet-list",
    keywords: ["项目符号列表", "项目符号", "无序列表", "bullet", "ul", "list"],
    label: "项目符号列表",
  },
  {
    block: "orderedList",
    convertsBlock: true,
    group: "list",
    icon: "icon-[ph--list-numbers-bold]",
    id: "ordered-list",
    keywords: ["编号列表", "编号", "有序列表", "ordered", "ol", "number"],
    label: "编号列表",
  },
  {
    block: "taskList",
    convertsBlock: true,
    group: "list",
    icon: "icon-[ph--list-checks-bold]",
    id: "task-list",
    keywords: ["任务列表", "任务", "待办", "task", "todo", "check"],
    label: "任务列表",
  },
  /*
   * Alignment (#230): a group of three rows whose `block` is `textBlock`, a
   * construct the slash menu's set deliberately does not contain. The menu offers
   * commands that produce a block; alignment changes one that already exists, so it
   * must not appear there, and it is refused by 转换为's predicate for the same
   * reason. The three rows are one submenu on the block handle, not three controls:
   * the column is already at its width and these are one attribute's three values.
   * (#251 removed the toolbar's 块类型 popover, which used to read the same `block`
   * predicate; no runtime surface reads `commandsInGroup("block")` any more.)
   *
   * Left is the absence of the attribute, so its executor unsets it rather than
   * setting `left`; the command still exists because the handle's 对齐 submenu has
   * to offer the value, and `aria-current` has to be able to name it.
   */
  {
    block: "textBlock",
    convertsBlock: false,
    group: "align",
    icon: "icon-[ph--text-align-left-bold]",
    id: "align-left",
    keywords: ["对齐", "左对齐", "左", "align", "left"],
    label: "左",
  },
  {
    block: "textBlock",
    convertsBlock: false,
    group: "align",
    icon: "icon-[ph--text-align-center-bold]",
    id: "align-center",
    keywords: ["对齐", "居中", "中对齐", "align", "center", "middle"],
    label: "居中",
  },
  {
    block: "textBlock",
    convertsBlock: false,
    group: "align",
    icon: "icon-[ph--text-align-right-bold]",
    id: "align-right",
    keywords: ["对齐", "右对齐", "右", "align", "right"],
    label: "右",
  },
  {
    block: "blockquote",
    convertsBlock: true,
    group: "insert",
    icon: "icon-[ph--quotes-bold]",
    id: "blockquote",
    keywords: ["引用", "blockquote", "quote"],
    label: "引用",
  },
  {
    block: "codeBlock",
    convertsBlock: true,
    group: "insert",
    icon: "icon-[ph--code-block-bold]",
    id: "code-block",
    keywords: ["代码块", "code block", "pre"],
    label: "代码块",
  },
  {
    block: "horizontalRule",
    convertsBlock: false,
    group: "insert",
    icon: "icon-[ph--minus-bold]",
    id: "horizontal-rule",
    keywords: ["分隔线", "分割线", "horizontal rule", "hr", "divider"],
    label: "分隔线",
  },
  {
    block: "link",
    convertsBlock: false,
    group: "insert",
    icon: "icon-[ph--link-bold]",
    id: "link",
    keywords: ["链接", "link", "url"],
    label: "链接",
  },
  /*
   * 图片 and 表格 are the two interface-shaped insert commands (#216, #217), and
   * they follow 链接 for the same reason: what they do is an interface, not a
   * TipTap chain. Neither is in the executor map, so `runCommand` answers `false`
   * for both and the surface that owns the interface runs it: 图片 opens the
   * toolbar's file input, and 表格 opens the contextual 表格 menu while the caret is
   * in a table. Since #250 that menu is the control's only state: outside a table
   * there is no control at all, and the row's slash-menu entrance inserts the
   * documented 3 × 3 directly rather than opening a size picker.
   */
  {
    block: "image",
    convertsBlock: false,
    group: "insert",
    icon: "icon-[ph--image-bold]",
    id: "image",
    keywords: ["图片", "图像", "照片", "image", "photo", "picture"],
    label: "图片",
  },
  {
    block: "table",
    convertsBlock: false,
    group: "insert",
    icon: "icon-[ph--table-bold]",
    id: "table",
    keywords: ["表格", "table", "grid"],
    label: "表格",
  },
];

/** The commands in one group, in the table's order. */
export function commandsInGroup(group: CommandGroup): readonly CommandSpec[] {
  return COMMANDS.filter((command) => command.group === group);
}

/**
 * The commands that replace a block's construct in place (#235): 转换为's rows.
 *
 * It is one predicate over the same table rather than a second list. The block
 * menu's submenu renders this filter and the slash menu keeps `SLASH_BLOCKS`, so the
 * same table feeds both surfaces and neither can name a construct the other does
 * not. `commandsInGroup("block")` still names the seven block rows in the table, but
 * it has no runtime reader since 块类型's trigger left the page with #251; the
 * heading rows are reached through this filter instead. The order is the table's,
 * which is what makes 正文, 标题 1–6, the three lists, 引用 and 代码块 read the same
 * way in every surface.
 *
 * The set is twelve. The ticket that introduced it said "thirteen" and then named
 * twelve constructs; the template this Tool was written against offers ten
 * conversions at four heading levels, and naming every level makes twelve, not
 * thirteen. A horizontal rule is inserted rather than replacing the named block's
 * construct, so no row is invented to reach a thirteenth.
 */
export function conversionCommands(): readonly CommandSpec[] {
  return COMMANDS.filter((command) => command.convertsBlock);
}

/** One command by id, for a place that names it rather than rendering the table. */
export function commandById(id: CommandId): CommandSpec {
  const command = COMMANDS.find((one) => one.id === id);
  if (command === undefined) throw new Error(`no command named ${id}`);
  return command;
}

/** The block group's rows, by the heading level each one produces. */
const HEADING_COMMANDS: Readonly<Record<number, CommandId>> = {
  1: "heading-1",
  2: "heading-2",
  3: "heading-3",
  4: "heading-4",
  5: "heading-5",
  6: "heading-6",
};

/**
 * The command that makes a heading of `level`, or `null` for one the table has no
 * row for.
 *
 * Every level the document can hold has a row since #234, so two readers can give
 * the same answer for the whole of 1–6: the toolbar's state hook, which names the
 * block at the caret, and the block menu, which marks the type of the block it
 * acts on. The level-to-id mapping lives here, beside the rows it is about,
 * rather than in either reader, so a level the table gained appears in both
 * without a second edit. `null` remains the answer for a value outside 1–6 — a
 * guarded boundary rather than a level a visitor can reach, because `headingLevel`
 * in `core/document.ts` clamps the same range for the writers.
 */
export function headingCommand(level: number): CommandId | null {
  return HEADING_COMMANDS[level] ?? null;
}

/**
 * The heading level a command id produces, or `null` for a command that is not one of
 * the six heading rows (#286).
 *
 * It is `HEADING_COMMANDS` read backwards rather than a second table, for the reason
 * `headingCommand` exists once: the inverse is the same fact, and two tables would be
 * two answers to "which level is this row". Its reader is the selection's 转换为,
 * which has to tell 标题 2 from 标题 3 by the level the block carries.
 */
const HEADING_LEVELS: ReadonlyMap<CommandId, number> = new Map(
  Object.entries(HEADING_COMMANDS).map(([level, id]) => [id, Number(level)]),
);

/** The level a heading command produces, or `null` for every other command. */
export function headingLevelOf(command: CommandId): number | null {
  return HEADING_LEVELS.get(command) ?? null;
}

/**
 * The commands a query matches, in the table's order.
 *
 * A command matches when the query is a substring of its label or of any of its
 * keywords, case-insensitively and after trimming: `h1` reaches 标题 1, and `标题`
 * reaches all three headings in the order the table lists them. An empty query
 * is the whole table rather than nothing, because that is the state a slash menu
 * opens in.
 */
export function filterCommands(query: string): readonly CommandSpec[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return COMMANDS;

  return COMMANDS.filter((command) =>
    [command.label, ...command.keywords].some((word) => word.toLowerCase().includes(needle)),
  );
}

/**
 * The document constructs a slash command can produce.
 *
 * The slash menu inserts a block at the caret, so what it offers is exactly the
 * rows whose `block` names a node: a mark needs a selection the slash menu never
 * has, and 撤销 and 重做 act on the whole document rather than on a line.
 *
 * 链接 is a node-shaped row by name only: its behaviour is the field the toolbar
 * and the selection toolbar open, so it is not a slash command. 图片 and 表格 are
 * the two opposite kind of interface-shaped row — node-shaped, and behind an
 * interface too (#216, #217) — and both **are** offered here, for different
 * reasons. 图片 produces an image node, and the picker it opens belongs to the
 * surface that owns the file input: the row runs no chain, so `runCommand`
 * answers `false` and the menu hands the request to that surface. 表格 has no
 * second step, so applying it inserts the documented 3 × 3 directly
 * (`TABLE_DEFAULT_SIZE`); since #250 this row is the only entrance that inserts a
 * table, because the grid picker the toolbar's control opened was deleted with the
 * size choice it offered.
 *
 * `textBlock` is the one construct in the table that is deliberately absent:
 * alignment (#230) modifies a block instead of producing one, so the slash menu may
 * not list it, and 转换为's predicate refuses it by the same `block` value.
 *
 * `heading` covers six levels and fifteen rows in all since #234: 正文, 标题 1–6,
 * the three lists, 引用, 代码块, 分隔线, 图片 and 表格.
 */
const SLASH_BLOCKS: ReadonlySet<CommandBlock> = new Set<CommandBlock>([
  "paragraph",
  "heading",
  "bulletList",
  "orderedList",
  "taskList",
  "blockquote",
  "codeBlock",
  "horizontalRule",
  "image",
  "table",
]);

/**
 * The commands the slash menu offers, filtered by what the visitor has typed.
 *
 * It is the same table under the same filter, narrowed by one predicate over the
 * row's own `block` field, so a block command added to the table appears in the
 * slash menu without a second edit and a mark can never leak into it.
 *
 * The rows are drawn under two labelled groups (#248): the twelve whose
 * `convertsBlock` is true (转换为) come first and the three whose value is false
 * (插入) follow, in the table's order. The menu relies on that contiguity to draw
 * one heading per group, and `core/__tests__/commands.test.ts` pins it.
 */
export function slashCommands(query: string): readonly CommandSpec[] {
  return filterCommands(query).filter((command) => SLASH_BLOCKS.has(command.block));
}
