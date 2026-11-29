/**
 * Moving the focus through a menu: the Tool's shared pieces (#238).
 *
 * Two rules live here, and they do not have the same reach.
 *
 * `firstEnabledRow` is the open-focus rule every menu on this page uses: 块类型,
 * 对齐 and 转换为 get it through `value-menu/value-menu.tsx`, and the rail's 块操作
 * and 插入内容 call it themselves (`block-handle/block-handle.tsx`), because their
 * rows are buttons that the surface opens rather than the value-menu component.
 *
 * `stepMenuFocus` is the arrow walk of a menu whose rows are buttons that can be
 * disabled: the three value menus and 块操作. It steps through the **enabled** rows,
 * which is what makes 上移 on the first block and 下移 on the last skippable at the
 * two ends of the block menu.
 *
 * 插入内容's arrows are deliberately *not* this walk. Its rows come from a filtered
 * list, and the slash menu keeps an index into that list (`slash-menu/slash-menu.tsx`
 * `selected`), clamped when a query shrinks it; Enter applies the row at that index.
 * "Which row did the filter leave under the index" is a different question from
 * "which enabled row is next", so the slash menu reads only `firstEnabledRow` from
 * here and keeps its own walk — sharing `stepMenuFocus` would be a second, DOM-driven
 * answer to a question that list already answers by index.
 */

/** Focus the menu's first row that can be pressed, for the keyboard that opened it. */
export function firstEnabledRow(menu: HTMLElement): void {
  menu.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus();
}

/** The enabled rows of one menu, in the order they are drawn. */
function enabledMenuItems(menu: HTMLElement): HTMLElement[] {
  return [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)')];
}

/**
 * Move the focus one row through a menu, wrapping at the ends.
 *
 * A row that is disabled is not in the list at all, which is what makes the skips
 * right at the two ends of the block menu: 上移 on the first block and 下移 on the
 * last are both skipped rather than landed on.
 */
export function stepMenuFocus(menu: HTMLElement, direction: 1 | -1): void {
  const items = enabledMenuItems(menu);
  if (items.length === 0) return;

  const active = document.activeElement;
  const index = active instanceof HTMLElement ? items.indexOf(active) : -1;
  const next =
    index < 0
      ? direction === 1
        ? 0
        : items.length - 1
      : (index + direction + items.length) % items.length;

  items[next]?.focus();
}
