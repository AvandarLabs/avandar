import { useCallback, useEffect, useState } from "react";
import { PictureFileClipboard } from "../../PictureFilesExtension/PictureFileClipboard";
import type {
  ClipboardEvent as ReactClipboardEvent,
  DOMAttributes,
} from "react";

function useFocusedPicturePaste(options: {
  focusedSpot: HTMLElement | undefined;
  pasteFile: (
    clipboard: DataTransfer | undefined,
    document: Document,
    preventDefault: () => void,
  ) => void;
}): void {
  const { focusedSpot, pasteFile } = options;
  useEffect(
    function listenForFocusedPicturePaste() {
      if (!focusedSpot) {
        return;
      }
      const document = focusedSpot.ownerDocument;
      const onPaste = (event: ClipboardEvent) => {
        const { target } = event;
        // Firefox can target the enclosing main element even with spot focus.
        if (
          document.activeElement !== focusedSpot ||
          (target !== document &&
            target !== document.body &&
            target !== focusedSpot.closest("main"))
        ) {
          return;
        }
        pasteFile(event.clipboardData ?? undefined, document, () => {
          return event.preventDefault();
        });
      };
      document.addEventListener("paste", onPaste);
      return () => {
        return document.removeEventListener("paste", onPaste);
      };
    },
    [focusedSpot, pasteFile],
  );
}

function _pictureDragHandlers(options: {
  canAdd: () => boolean;
  onFile: (file: File) => void;
  setDropTarget: (value: boolean) => void;
}): Pick<DOMAttributes<HTMLElement>, "onDragOver" | "onDragLeave" | "onDrop"> {
  const { canAdd, onFile, setDropTarget } = options;
  return {
    onDragOver: (event) => {
      if (!Array.from(event.dataTransfer.types).includes("Files")) {
        return;
      }
      event.preventDefault();
      const allowed = canAdd();
      event.dataTransfer.dropEffect = allowed ? "copy" : "none";
      setDropTarget(allowed);
    },
    onDragLeave: () => {
      setDropTarget(false);
    },
    onDrop: (event) => {
      setDropTarget(false);
      if (!Array.from(event.dataTransfer.types).includes("Files")) {
        return;
      }
      event.preventDefault();
      const file = event.dataTransfer.files[0];
      if (file && canAdd()) {
        onFile(file);
      }
    },
  };
}

function usePastePictureFile({
  canAdd,
  onFile,
}: {
  canAdd: () => boolean;
  onFile: (file: File) => void;
}): (
  clipboard: DataTransfer | undefined,
  document: Document,
  preventDefault: () => void,
) => void {
  return useCallback(
    (
      clipboard: DataTransfer | undefined,
      document: Document,
      preventDefault: () => void,
    ) => {
      if (
        !clipboard ||
        PictureFileClipboard.hasHtmlText({ document, clipboard })
      ) {
        return;
      }
      const file = clipboard.files[0];
      if (file && canAdd()) {
        preventDefault();
        onFile(file);
      }
    },
    [canAdd, onFile],
  );
}

function _pasteAtFocusedSpot({
  event,
  pasteFile,
}: {
  event: ReactClipboardEvent<HTMLElement>;
  pasteFile: ReturnType<typeof usePastePictureFile>;
}): void {
  if (
    !event.currentTarget
      .querySelector("[data-picture-spot]")
      ?.contains(event.currentTarget.ownerDocument.activeElement)
  ) {
    return;
  }
  pasteFile(event.clipboardData, event.currentTarget.ownerDocument, () => {
    return event.preventDefault();
  });
}

/** Handles a picture file dropped or pasted on an empty cover or logo. */
export function useHeaderPictureFiles({
  canAdd,
  onFile,
}: {
  canAdd: () => boolean;
  onFile: (file: File) => void;
}): {
  isDropTarget: boolean;
  handlers: Pick<
    DOMAttributes<HTMLElement>,
    "onDragOver" | "onDragLeave" | "onDrop" | "onPaste" | "onFocus" | "onBlur"
  >;
} {
  const [isDropTarget, setDropTarget] = useState(false);
  const [focusedSpot, setFocusedSpot] = useState<HTMLElement>();
  const pasteFile = usePastePictureFile({ canAdd, onFile });
  useFocusedPicturePaste({ focusedSpot, pasteFile });
  return {
    isDropTarget,
    handlers: {
      ..._pictureDragHandlers({ canAdd, onFile, setDropTarget }),
      onFocus: (event) => {
        const spot = event.currentTarget.querySelector<HTMLElement>(
          "[data-picture-spot]",
        );
        if (spot === event.target) {
          setFocusedSpot(spot);
        }
      },
      onBlur: () => {
        setFocusedSpot(undefined);
      },
      onPaste: (event) => {
        _pasteAtFocusedSpot({ event, pasteFile });
      },
    },
  };
}
