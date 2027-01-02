import { DatasetLocationsSectionBody } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/DatasetLocationsSectionBody";
import { IncompleteDatasetLocations } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/IncompleteDatasetLocations";
import type { DatasetLocationsData } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/useDatasetLocationsData";
import type { FindLocationsInitialStep } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { ReactNode } from "react";

type Props = {
  locations: DatasetLocationsData;
  missingAddressCount: number;
  /** Set while the addresses could not be counted; counts them again. */
  onCountAgain?: () => void;
  /** Whether the person may change the settings and start a run. */
  canEdit: boolean;
  isOnline: boolean;
  reviewAction: ReactNode;
  /** Opens Find locations at the given page. */
  launch: (initialStep: FindLocationsInitialStep) => void;
  /** Called before what could not be read is read again. */
  onTryAgain: () => void;
};

/**
 * What `CurrentDatasetLocations` shows inside its element: the section's body
 * once everything is known, and otherwise what is missing, if anything is.
 */
export function DatasetLocationsContent({
  locations,
  missingAddressCount,
  onCountAgain,
  canEdit,
  isOnline,
  reviewAction,
  launch,
  onTryAgain,
}: Readonly<Props>): ReactNode {
  const onChangeSettings = () => {
    launch("setup");
  };
  return locations.status === "hidden" ? null : locations.status === "ready" ? (
    <DatasetLocationsSectionBody
      summary={locations.summary}
      missingAddressCount={missingAddressCount}
      onCountAgain={onCountAgain}
      canEdit={canEdit}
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
      canEdit={canEdit}
      isOnline={isOnline}
      onChangeSettings={onChangeSettings}
      onTryAgain={onTryAgain}
    />
  );
}
