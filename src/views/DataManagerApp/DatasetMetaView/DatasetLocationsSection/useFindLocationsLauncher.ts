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
 * window reports that one started.
 */
export function useFindLocationsLauncher(datasetId: Dataset.Id): {
  canLaunch: boolean;
  launch: (initialStep: FindLocationsInitialStep) => void;
} {
  const { canEdit, isLoading } = useCanEditDataset(datasetId);
  const { guard, isBlocked } = useOfflineGate();
  const openFindLocations = useOpenFindLocations();
  const { onRunStarted } = useStartedLocationsRun(datasetId);
  const canLaunch = canEdit && !isLoading && !isDesktopHost();
  return {
    canLaunch,
    launch: guard((initialStep: FindLocationsInitialStep) => {
      // Asked again here, because the app can learn that it runs on the
      // desktop after the buttons were drawn.
      if (canLaunch && !isBlocked && !isDesktopHost()) {
        void openFindLocations({ datasetId, initialStep, onRunStarted });
      }
    }),
  };
}
