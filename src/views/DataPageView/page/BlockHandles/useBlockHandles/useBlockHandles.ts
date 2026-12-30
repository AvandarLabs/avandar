import { NodeSelection } from "@tiptap/pm/state";
import { useEditorState } from "@tiptap/react";
import { useState } from "react";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";
import type { Editor } from "@tiptap/react";
import type { PointerEvent } from "react";

/** Where to draw a block's handles, from the top of the page's blocks. */
export type HandledBlock = {
  position: number;
  top: number;

  /** The height of its first line, which the handles are centered on. */
  lineHeight: number;
};

/** The block a pointer is level with, on one version of the page. */
type HoveredBlock = { doc: ProseMirrorNode; position: number };

/** The height of the handles beside a block without lines of text. */
const USUAL_LINE_HEIGHT_PX = 26;

function _getElement(options: {
  view: EditorView;
  position: number;
}): HTMLElement | undefined {
  const element = options.view.nodeDOM(options.position);
  return element instanceof HTMLElement ? element : undefined;
}

/** The block at a height on the screen. The gap above a block is its own. */
function _findPositionAt(options: {
  view: EditorView;
  y: number;
}): number | undefined {
  const { view, y } = options;
  const { doc } = view.state;
  const positions: number[] = [];
  doc.forEach((_node, position) => {
    positions.push(position);
  });
  return positions.find((position) => {
    const rect = _getElement({ view, position })?.getBoundingClientRect();
    return rect !== undefined && y <= rect.bottom;
  });
}

function _measure(options: {
  view: EditorView;
  position: number;
}): HandledBlock | undefined {
  const { view, position } = options;
  const element = _getElement(options);
  const node = view.state.doc.nodeAt(position);
  if (!element || !node) {
    return undefined;
  }
  const pageTop = view.dom.getBoundingClientRect().top;
  const line = node.isAtom ? undefined : element;
  const lineHeight = line
    ? parseFloat(getComputedStyle(line).lineHeight)
    : Number.NaN;
  return {
    position,
    top: element.getBoundingClientRect().top - pageTop,
    lineHeight: Number.isNaN(lineHeight) ? USUAL_LINE_HEIGHT_PX : lineHeight,
  };
}

/** A block selected as a whole, when it is directly on the page. */
function _getSelectedPosition(editor: Editor): number | undefined {
  const { selection } = editor.state;
  return selection instanceof NodeSelection && selection.$from.depth === 0
    ? selection.from
    : undefined;
}

function _nextHoveredBlock(options: {
  current: HoveredBlock | undefined;
  doc: Editor["state"]["doc"];
  hoveredPosition: number | undefined;
}): HoveredBlock | undefined {
  const { current, doc, hoveredPosition } = options;
  if (hoveredPosition === undefined) {
    return undefined;
  }
  return current?.doc === doc && current.position === hoveredPosition
    ? current
    : { doc, position: hoveredPosition };
}

/**
 * Tracks which block the pointer is level with, for `BlockHandles`. Without
 * one it is the selected block. An edit clears it until the pointer moves
 * again, so the handles stay out of the way of typing.
 */
export function useBlockHandles(editor: Editor): {
  block: HandledBlock | undefined;
  onPointerMove: (event: PointerEvent) => void;
  onPointerLeave: () => void;
  onHandlesFocusChange: (hasFocus: boolean) => void;
} {
  const [hasHandlesFocus, setHasHandlesFocus] = useState(false);
  const [hovered, setHovered] = useState<HoveredBlock | undefined>();
  const { isFocused } = useEditorState({
    editor,
    selector: ({ transactionNumber }) => {
      return { transactionNumber, isFocused: editor.isFocused };
    },
  });
  const { view, state } = editor;
  const position =
    hovered?.doc === state.doc
      ? hovered.position
      : isFocused || hasHandlesFocus
        ? _getSelectedPosition(editor)
        : undefined;
  return {
    block:
      position === undefined || editor.isDestroyed
        ? undefined
        : _measure({ view, position }),
    onPointerMove: ({ clientY, buttons, pointerType }) => {
      if (buttons === 0 && pointerType === "mouse") {
        const hoveredPosition = _findPositionAt({ view, y: clientY });
        setHovered((current) => {
          return _nextHoveredBlock({
            current,
            doc: state.doc,
            hoveredPosition,
          });
        });
      }
    },
    onHandlesFocusChange: setHasHandlesFocus,
    onPointerLeave: () => {
      setHovered(undefined);
    },
  };
}
