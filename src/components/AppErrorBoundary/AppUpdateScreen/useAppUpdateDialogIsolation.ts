import { useLayoutEffect } from "react";
import type { AppUpdateWaitStatus } from "@/lib/offline/AppUpdateWait/AppUpdateWait";

function _markBackgroundInert(dialog: HTMLElement): () => void {
  const portal = Array.from(document.body.children).find((child) => {
    return child.contains(dialog);
  });
  const changed = new Set<HTMLElement>();
  const markInert = (node: Node) => {
    if (node instanceof HTMLElement && node !== portal && !node.inert) {
      node.inert = true;
      changed.add(node);
    }
  };
  const syncBodySiblings = () => {
    Array.from(document.body.children).forEach(markInert);
  };
  syncBodySiblings();
  const observer = new MutationObserver((records) => {
    records.forEach((record) => {
      Array.from(record.addedNodes).forEach(markInert);
    });
  });
  observer.observe(document.body, { childList: true });
  const onFocusIn = (event: FocusEvent) => {
    if (
      !dialog.isConnected ||
      (event.target instanceof Node && dialog.contains(event.target))
    ) {
      return;
    }
    syncBodySiblings();
    dialog.focus({ preventScroll: true });
  };
  document.addEventListener("focusin", onFocusIn, true);
  return () => {
    observer.disconnect();
    document.removeEventListener("focusin", onFocusIn, true);
    changed.forEach((child) => {
      child.inert = false;
    });
    changed.clear();
  };
}

function _suppressDocumentHotkeys(): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Tab") {
      event.stopPropagation();
    }
  };
  document.body.addEventListener("keydown", onKeyDown);
  return () => {
    document.body.removeEventListener("keydown", onKeyDown);
  };
}

/**
 * Keeps focus inside `AppUpdateScreen` and marks mounted background siblings
 * inert while the update dialog is visible.
 */
export function useAppUpdateDialogIsolation(
  options: Readonly<{
    dialogNode: HTMLElement | null;
    status: AppUpdateWaitStatus;
  }>,
): void {
  const { dialogNode, status } = options;
  useLayoutEffect(
    function focusUpdateDialog() {
      if (
        dialogNode !== null &&
        status !== "idle" &&
        !dialogNode.contains(document.activeElement)
      ) {
        dialogNode.focus({ preventScroll: true });
      }
    },
    [dialogNode, status],
  );
  useLayoutEffect(
    function isolateBackgroundAndHotkeys() {
      if (dialogNode === null) {
        return;
      }
      const restore = _markBackgroundInert(dialogNode);
      const unsuppress = _suppressDocumentHotkeys();
      return () => {
        restore();
        unsuppress();
      };
    },
    [dialogNode],
  );
}
