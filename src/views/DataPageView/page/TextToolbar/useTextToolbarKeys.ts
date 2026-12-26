import { useEffect } from "react";
import type { Editor } from "@tiptap/react";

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
  }>,
): void {
  const { editor, onEnter, onClose } = options;
  useEffect(() => {
    if (!onEnter || !onClose) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      const isEnter = event.altKey && event.key === "F10";
      if (event.isComposing || !(isEnter || event.key === "Escape")) {
        return;
      }
      event.preventDefault();
      // The page's own shortcuts are listeners on the same element.
      event.stopImmediatePropagation();
      if (isEnter) {
        onEnter();
        return;
      }
      onClose();
    };
    const { dom } = editor.view;
    dom.addEventListener("keydown", onKeyDown, { capture: true });
    return () => {
      dom.removeEventListener("keydown", onKeyDown, { capture: true });
    };
  });
}
