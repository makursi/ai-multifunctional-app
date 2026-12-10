import { Extension, ReactRenderer } from "@tiptap/react";
import { Suggestion, type SuggestionProps } from "@tiptap/suggestion";

import { slashCommands, type CommandSpec } from "../core/commands";
import { slashScopeAllowed } from "../core/slash-scope";
import { slashTriggerAllowed } from "../core/slash-trigger";
import { canRunCommand } from "../editor/execute";
import { applySlashCommand } from "./apply-slash-command";
import { SlashMenu, type SlashMenuHandle } from "./slash-menu";

/**
 * The slash menu's settings.
 *
 * 图片 is a command-table row with no chain behind it (#216): applying it must
 * insert an image, but the file input is the pinned toolbar's, not this menu's. So
 * the option is how the menu asks the surface that owns the input to open it — the
 * same seam the link's `Mod-K` uses, and the reason `runCommand` answers `false` for
 * an interface-shaped command rather than pretending it ran.
 */
export interface SlashMenuOptions {
  readonly onImageRequest?: () => void;
}

/**
 * The cap the `/` path adds to the menu it places (#258).
 *
 * 22rem is 352px at this site's 16px root — about seven of the menu's 44px rows.
 * The reference template's 384px holds exactly eight of ours, and the smaller
 * number is taken because our rows are 37% taller. `100dvh - 7rem` is the viewport
 * guard: 352px must not be taller than a 400px window.
 *
 * **It belongs to the path that places the menu, not to `SlashMenu`.** 在上方插入
 * draws the same component in a popover whose height is Radix's
 * `--radix-popper-available-height`, and it already scrolls; a cap inside the shared
 * component would put a second scroller inside that one. So the class travels in a
 * prop and the popover passes none.
 *
 * The bar is visible and thin, as the menu that hides 插入 is the complaint itself:
 * at 224px wide a classic 15px bar takes 7% of the box. Its track is transparent
 * and its thumb is `--site-dimmed` — the muted tone the site already uses for
 * secondary chrome — rather than the hairline, because a bar in the border tone is
 * the invisibility being fixed. No value is invented: both are the site's tokens.
 *
 * `scroll-py-1` is the padding an inner scroll wants for anything the browser
 * scrolls itself (focus). Our own reveal is arithmetic, and it is whole-pixel
 * (`core/menu-scroll.ts`): `scrollIntoView` would leave a fraction and walk the
 * page.
 */
const MENU_SCROLL_CLASS =
  "max-h-[min(22rem,calc(100dvh_-_7rem))] overflow-y-auto overscroll-contain scroll-py-1 [scrollbar-width:thin] [scrollbar-color:var(--site-dimmed)_transparent]";

/**
 * The slash menu's wiring: `/` at a line start, or immediately after whitespace,
 * opens the command table, and what is typed after the slash filters it.
 *
 * The plugin is `@tiptap/suggestion`'s, configured rather than reimplemented: it
 * matches the `/` in the text before the caret, keeps the menu anchored to the caret
 * (`clientRect`, recomputed on scroll and resize), and forwards the keys. Escape is
 * the plugin's own — it closes the menu and consumes the key — so the menu component
 * only answers the arrow keys, Enter and — on this path — Tab. Tab is the `/`
 * gesture's second apply key (#300); `tabsToApply` is passed only by the renderer
 * below, because 在上方插入 draws the same component and #298's Out of Scope keeps
 * that entry unchanged.
 *
 * The typing is not eaten: a space after the query ends the match, so `/标题 ` is a
 * slash, a word and a space rather than a command nobody can see.
 *
 * A query that matches no row closes the menu (#296): the render callbacks take it
 * down instead of drawing an empty box, while the suggestion session itself stays
 * active. A resolved empty match includes the rows this caret's block cannot take
 * (#299) — `/列表` in a heading matches three rows and offers none — so the same
 * close serves both. A later query that matches — the typo backspaced away — mounts
 * the same menu again without the slash being retyped, and a space or Escape ends
 * the session, which is why the two exits still leave `/query` as text.
 *
 * Two rules decide the menu, and each is one predicate outside this file. The prefix
 * rule is `core/slash-trigger.ts`'s: `startOfLine: false` and `allowedPrefixes: null`
 * switch off the library's rule, whose `[' ']` default anchors on a text node's
 * start rather than the paragraph's line start (a slash typed after a mark boundary
 * mid-line would open the menu) and knows only the ASCII space (a full-width space
 * would not). The vertical scope is `core/slash-scope.ts`'s (#299): a paragraph or
 * a heading at any depth opens the menu, except the document title and a code block.
 * The title is the first top-level heading — the same rule `core/document.ts`'s
 * `documentTitle` reads — so a document whose first block is a paragraph still has
 * one; `allow` computes that fact from the document and holds no copy of either
 * predicate.
 *
 * The rows are then filtered once more, by `editor/execute.ts`'s `canRunCommand`:
 * only the commands whose chain can act at this caret are offered, so a heading in
 * a list item's first paragraph is absent rather than deleting the typed `/query`
 * and writing nothing. The three list rows on a heading are the one decision rather
 * than a chain answer (#298), and `CAN_RUN` states it. The filter runs after the
 * table's own predicates, so the table's order and the two-group partition survive
 * it.
 */
