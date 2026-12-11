/**
 * The one command table: every block, mark, list and insert this editor offers, in the
 * order the surfaces draw them.
 *
 * The table is pure data plus the filters; nothing here knows about TipTap. One table
 * is the point — a command added here is a command every surface renders
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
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
   * Whether the command replaces a block's construct in place: 转换为's only field, and
   * the slash menu's group partition. `group` is the table's own axis, not this one.
   */
  readonly convertsBlock: boolean;
  /** A Phosphor literal, compiled into the CSS at build time. */
  readonly icon: string;
}

/**
 * The table, in the order the surfaces draw it: history first, insert last, the middle groups in
 * the table's own order.
 *
 * The file menu's 导入, 导出 and 清空 are not rows here: they are not editor commands.
 * Keywords carry both the Chinese word and the English one a writer may type after a
 * slash.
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
   * Levels 4–6: the schema has always held them — `Heading` keeps its default six levels, its input rule
   * turns `####` into an H4, both imports keep `h1`–`h6` — so the fix is the rows that name a level, not
   * `Heading.configure({ levels })`, which is a renderer: an out-of-range level would paint as `<h1>` and a
   * JSON path never passes through `parseHTML`.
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
   * 高亮 is the sixth mark: the command says a run is highlighted, and the fill is the site's token, so the
   * document carries no colour for either export to disagree with.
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
   * Alignment: a group of three rows whose `block` is `textBlock`, a construct the slash menu's set
   * deliberately does not contain, because the menu offers commands that produce a block while alignment
   * changes one that already exists. Left is the absence of the attribute, so its executor unsets it rather
   * than setting `left`.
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
   * 图片 and 表格 are the two interface-shaped insert commands, and they follow 链接 for the same reason:
   * what they do is an interface, not a TipTap chain. Neither is in the executor map, so `runCommand` answers
   * `false` and the surface that owns the interface runs it; the slash menu's 表格 row inserts the documented
   * 3 × 3 directly.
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
 * The commands that replace a block's construct in place: 转换为's rows, one filter
 * over the same table rather than a second list.
 *
 * The set is twelve: a horizontal rule is inserted rather than replacing, so no thirteenth row
 * exists (`apps/web/src/tools/rich-text-editor/rules.md`).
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
 * The command that makes a heading of `level`, or `null` for a level outside 1–6: the
 * one mapping both readers use, so a level the table gains appears in both.
 */
export function headingCommand(level: number): CommandId | null {
  return HEADING_COMMANDS[level] ?? null;
}

/**
 * `HEADING_COMMANDS` read backwards, so the inverse is the same fact rather than a
 * second table.
 */
const HEADING_LEVELS: ReadonlyMap<CommandId, number> = new Map(
  Object.entries(HEADING_COMMANDS).map(([level, id]) => [id, Number(level)]),
);

/** The level a heading command produces, or `null` for every other command. */
export function headingLevelOf(command: CommandId): number | null {
  return HEADING_LEVELS.get(command) ?? null;
}

/**
 * The commands a query matches, in the table's order: a case-insensitive substring of
 * the label or any keyword, with an empty query answering the whole table.
 */
export function filterCommands(query: string): readonly CommandSpec[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return COMMANDS;

  return COMMANDS.filter((command) =>
    [command.label, ...command.keywords].some((word) => word.toLowerCase().includes(needle)),
  );
}

/**
 * The document constructs a slash command can produce: the rows whose `block` names a
 * node, which leaves out the marks, the history commands and `textBlock`.
 *
 * 图片 and 表格 are behind an interface but still offered; 链接 is node-shaped by name
 * only, and is not a slash command.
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
 * The commands the slash menu offers, filtered by what the visitor has typed: the same
 * table under the same filter, narrowed by `block`.
 *
 * The twelve conversion rows come first and the three insert rows follow, because the
 * menu draws one heading per group.
 */
export function slashCommands(query: string): readonly CommandSpec[] {
  return filterCommands(query).filter((command) => SLASH_BLOCKS.has(command.block));
}
