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
import type { MouseEventHandler, ReactNode } from "react";

type Props = Readonly<{
  dataset: Dataset.T;

  /** Called with the run's ID once a run has started. */
  onRunStarted: ((jobId: BackgroundJob.Id) => void) | undefined;
}>;

function _makeMenuClickHandler(
  options: Readonly<{
    isDisabled: boolean;
    open: () => Promise<void>;
  }>,
): MouseEventHandler<HTMLButtonElement> {
  const { isDisabled, open } = options;
  return (event) => {
    if (isDisabled) {
      event.preventDefault();
      return;
    }
    void open();
  };
}

/**
 * The "Find locations from addresses" entry in `DatasetActionsMenu`, with the
 * divider after it. Only people who can edit the dataset get it, and never in
 * the desktop app, which cannot find locations yet. It is disabled, with the
 * reason, while offline and for a dataset built from other data.
 */
export function FindLocationsMenuItem({
  dataset,
  onRunStarted,
}: Props): ReactNode {
  const { canEdit, isLoading } = useCanEditDataset(dataset.id);
  const { isBlocked: isOffline } = useOfflineGate();
  const isVirtual = dataset.sourceType === "virtual";
  const { t } = useLingui();
  const { name: datasetName } = dataset;
  const description = isVirtual
    ? t`${datasetName} is built from other data. Find locations in the dataset its addresses come from.`
    : isOffline
      ? t`Finding locations needs an internet connection.`
      : t`Add latitude and longitude columns from address columns.`;
  const openFindLocations = useOpenFindLocations();
  const isDisabled = isVirtual || isOffline;
  return isLoading || !canEdit || isDesktopHost() ? null : (
    <>
      <OfflineGated isBlocked={isOffline && !isVirtual}>
        <Menu.Item
          leftSection={<IconMapPin size={16} aria-hidden />}
          data-disabled={isDisabled || undefined}
          aria-disabled={isDisabled || undefined}
          closeMenuOnClick={!isDisabled}
          onClick={_makeMenuClickHandler({
            isDisabled,
            open: () => {
              return openFindLocations({ datasetId: dataset.id, onRunStarted });
            },
          })}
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