export const SlashMenuExtension = Extension.create<SlashMenuOptions>({
  name: "slashMenu",

  addOptions() {
    return {};
  },

  addProseMirrorPlugins() {
    const requestImagePicker = this.options.onImageRequest;

    return [
      Suggestion<CommandSpec, CommandSpec>({
        editor: this.editor,
        char: "/",
        startOfLine: false,
        allowedPrefixes: null,
        items: ({ editor, query }) =>
          slashCommands(query).filter((command) => canRunCommand(editor, command.id)),
        allow: ({ state, range }) => {
          const $from = state.doc.resolve(range.from);
          const blockType = $from.parent.type.name;

          /*
           * Which block may open the menu at all — the vertical scope (#299).
           *
           * The document title is the first top-level heading, not the first
           * top-level node when that node happens to be a heading: `documentTitle`
           * (`core/document.ts`) reads the title that way, and a document whose
           * first block is a paragraph therefore still has one. Converting that
           * heading would remove the document's name — the export falls back to
           * 文档/无标题 — which is the harm the exclusion exists to prevent.
           *
           * The scan compares `$from.index(0)` with the top-level children before
           * that ancestor, and it only runs for a depth-1 heading, so a heading
           * nested in a quote or a cell can never be taken for the title.
           */
          let isDocumentTitle = false;
          if (blockType === "heading" && $from.depth === 1) {
            const index = $from.index(0);
            let earlierHeading = false;

            for (let child = 0; child < index; child += 1) {
              if (state.doc.child(child).type.name === "heading") {
                earlierHeading = true;
                break;
              }
            }

            isDocumentTitle = !earlierHeading;
          }

          if (!slashScopeAllowed({ blockType, depth: $from.depth, isDocumentTitle })) {
            return false;
          }

          // `range.from` is the position of the trigger, so the node before it is
          // the character the prefix rule is about. A text node contributes its last
          // character; the block's start (no node there) and a leaf such as a hard
          // break contribute nothing, which is a line start.
          return slashTriggerAllowed($from.nodeBefore?.text?.slice(-1) ?? "");
        },
        command: ({ editor, range, props }) => {
          // The typed `/query` is not document content: it is the filter, so it
          // goes before the command runs and the command acts on the empty block.
          editor.chain().focus().deleteRange(range).run();

          /*
           * The rows are applied by `applySlashCommand`, which is the same
           * function 在上方插入 calls (#236). 表格 and 图片 are the two
           * interface-shaped rows: 表格 has no second step and inserts the
           * documented default (`TABLE_DEFAULT_SIZE`, 3 × 3), while 图片 runs no
           * chain and asks this surface to open the file input it owns. 链接 has
           * no such branch: it is not a slash command at all.
           */
          applySlashCommand(editor, props, requestImagePicker);
        },
        render: () => {
          let component: ReactRenderer<SlashMenuHandle, SlashMenuPropsForRenderer> | null = null;
          let unmount: (() => void) | null = null;

          /**
           * Take the menu down without ending the suggestion session: the plugin's
           * `active` state, which decides whether the slash and the query are a
           * trigger at all, does not change here. A later matching query mounts the
           * menu again, which is what makes a typo recoverable with one backspace.
           */
          const close = () => {
            unmount?.();
            unmount = null;
            component?.destroy();
            component = null;
          };

          /**
           * Bring the menu in line with one suggestion dispatch: draw or update it
           * for a filter with rows, take it down when a resolved filter has no row
           * to draw — either the query matches nothing, or every matching row is
           * one this caret's block cannot take (#299).
           *
           * The plugin dispatches an empty item list while it loads. On the way in,
           * `onStart` and the `onUpdate` its start transition dispatches before the
           * fetch both carry `initialItems` (empty) and `loading: true`; every
           * filtering keystroke dispatches one more such update before its answer.
           * The fetched answer is the later `onUpdate` that carries the rows. A
           * loading frame is not an empty match — closing on it would unmount and
           * remount the menu on every keystroke — so only a resolved empty answer
           * closes the menu (#296).
           */
          const sync = (props: SuggestionProps<CommandSpec, CommandSpec>) => {
            if (props.items.length === 0) {
              if (!props.loading) close();
              return;
            }

            if (component === null) {
              component = new ReactRenderer(SlashMenu, {
                editor: props.editor,
                props: {
                  className: MENU_SCROLL_CLASS,
                  command: props.command,
                  items: props.items,
                  // The `/` path owns Tab (#300); the popover 在上方插入 opens
                  // draws the same component without it, because that entry is
                  // outside #298's scope and keeps Enter as its apply key.
                  tabsToApply: true,
                },
              });
              // `mount` is the plugin's own positioning: it appends the element to
              // the body, turns the caret's rectangle into coordinates and keeps them
              // right while the page scrolls or resizes.
              unmount = props.mount(component.element);
              return;
            }

            component.updateProps({ command: props.command, items: props.items });
          };

          return {
            onStart: sync,
            onUpdate: sync,
            onExit: close,
            onKeyDown: (props) => {
              // Escape is the plugin's: it calls this handler and then closes the
              // menu itself, so answering it here would double-handle the key.
              if (props.event.key === "Escape") return false;

              return component?.ref?.onKeyDown(props) ?? false;
            },
          };
        },
      }),
    ];
  },
});

/** The subset of the plugin's props the menu is drawn from. */
type SlashMenuPropsForRenderer = {
  className?: string;
  command: (item: CommandSpec) => void;
  items: readonly CommandSpec[];
  tabsToApply?: boolean;
};
