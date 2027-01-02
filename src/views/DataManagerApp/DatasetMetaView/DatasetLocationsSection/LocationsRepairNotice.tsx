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
export function LocationsRepairNotice(props: Readonly<Props>): ReactNode {
  const { canEdit, isOnline } = props;
  return (
    <Stack gap="md">
      <MissingAddressColumnsCallout {...props} />
      {canEdit && !isOnline ? <OfflineReason /> : null}
    </Stack>
  );
}
