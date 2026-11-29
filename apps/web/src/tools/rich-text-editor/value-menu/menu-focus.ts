/**
 * Moving the focus through a menu: the Tool's one implementation (#238).
 *
 * Every menu on this page is a list of real buttons with `role="menuitem"` and no
 * Tab trap, so the arrow keys are the pointerless way through the rows. They move
 * the same way everywhere: the arrows step through the enabled rows and wrap at
 * both ends, and the first enabled row takes the focus when the menu appears.
 *
 * The value menus — 块类型, 对齐 and 转换为 — read this through
 * `value-menu/value-menu.tsx`; the block rail's 块操作 and 插入内容 import it here
 * rather than keeping a second copy, because two walks are two places for "which
 * rows are skippable" to drift apart.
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
