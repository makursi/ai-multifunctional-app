"use client";

import { NodeSelection } from "@tiptap/pm/state";
import { useEditorState, type Editor } from "@tiptap/react";

import { DEFAULT_IMAGE_WIDTH } from "../../core/image";

/**
 * The image the visitor has selected, as the image panel needs it.
 *
 * A selected image is a `NodeSelection`, because an image is an atom and a text selection can never
 * cover one alone; the panel acts on that node. `pos` is the node's position at the moment of the read,
 * so a control acts on the image the visitor is looking at.
 */
export interface SelectedImage {
  /** The current alt text, or an empty string when the document says nothing. */
  readonly alt: string;
  /** The node's position, for the command the panel runs. */
  readonly pos: number;
  /** The `data:` URL the node holds; the replacement's usage is measured against it. */
  readonly src: string;
  /** The share of the measure the node draws at, as a percentage. */
  readonly width: number;
}

export function useSelectedImage(editor: Editor): SelectedImage | null {
  return useEditorState({
    editor,
    selector: ({ editor: current }): SelectedImage | null => {
      const { selection } = current.state;

      if (!(selection instanceof NodeSelection) || selection.node.type.name !== "image") {
        return null;
      }

      const { attrs } = selection.node;

      return {
        alt: typeof attrs.alt === "string" ? attrs.alt : "",
        pos: selection.from,
        src: typeof attrs.src === "string" ? attrs.src : "",
        // The node's width is a number by the time it is in the document — its own
        // `parseHTML` and its default see to that — but a hand-edited draft is read
        // through the same guard as the alt, so a string there cannot make the
        // presets all read as unpressed.
        width: typeof attrs.width === "number" ? attrs.width : DEFAULT_IMAGE_WIDTH,
      };
    },
  });
}
