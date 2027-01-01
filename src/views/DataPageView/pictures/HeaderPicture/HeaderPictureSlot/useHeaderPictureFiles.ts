import { useCallback, useEffect, useState } from "react";
import { PictureFileClipboard } from "../../PictureFilesExtension/PictureFileClipboard";
import type { DOMAttributes } from "react";

/** Lets an empty cover or logo spot take a picture file that is dropped or pasted on it. */
export function useHeaderPictureFiles({ canAdd, onFile }: {
  canAdd: () => boolean;
  onFile: (file: File) => void;
}): {
  isDropTarget: boolean;
  handlers: Pick<DOMAttributes<HTMLElement>, "onDragOver" | "onDragLeave" | "onDrop" | "onPaste" | "onFocus" | "onBlur">;
} {
  const [isDropTarget, setDropTarget] = useState(false);
  const [focusedSpot, setFocusedSpot] = useState<HTMLElement | null>(null);
  const pasteFile = useCallback((clipboard: DataTransfer | null, document: Document, preventDefault: () => void) => {
    if (!clipboard || PictureFileClipboard.hasHtmlText({ document, clipboard }) || clipboard.getData("text/plain")) {
      return;
    }
    const file = clipboard.files[0];
    if (file && canAdd()) {
      preventDefault();
      onFile(file);
    }
  }, [canAdd, onFile]);
  useEffect(() => {
    if (!focusedSpot) {
      return;
    }
    const document = focusedSpot.ownerDocument;
    const onPaste = (event: ClipboardEvent) => {
      const { target } = event;
      // Firefox can target the enclosing main element while the spot has focus.
      if (
        document.activeElement !== focusedSpot ||
        (target !== document &&
          target !== document.body &&
          target !== focusedSpot.closest("main"))
      ) {
        return;
      }
      pasteFile(event.clipboardData, document, () => event.preventDefault());
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [focusedSpot, pasteFile]);
  return {
    isDropTarget,
    handlers: {
      onDragOver: (event) => {
        if (!Array.from(event.dataTransfer.types).includes("Files")) {
          return;
        }
        event.preventDefault();
        const allowed = canAdd();
        event.dataTransfer.dropEffect = allowed ? "copy" : "none";
        setDropTarget(allowed);
      },
      onDragLeave: () => { setDropTarget(false); },
      onDrop: (event) => {
        setDropTarget(false);
        if (!Array.from(event.dataTransfer.types).includes("Files")) {
          return;
        }
        event.preventDefault();
        const file = event.dataTransfer.files[0];
        if (file && canAdd()) { onFile(file); }
      },
      onFocus: (event) => {
        const spot = event.currentTarget.querySelector<HTMLElement>("[data-picture-spot]");
        if (spot === event.target) {
          setFocusedSpot(spot);
        }
      },
      onBlur: () => { setFocusedSpot(null); },
      onPaste: (event) => {
        if (!event.currentTarget.querySelector("[data-picture-spot]")?.contains(event.currentTarget.ownerDocument.activeElement)) {
          return;
        }
        pasteFile(event.clipboardData, event.currentTarget.ownerDocument, () => event.preventDefault());
      },
    },
  };
}
