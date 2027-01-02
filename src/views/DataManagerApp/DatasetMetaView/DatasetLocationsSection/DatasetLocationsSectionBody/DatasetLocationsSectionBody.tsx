import { Plural, Trans } from "@lingui/react/macro";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { LocationsSectionActions } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/LocationsSectionActions";
import { LocationsSectionContent } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/LocationsSectionContent";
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
  /**
   * The action that opens the review, beside "Change settings". It is rendered
   * as given and stays mounted when the connection is lost or the right to
   * edit changes, so it must block its own entry offline. Whatever
   * invalidates the settings, such as saving them, a finished run or a
   * reconnect, unmounts it with the rest of the section. So it must keep any
   * open state outside this slot.
   */
  reviewAction?: ReactNode;
  onChangeSettings: () => void;
  onFindMissingLocations: () => void;
};

/**
 * Everything `DatasetLocationsSection` shows once its data has loaded,
 * drawn from props alone: counts, settings, the new-address prompt, the
 * missing-column warning, the offline reason, and the actions.
 */
export function DatasetLocationsSectionBody({
  summary,
  missingAddressCount,
  onCountAgain,
  canEdit,
  isOnline,
  reviewAction,
  onChangeSettings,
  onFindMissingLocations,
}: Readonly<Props>): ReactNode {
  const isBroken = summary.missingAddressColumnCount > 0;
  const canChangeSettings = canEdit && !isBroken;
  return (
    <AppViewSection
      title={<Trans>Locations</Trans>}
      meta={
        summary.addressCount > 0 ? (
          <Plural
            value={summary.addressCount}
            one="# address"
            other="# addresses"
          />
        ) : undefined
      }
      actions={
        reviewAction || canChangeSettings ? (
          <LocationsSectionActions
            reviewAction={reviewAction}
            canChangeSettings={canChangeSettings}
            isOnline={isOnline}
            onChangeSettings={onChangeSettings}
          />
        ) : undefined
      }
    >
      <LocationsSectionContent
        summary={summary}
        missingAddressCount={missingAddressCount}
        onCountAgain={onCountAgain}
        canEdit={canEdit}
        isOnline={isOnline}
        onChangeSettings={onChangeSettings}
        onFindMissingLocations={onFindMissingLocations}
      />
    </AppViewSection>
  );
}
