import { Stack } from "@mantine/core";
import { MissingLocationsPrompt } from "@/components/locations/MissingLocationsPrompt/MissingLocationsPrompt";
import { CountFailedCallout } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/CountFailedCallout";
import { LocationMatchCountList } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/LocationMatchCountList";
import { LocationSettingsFacts } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/LocationSettingsFacts";
import { MissingAddressColumnsCallout } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/MissingAddressColumnsCallout/MissingAddressColumnsCallout";
import { OfflineReason } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/OfflineReason";
import type { DatasetLocationsSummary } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/createDatasetLocationsSummary/createDatasetLocationsSummary";
import type { ReactNode } from "react";

type Props = {
  summary: DatasetLocationsSummary;
  missingAddressCount: number;
  /** Set while the addresses could not be counted; counts them again. */
  onCountAgain?: () => void;
  /** Whether the person may change the settings and start a run. */
  canEdit: boolean;
  isOnline: boolean;
  onChangeSettings: () => void;
  onFindMissingLocations: () => void;
};

/**
 * The inside of `DatasetLocationsSectionBody`: the missing-column warning,
 * counts, settings, the new-address prompt or why there is no count, and the
 * offline reason.
 */
export function LocationsSectionContent({
  summary,
  missingAddressCount,
  onCountAgain,
  canEdit,
  isOnline,
  onChangeSettings,
  onFindMissingLocations,
}: Readonly<Props>): ReactNode {
  const isBroken = summary.missingAddressColumnCount > 0;
  return (
    <Stack gap="md">
      {isBroken ? (
        <MissingAddressColumnsCallout
          missingColumnCount={summary.missingAddressColumnCount}
          canEdit={canEdit}
          isOnline={isOnline}
          onChangeSettings={onChangeSettings}
        />
      ) : null}
      <LocationMatchCountList matchCounts={summary.matchCounts} />
      <LocationSettingsFacts summary={summary} />
      {isBroken ? null : (
        <MissingLocationsPrompt
          missingAddressCount={missingAddressCount}
          canEdit={canEdit}
          isOnline={isOnline}
          onFindLocations={onFindMissingLocations}
        />
      )}
      {!isBroken && onCountAgain ? (
        <CountFailedCallout onRetry={onCountAgain} />
      ) : null}
      {canEdit && !isOnline ? <OfflineReason /> : null}
    </Stack>
  );
}
