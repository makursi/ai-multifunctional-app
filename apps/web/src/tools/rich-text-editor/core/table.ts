/**
 * The table's rules: the size a one-step insert uses, and the words its contextual
 * menu carries.
 *
 * It lives in the pure core because the table's menu is data a unit test can hold
 * (#217): what each action is called, and in what order the menu draws them. Whether
 * a row really arrives is the gate's question, because only ProseMirror's schema can
 * answer it.
 *
 * There is no size to choose since #250: the 10 × 10 grid picker was its only
 * surface, and the Tool records that loss as a degradation in its `rules.md` rather
 * than keeping a surface for one number. `TABLE_DEFAULT_SIZE` is the only size the
 * Tool inserts, and the slash menu's 表格 row is the only entrance that inserts it.
 *
 * The seven actions' labels are here rather than in `editor/execute.ts` for the
 * reason the command table holds its own labels: the executor map is keyed by an id,
 * and the words a visitor reads are not the map's business.
 */

export interface TableSize {
  readonly columns: number;
  readonly rows: number;
}

/**
 * The size every table insert uses.
 *
 * It is exported rather than written at the call site so the one entrance cannot
 * disagree with itself about what "insert a table" means.
 */
export const TABLE_DEFAULT_SIZE: TableSize = { columns: 3, rows: 3 };

/** The contextual menu's accessible name, so a screen reader does not read "a menu". */
export const TABLE_MENU_LABEL = "表格操作";

/**
 * What the contextual menu's seven rows are and what they are called.
 *
 * The ids are the keys of `editor/execute.ts`'s table executor map, so the menu
 * cannot grow a row with no action: `Record<TableOperationId, ...>` fails the build.
 * 删除表格 is last and unlike the two deletions above it: it ends the table's
 * existence, and what it leaves behind is a paragraph.
 */
export type TableOperationId =
  | "add-row-before"
  | "add-row-after"
  | "add-column-before"
  | "add-column-after"
  | "delete-row"
  | "delete-column"
  | "delete-table";

export interface TableOperationSpec {
  readonly id: TableOperationId;
  readonly label: string;
}

export const TABLE_OPERATIONS: readonly TableOperationSpec[] = [
  { id: "add-row-before", label: "上方插入行" },
  { id: "add-row-after", label: "下方插入行" },
  { id: "add-column-before", label: "左侧插入列" },
  { id: "add-column-after", label: "右侧插入列" },
  { id: "delete-row", label: "删除行" },
  { id: "delete-column", label: "删除列" },
  { id: "delete-table", label: "删除表格" },
];
