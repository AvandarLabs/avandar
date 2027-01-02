import { useRef } from "react";
import { useMissingLocationCount } from "@/hooks/datasets/useMissingLocationCount/useMissingLocationCount";
import { useOfflineGate } from "@/lib/hooks/browser/useOfflineGate/useOfflineGate";
import { DatasetLocationsSectionBody } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/DatasetLocationsSectionBody";
import { IncompleteDatasetLocations } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/IncompleteDatasetLocations";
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
  const { isElementKept, onFocus, onLaunch } = useSectionFocus(sectionRef);
  const { canLaunch, launch } = useFindLocationsLauncher(datasetId, onLaunch);
  const onChangeSettings = () => {
    launch("setup");
  };
  if (locations.status === "hidden" && !isElementKept) {
    return null;
  }
  return (
    <div ref={sectionRef} tabIndex={-1} onFocus={onFocus}>
      {locations.status === "hidden" ? null : locations.status === "ready" ? (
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
      ) : (
        <IncompleteDatasetLocations
          locations={locations}
          canEdit={canLaunch}
          isOnline={isOnline}
          onChangeSettings={onChangeSettings}
          // "Try again" goes away as it is pressed, and its focus with it.
          onTryAgain={() => {
            sectionRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}
