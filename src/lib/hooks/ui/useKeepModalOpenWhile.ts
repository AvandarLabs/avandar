import { modals } from "@mantine/modals";
import { useEffect } from "react";

/**
 * Keeps a modal open while its work runs, by turning off the modal's Escape
 * key and close button, so the outcome of that work is never lost to a closed
 * modal. They work again once the work ends or the caller unmounts. Does
 * nothing without a modal id.
 */
export function useKeepModalOpenWhile(
  isRunning: boolean,
  modalId: string | undefined,
): void {
  useEffect(
    function keepModalOpenWhileRunning() {
      if (modalId === undefined || !isRunning) {
        return undefined;
      }
      modals.updateModal({
        modalId,
        closeOnEscape: false,
        withCloseButton: false,
      });
      return () => {
        modals.updateModal({
          modalId,
          closeOnEscape: true,
          withCloseButton: true,
        });
      };
    },
    [isRunning, modalId],
  );
}
