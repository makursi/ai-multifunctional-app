/**
 * Moving the focus through a menu: `firstEnabledRow` is the open-focus rule every
 * menu on this page uses, and `stepMenuFocus` is the arrow walk of a menu whose rows
 * are buttons that can be disabled (`apps/web/src/tools/rich-text-editor/rules.md`).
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
 * Move the focus one row through a menu, wrapping at the ends; a disabled row is not
 * in the list at all, which is what makes the skips right.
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
