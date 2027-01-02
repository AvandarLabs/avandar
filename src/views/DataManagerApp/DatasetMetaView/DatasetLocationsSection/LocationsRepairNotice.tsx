import { Stack } from "@mantine/core";
import { MissingAddressColumnsCallout } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/MissingAddressColumnsCallout/MissingAddressColumnsCallout";
import { OfflineReason } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/OfflineReason";
import type { ReactNode } from "react";

type Props = {
  missingColumnCount: number;
  canEdit: boolean;
  isOnline: boolean;
  onChangeSettings: () => void;
};

/**
 * What `CurrentDatasetLocations` shows when address columns are gone and the
 * found locations are not known: the warning and its fix, without any counts.
 */
export function LocationsRepairNotice({
  missingColumnCount,
  canEdit,
  isOnline,
  onChangeSettings,
}: Readonly<Props>): ReactNode {
  return (
    <Stack gap="md">
      <MissingAddressColumnsCallout
        missingColumnCount={missingColumnCount}
        canEdit={canEdit}
        isOnline={isOnline}
        onChangeSettings={onChangeSettings}
      />
      {canEdit && !isOnline ? <OfflineReason /> : null}
    </Stack>
  );
}
