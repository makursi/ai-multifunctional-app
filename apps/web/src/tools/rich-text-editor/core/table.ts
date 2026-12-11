/**
 * The table's rules that need no browser: the one size an insert uses and the
 * seven words its contextual menu carries
 * (`apps/web/src/tools/rich-text-editor/rules.md`).
 *
 * The ids are the keys of `editor/execute.ts`'s table executor map, so a row
 * cannot exist without an action.
 */

export interface TableSize {
  readonly columns: number;
  readonly rows: number;
}

/**
 * The size every table insert uses: 3 × 3, with the first row a header row.
 */
export const TABLE_DEFAULT_SIZE: TableSize = { columns: 3, rows: 3 };

/** The contextual menu's accessible name, so a screen reader does not read "a menu". */
export const TABLE_MENU_LABEL = "表格操作";

/**
 * What the contextual menu's seven rows are and what they are called.
 *
 * The ids are the executor map's keys, so a menu row with no action is a `tsc`
 * error. 删除表格 comes last: it ends the table's existence rather than its shape.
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
