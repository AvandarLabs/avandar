import { Trans, useLingui } from "@lingui/react/macro";
import { Loader } from "@mantine/core";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { LocationsRepairNotice } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/LocationsRepairNotice";
import { LocationsUnavailableCallout } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/LocationsUnavailableCallout";
import type { DatasetLocationsData } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/useDatasetLocationsData";
import type { ReactNode } from "react";

type Props = {
  locations: Exclude<DatasetLocationsData, { status: "hidden" | "ready" }>;
  /** Whether the person may change the settings. */
  canEdit: boolean;
  isOnline: boolean;
  onChangeSettings: () => void;
  /** Called before what could not be read is read again. */
  onTryAgain: () => void;
};

/**
 * What `CurrentDatasetLocations` shows for a dataset that was set up while
 * its counts are not known: that they are being read, that a read failed, or
 * that address columns are gone.
 */
export function IncompleteDatasetLocations({
  locations,
  canEdit,
  isOnline,
  onChangeSettings,
  onTryAgain,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <AppViewSection title={<Trans>Locations</Trans>}>
      {locations.status === "unavailable" ? (
        <LocationsUnavailableCallout
          onRetry={() => {
            onTryAgain();
            locations.readAgain();
          }}
        />
      ) : locations.status === "repair" ? (
        <LocationsRepairNotice
          missingColumnCount={locations.missingColumnCount}
          canEdit={canEdit}
          isOnline={isOnline}
          onChangeSettings={onChangeSettings}
        />
      ) : (
        <Loader size="sm" aria-label={t`Loading`} />
      )}
    </AppViewSection>
  );
}
