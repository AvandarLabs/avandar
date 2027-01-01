import { Trans, useLingui } from "@lingui/react/macro";
import { Menu, Text } from "@mantine/core";
import { IconMapPin } from "@tabler/icons-react";
import { isDesktopHost } from "$/platform/waitForPlatform/waitForPlatform";
import { OfflineGated } from "@/components/offline/OfflineGated/OfflineGated";
import { useCanEditDataset } from "@/hooks/datasets/useCanEditDataset/useCanEditDataset";
import { useOfflineGate } from "@/lib/hooks/browser/useOfflineGate/useOfflineGate";
import { useOpenFindLocations } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/FindLocationsMenuItem/useOpenFindLocations";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { ReactNode } from "react";

type Props = Readonly<{
  dataset: Dataset.T;

  /** Called with the run's ID once a run has started. */
  onRunStarted: ((jobId: BackgroundJob.Id) => void) | undefined;
}>;

/** The line under the entry: what it does, or why it is disabled. */
function useEntryDescription(
  options: Readonly<{
    datasetName: string;
    isVirtual: boolean;
    isOffline: boolean;
  }>,
): string {
  const { t } = useLingui();
  const { datasetName, isOffline, isVirtual } = options;
  if (isVirtual) {
    return t`${datasetName} is built from other data. Find locations in the dataset its addresses come from.`;
  }
  return isOffline
    ? t`Finding locations needs an internet connection.`
    : t`Add latitude and longitude columns from address columns.`;
}

/**
 * The "Find locations from addresses" entry in `DatasetActionsMenu`, with the
 * divider after it. Only people who can edit the dataset get it, and never in
 * the desktop app, which cannot find locations yet. It is disabled, with the
 * reason, while offline and for a dataset built from other data.
 */
export function FindLocationsMenuItem(props: Props): ReactNode {
  const { dataset, onRunStarted } = props;
  const { canEdit, isLoading } = useCanEditDataset(dataset.id);
  const { isBlocked: isOffline } = useOfflineGate();
  const isVirtual = dataset.sourceType === "virtual";
  const description = useEntryDescription({
    datasetName: dataset.name,
    isVirtual,
    isOffline,
  });
  const openFindLocations = useOpenFindLocations();
  if (isLoading || !canEdit || isDesktopHost()) {
    return null;
  }
  const isDisabled = isVirtual || isOffline;
  return (
    <>
      <OfflineGated isBlocked={isOffline && !isVirtual}>
        <Menu.Item
          leftSection={<IconMapPin size={16} aria-hidden />}
          data-disabled={isDisabled || undefined}
          aria-disabled={isDisabled || undefined}
          closeMenuOnClick={!isDisabled}
          onClick={(event) => {
            if (isDisabled) {
              event.preventDefault();
              return;
            }
            void openFindLocations({ datasetId: dataset.id, onRunStarted });
          }}
        >
          <Text size="sm">
            <Trans>Find locations from addresses</Trans>
          </Text>
          <Text size="xs" c="dimmed">
            {description}
          </Text>
        </Menu.Item>
      </OfflineGated>
      <Menu.Divider />
    </>
  );
}
