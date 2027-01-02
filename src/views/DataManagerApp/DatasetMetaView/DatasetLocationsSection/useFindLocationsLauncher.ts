import { useRef } from "react";
import { isDesktopHost } from "$/platform/waitForPlatform/waitForPlatform";
import { useCanEditDataset } from "@/hooks/datasets/useCanEditDataset/useCanEditDataset";
import { useOfflineGate } from "@/lib/hooks/browser/useOfflineGate/useOfflineGate";
import { useOpenFindLocations } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/FindLocationsMenuItem/useOpenFindLocations";
import { useStartedLocationsRun } from "@/views/DataManagerApp/FindLocationsModal/StartedLocationsRunStore/useStartedLocationsRun";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { FindLocationsInitialStep } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/**
 * Gets what opens Find locations from `CurrentDatasetLocations`, and whether
 * this person gets the buttons for it. That takes the right to edit the
 * dataset, and never holds in the desktop app, which cannot find locations
 * yet.
 *
 * Opening sends no address. The dataset page follows the run only once the
 * window reports that one started. A press while the window still loads does
 * nothing, since each would open a window of its own.
 */
export function useFindLocationsLauncher(
  options: Readonly<{
    datasetId: Dataset.Id;
    /** Called just before a press starts to open the window. */
    onLaunch?: () => void;
    /** Called when the window could not be opened after that. */
    onLaunchFailed?: () => void;
  }>,
): {
  canLaunch: boolean;
  /** Whether the page follows a run whose locations it does not show yet. */
  isRunFollowed: boolean;
  launch: (initialStep: FindLocationsInitialStep) => void;
} {
  const { datasetId, onLaunch, onLaunchFailed } = options;
  const { canEdit, isLoading } = useCanEditDataset(datasetId);
  const { guard, isBlocked } = useOfflineGate();
  const openFindLocations = useOpenFindLocations();
  const { jobId, onRunStarted } = useStartedLocationsRun(datasetId);
  const canLaunch = canEdit && !isLoading && !isDesktopHost();
  const isOpeningRef = useRef(false);
  return {
    canLaunch,
    isRunFollowed: jobId !== undefined,
    launch: guard((initialStep: FindLocationsInitialStep) => {
      // Asked again here, because the app can learn that it runs on the
      // desktop after the buttons were drawn.
      const canOpen = canLaunch && !isBlocked && !isDesktopHost();
      if (!canOpen || isOpeningRef.current) {
        return;
      }
      isOpeningRef.current = true;
      onLaunch?.();
      void openFindLocations({
        datasetId,
        initialStep,
        onRunStarted,
        onOpenFailed: onLaunchFailed,
      }).finally(() => {
        isOpeningRef.current = false;
      });
    }),
  };
}
