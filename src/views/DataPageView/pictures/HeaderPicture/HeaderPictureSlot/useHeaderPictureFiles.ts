import { useState } from "react";
import { PictureFileClipboard } from "../../PictureFilesExtension/PictureFileClipboard";
import type { DOMAttributes } from "react";

/** Lets an empty cover or logo spot take a picture file that is dropped or pasted on it. */
export function useHeaderPictureFiles({ canAdd, onFile }: {
  canAdd: () => boolean;
  onFile: (file: File) => void;
}): {
  isDropTarget: boolean;
  handlers: Pick<DOMAttributes<HTMLElement>, "onDragOver" | "onDragLeave" | "onDrop" | "onPaste">;
} {
  const [isDropTarget, setDropTarget] = useState(false);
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
      onPaste: (event) => {
        if (!event.currentTarget.querySelector("[data-picture-spot]")?.contains(event.currentTarget.ownerDocument.activeElement)) {
          return;
        }
        if (PictureFileClipboard.hasHtmlText({ document: event.currentTarget.ownerDocument, clipboard: event.clipboardData }) || event.clipboardData.getData("text/plain")) {
          return;
        }
        const file = event.clipboardData.files[0];
        if (file && canAdd()) {
          event.preventDefault();
          onFile(file);
        }
      },
    },
  };
}
