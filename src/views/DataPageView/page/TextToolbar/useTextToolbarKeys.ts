import { useEffect } from "react";
import type { Editor } from "@tiptap/react";

function _createToolbarKeyHandler(options: {
  onEnter: (() => void) | undefined;
  onClose: (() => void) | undefined;
  onLink: (() => void) | undefined;
}): (event: KeyboardEvent) => void {
  const { onEnter, onClose, onLink } = options;
  return (event) => {
    const isLink =
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === "k" &&
      onLink;
    const isEnter = event.altKey && event.key === "F10" && onEnter;
    if (event.isComposing) {
      return;
    }
    if (isLink) {
      event.preventDefault();
      event.stopImmediatePropagation();
      onLink();
      return;
    }
    if (!(isEnter || (event.key === "Escape" && onClose))) {
      return;
    }
    event.preventDefault();
    // The page's own shortcuts are listeners on the same element.
    event.stopImmediatePropagation();
    if (isEnter) {
      onEnter?.();
      return;
    }
    onClose?.();
  };
}

/**
 * The keys that reach the text toolbar while the page has the focus: Alt+F10
 * goes into it, and Escape closes it before it does anything else.
 */
export function useTextToolbarKeys(
  options: Readonly<{
    editor: Editor;

    /** Both undefined while the toolbar is closed. */
    onEnter: (() => void) | undefined;
    onClose: (() => void) | undefined;
    onLink: (() => void) | undefined;
  }>,
): void {
  const { editor, onEnter, onClose, onLink } = options;
  useEffect(function attachToolbarKeyHandler() {
    if (!(onEnter && onClose) && !onLink) {
      return undefined;
    }
    const onKeyDown = _createToolbarKeyHandler({ onEnter, onClose, onLink });
    const { dom } = editor.view;
    dom.addEventListener("keydown", onKeyDown, { capture: true });
    return () => {
      dom.removeEventListener("keydown", onKeyDown, { capture: true });
    };
  });
}
