import { Box } from "@mantine/core";
import { useRef } from "react";
import { useLocationCount } from "@/hooks/datasets/useMissingLocationCount/useMissingLocationCount";
import { useOfflineGate } from "@/lib/hooks/browser/useOfflineGate/useOfflineGate";
import { DatasetLocationsContent } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsContent";
import { useDatasetLocationsData } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/useDatasetLocationsData";
import { useFindLocationsLauncher } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/useFindLocationsLauncher";
import { useSectionFocus } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/useSectionFocus";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

type Props = {
  datasetId: Dataset.Id;
  reviewAction: ReactNode;
};

/**
 * What `DatasetLocationsSection` shows for one person and dataset: the
 * section's body once everything is known, and otherwise what is missing.
 */
export function CurrentDatasetLocations({
  datasetId,
  reviewAction,
}: Readonly<Props>): ReactNode {
  const locations = useDatasetLocationsData(datasetId);
  const { missingAddressCount, hasFailed, countAgain } =
    useLocationCount(datasetId);
  const isOnline = !useOfflineGate().isBlocked;
  const sectionRef = useRef<HTMLDivElement>(null);
  const { isElementKept, onClickCapture, onFocus, onLaunch, onLaunchFailed } =
    useSectionFocus(sectionRef);
  const { canLaunch, isRunFollowed, launch } = useFindLocationsLauncher({
    datasetId,
    onLaunch,
    onLaunchFailed,
  });
  // "Try again" goes away as it is pressed, and its focus with it.
  const onTryAgain = () => {
    sectionRef.current?.focus();
  };
  const onCountAgain = () => {
    onTryAgain();
    countAgain();
  };
  const isHidden = locations.status === "hidden";
  return isHidden && !isElementKept ? null : (
    <Box
      ref={sectionRef}
      tabIndex={-1}
      // Out of the flow, an empty element adds no gap between its neighbors.
      pos={isHidden ? "absolute" : undefined}
      onClickCapture={onClickCapture}
      onFocus={onFocus}
    >
      <DatasetLocationsContent
        locations={locations}
        // A followed run is already finding these, and saving the settings
        // again would stop it.
        missingAddressCount={isRunFollowed ? 0 : missingAddressCount}
        onCountAgain={hasFailed ? onCountAgain : undefined}
        canEdit={canLaunch}
        isOnline={isOnline}
        reviewAction={reviewAction}
        launch={launch}
        onTryAgain={onTryAgain}
      />
    </Box>
  );
}
