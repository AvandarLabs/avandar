import { NodeSelection } from "@tiptap/pm/state";
import { useEditorState } from "@tiptap/react";
import { useState } from "react";
import { PageMeasure } from "@/views/DataPageView/editor/interactions/PageMeasure";
import { findBlockAtPoint } from "@/views/DataPageView/layout/findBlockAtPoint/findBlockAtPoint";
import { measureHandledBlock } from "@/views/DataPageView/page/BlockHandles/measureHandledBlock";
import type { HandledBlock } from "@/views/DataPageView/page/BlockHandles/measureHandledBlock";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";
import type { Editor } from "@tiptap/react";
import type { PointerEvent } from "react";

/** The blocks that show handles. */
type HandledPositions = {
  /** The one across the page: a block, or a whole row or box. */
  line: number | undefined;

  /** The one inside that, in a column or box. */
  inner: number | undefined;
};

const NO_POSITIONS: HandledPositions = { line: undefined, inner: undefined };

/** What the pointer is at, on one version of the page. */
type HoveredPlace = HandledPositions & { doc: ProseMirrorNode };

/** The block selected as a whole, and the one across the page around it. */
function _getSelectedPositions(editor: Editor): HandledPositions {
  const { selection } = editor.state;
  if (!(selection instanceof NodeSelection) || !selection.node.isBlock) {
    return NO_POSITIONS;
  }
  const { $from, from } = selection;
  return $from.depth === 0
    ? { line: from, inner: undefined }
    : { line: undefined, inner: from };
}

/** What the pointer is at now. The same object when nothing changed. */
function _updateHovered(options: {
  current: HoveredPlace | undefined;
  view: EditorView;
  point: { x: number; y: number };
}): HoveredPlace {
  const { current, view, point } = options;
  const { doc } = view.state;
  const found = findBlockAtPoint({
    page: PageMeasure.measurePage(view),
    point,
    direction: PageMeasure.getPageDirection(view),
  });
  const line = found.line?.position;
  const inner = found.inner?.position;
  return current?.doc === doc &&
    current.line === line &&
    current.inner === inner
    ? current
    : { doc, line, inner };
}

type BlockHandlesTracking = {
  line: HandledBlock | undefined;
  inner: HandledBlock | undefined;
  onPointerMove: (event: PointerEvent) => void;
  onPointerLeave: () => void;
  onHandlesFocusChange: (hasFocus: boolean) => void;
};

/**
 * Tracks which blocks the pointer is at, for `BlockHandles`. Without a pointer
 * it is the selected block. An edit clears it until the pointer moves again,
 * so the handles stay out of the way of typing.
 */
export function useBlockHandles(editor: Editor): BlockHandlesTracking {
  const [hasHandlesFocus, setHasHandlesFocus] = useState(false);
  const [hovered, setHovered] = useState<HoveredPlace | undefined>();
  const { isFocused } = useEditorState({
    editor,
    selector: ({ transactionNumber }) => {
      return { transactionNumber, isFocused: editor.isFocused };
    },
  });
  const { view, state } = editor;
  const selected =
    isFocused || hasHandlesFocus ? _getSelectedPositions(editor) : NO_POSITIONS;
  const { line, inner } = hovered?.doc === state.doc ? hovered : selected;
  const measure = (position: number | undefined) => {
    return position === undefined || editor.isDestroyed
      ? undefined
      : measureHandledBlock({ view, position });
  };
  return {
    line: measure(line),
    inner: measure(inner),
    onPointerMove: ({ clientX, clientY, buttons, pointerType }) => {
      if (buttons === 0 && pointerType === "mouse") {
        const point = { x: clientX, y: clientY };
        setHovered((current) => {
          return _updateHovered({ current, view, point });
        });
      }
    },
    onHandlesFocusChange: setHasHandlesFocus,
    onPointerLeave: () => {
      setHovered(undefined);
    },
  };
}
