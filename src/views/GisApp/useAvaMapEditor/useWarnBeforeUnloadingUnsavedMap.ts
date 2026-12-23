import { useEffect } from "react";
import type { MapSaveStatus } from "@/views/GisApp/useAvaMapEditor/useAvaMapEditor";

/**
 * Asks the browser to confirm before the page unloads while a change is not
 * saved yet. The unmount flush cannot finish once the page is gone, so an
 * unsaved, in-flight, or failed save would otherwise be lost without a word.
 * A user who cannot edit the map has nothing a save could keep, so they are
 * never asked.
 */
export function useWarnBeforeUnloadingUnsavedMap(
  saveStatus: Readonly<MapSaveStatus>,
): void {
  const hasUnsavedChanges =
    saveStatus.saveState !== "saved" &&
    saveStatus.failureReason !== "permission";
  useEffect(
    function registerUnsavedMapUnloadWarning() {
      if (!hasUnsavedChanges) {
        return;
      }
      const handler = (event: BeforeUnloadEvent) => {
        // Browsers ignore custom text, so preventDefault plus an empty
        // returnValue is what shows the native leave-page prompt.
        event.preventDefault();
        event.returnValue = "";
      };
      window.addEventListener("beforeunload", handler);
      return () => {
        window.removeEventListener("beforeunload", handler);
      };
    },
    [hasUnsavedChanges],
  );
}
