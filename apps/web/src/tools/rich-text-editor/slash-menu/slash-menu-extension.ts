import { Extension, ReactRenderer } from "@tiptap/react";
import { Suggestion, type SuggestionProps } from "@tiptap/suggestion";

import { slashCommands, type CommandSpec } from "../core/commands";
import { slashScopeAllowed } from "../core/slash-scope";
import { slashTriggerAllowed } from "../core/slash-trigger";
import { canRunCommand } from "../editor/execute";
import { applySlashCommand } from "./apply-slash-command";
import { SlashMenu, type SlashMenuHandle } from "./slash-menu";

/**
 * The slash menu's settings: how 图片's interface-shaped row asks the surface that
 * owns the file input to open it.
 */
export interface SlashMenuOptions {
  readonly onImageRequest?: () => void;
}

/**
 * The cap the `/` path adds to the menu it places: 22rem is 352px, about seven of the
 * 44px rows, and `100dvh - 7rem` keeps it under a 400px window. It belongs to the
 * path that places the menu, not to `SlashMenu`: 在上方插入 draws the same component
 * in a popover that already scrolls (`apps/web/src/tools/rich-text-editor/rules.md`).
 */
const MENU_SCROLL_CLASS =
  "max-h-[min(22rem,calc(100dvh_-_7rem))] overflow-y-auto overscroll-contain scroll-py-1 [scrollbar-width:thin] [scrollbar-color:var(--site-dimmed)_transparent]";

/**
 * The slash menu's wiring: `/` at a line start or after whitespace opens the command
 * table, and what is typed after the slash filters it. Two predicates outside this
 * file decide it — `core/slash-trigger.ts`'s prefix rule and `core/slash-scope.ts`'s
 * vertical scope — and the plugin itself is `@tiptap/suggestion`'s, configured rather
 * than reimplemented (`apps/web/src/tools/rich-text-editor/rules.md`).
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
           * The document title — the first top-level heading, not the first top-level
           * node when that node happens to be a heading — may not open the menu:
           * converting it would remove the document's name. The scan only runs for a
           * depth-1 heading, so a heading nested in a quote or a cell is never taken
           * for the title.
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
          // The typed `/query` is the filter, not document content, so it goes before
          // the command runs and the command acts on the empty block.
          editor.chain().focus().deleteRange(range).run();

          // 表格 and 图片 are the two interface-shaped rows: 表格 inserts the default
          // 3 × 3, and 图片 asks this surface to open the file input it owns.
          applySlashCommand(editor, props, requestImagePicker);
        },
        render: () => {
          let component: ReactRenderer<SlashMenuHandle, SlashMenuPropsForRenderer> | null = null;
          let unmount: (() => void) | null = null;

          /**
           * Take the menu down without ending the suggestion session: the plugin's
           * `active` state does not change, so a later matching query mounts the menu
           * again and a typo is recoverable with one backspace.
           */
          const close = () => {
            unmount?.();
            unmount = null;
            component?.destroy();
            component = null;
          };

          /**
           * Bring the menu in line with one suggestion dispatch: draw or update it for
           * a filter with rows, take it down when a resolved filter has no row to draw.
           * Only a resolved empty answer closes the menu — a loading frame is not an
           * empty match, and closing on it would remount the menu on every keystroke.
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
                  // The `/` path owns Tab; 在上方插入 draws the same component without
                  // it and keeps Enter as its apply key.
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
              // Escape is the plugin's: answering it here would double-handle the key.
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
