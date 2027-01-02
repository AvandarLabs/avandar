import { Box } from "@mantine/core";
import { useRef } from "react";
import { useMissingLocationCount } from "@/hooks/datasets/useMissingLocationCount/useMissingLocationCount";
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
  const { missingAddressCount } = useMissingLocationCount(datasetId);
  const isOnline = !useOfflineGate().isBlocked;
  const sectionRef = useRef<HTMLDivElement>(null);
  const { isElementKept, onFocus, onLaunch, onLaunchFailed } =
    useSectionFocus(sectionRef);
  const { canLaunch, launch } = useFindLocationsLauncher({
    datasetId,
    onLaunch,
    onLaunchFailed,
  });
  const isHidden = locations.status === "hidden";
  return isHidden && !isElementKept ? null : (
    <Box
      ref={sectionRef}
      tabIndex={-1}
      // Out of the flow, an empty element adds no gap between its neighbors.
      pos={isHidden ? "absolute" : undefined}
      onFocus={onFocus}
    >
      <DatasetLocationsContent
        locations={locations}
        missingAddressCount={missingAddressCount}
        canEdit={canLaunch}
        isOnline={isOnline}
        reviewAction={reviewAction}
        launch={launch}
        // "Try again" goes away as it is pressed, and its focus with it.
        onTryAgain={() => {
          sectionRef.current?.focus();
        }}
      />
    </Box>
  );
}
