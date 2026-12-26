import { posToDOMRect } from "@tiptap/core";
import { AllSelection, TextSelection } from "@tiptap/pm/state";
import { useEditorState } from "@tiptap/react";
import { useEffect, useState } from "react";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";

/** Where the selected words are, from the top left of the page's blocks. */
export type SelectionBox = {
  left: number;
  top: number;
  width: number;
  height: number;
};

/** What the text toolbar has to do with, if anything. */
export type TextToolbarTarget =
  /** Some words are selected. */
  | { type: "words"; from: number; to: number }
  /** The caret is in a link. */
  | { type: "link"; from: number; to: number; href: string };

function _getAllSelectionRange(
  doc: ProseMirrorNode,
): { from: number; to: number } | undefined {
  let from: number | undefined;
  let to: number | undefined;
  let hasWords = false;
  let hasProtectedBlock = false;
  doc.descendants((node, pos) => {
    if (node.type.name === "gadget" || node.type.name === "lockedBlock") {
      hasProtectedBlock = true;
    }
    if (node.isTextblock && !node.type.spec.code) {
      from ??= pos + 1;
      to = pos + 1 + node.content.size;
      hasWords ||= node.textContent.trim() !== "";
    }
  });
  return !hasProtectedBlock &&
    hasWords &&
    from !== undefined &&
    to !== undefined
    ? { from, to }
    : undefined;
}

function _getTarget(editor: Editor): TextToolbarTarget | undefined {
  const { selection, doc } = editor.state;
  const { from, to, empty, $from } = selection;
  if (selection instanceof AllSelection) {
    const range = _getAllSelectionRange(doc);
    return range ? { type: "words", ...range } : undefined;
  }
  if (!(selection instanceof TextSelection) || $from.parent.type.spec.code) {
    return undefined;
  }
  if (!empty) {
    const hasWords = doc.textBetween(from, to).trim() !== "";
    return hasWords ? { type: "words", from, to } : undefined;
  }
  const { href } = editor.getAttributes("link");
  return href ? { type: "link", from, to, href } : undefined;
}

/** Whether someone is still selecting, with the pointer or with Shift. */
function useIsSelecting(editor: Editor): boolean {
  const [isSelecting, setIsSelecting] = useState(false);
  useEffect(() => {
    const start = () => {
      setIsSelecting(true);
    };
    const end = () => {
      setIsSelecting(false);
    };
    const onKeyDown = ({ shiftKey, key }: KeyboardEvent) => {
      if (shiftKey && key.startsWith("Arrow")) {
        start();
      }
    };
    const onKeyUp = ({ key }: KeyboardEvent) => {
      if (key === "Shift") {
        end();
      }
    };
    const { dom } = editor.view;
    dom.addEventListener("pointerdown", start);
    dom.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", end);
    return () => {
      dom.removeEventListener("pointerdown", start);
      dom.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", end);
    };
  }, [editor]);
  return isSelecting;
}

/** Measures where some text of the page is now. */
export function measureText(
  options: Readonly<{ editor: Editor; from: number; to: number }>,
): SelectionBox {
  const { editor, from, to } = options;
  const { view } = editor;
  const rect = posToDOMRect(view, from, to);
  const page = view.dom.getBoundingClientRect();
  return {
    left: rect.left - page.left,
    top: rect.top - page.top,
    width: rect.width,
    height: rect.height,
  };
}

/**
 * The selected words or the link at the caret, once someone has finished
 * selecting. Nothing while an input method is composing.
 */
export function useTextSelection(
  editor: Editor,
): TextToolbarTarget | undefined {
  const isSelecting = useIsSelecting(editor);
  const target = useEditorState({
    editor,
    selector: () => {
      return editor.view.composing ? undefined : _getTarget(editor);
    },
  });
  return isSelecting ? undefined : target;
}
