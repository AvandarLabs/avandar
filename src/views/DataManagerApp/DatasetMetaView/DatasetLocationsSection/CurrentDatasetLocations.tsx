import { useMissingLocationCount } from "@/hooks/datasets/useMissingLocationCount/useMissingLocationCount";
import { useOfflineGate } from "@/lib/hooks/browser/useOfflineGate/useOfflineGate";
import { DatasetLocationsSectionBody } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/DatasetLocationsSectionBody";
import { IncompleteDatasetLocations } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/IncompleteDatasetLocations";
import { useDatasetLocationsData } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/useDatasetLocationsData";
import { useFindLocationsLauncher } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/useFindLocationsLauncher";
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
  const { canLaunch, launch } = useFindLocationsLauncher(datasetId);
  const onChangeSettings = () => {
    launch("setup");
  };
  if (locations.status === "hidden") {
    return null;
  }
  if (locations.status === "ready") {
    return (
      <DatasetLocationsSectionBody
        summary={locations.summary}
        missingAddressCount={missingAddressCount}
        canEdit={canLaunch}
        isOnline={isOnline}
        reviewAction={reviewAction}
        onChangeSettings={onChangeSettings}
        onFindMissingLocations={() => {
          launch("confirm");
        }}
      />
    );
  }
  return (
    <IncompleteDatasetLocations
      locations={locations}
      canEdit={canLaunch}
      isOnline={isOnline}
      onChangeSettings={onChangeSettings}
    />
  );
}
