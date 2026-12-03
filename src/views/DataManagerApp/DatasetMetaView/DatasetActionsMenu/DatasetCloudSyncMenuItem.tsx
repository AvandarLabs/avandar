import { Trans } from "@lingui/react/macro";
import { Menu, Text } from "@mantine/core";
import { IconCloudOff, IconCloudUpload } from "@tabler/icons-react";
import { OfflineGated } from "@/components/offline/OfflineGated/OfflineGated";
import type { DatasetCloudSyncControl } from "@/views/DataManagerApp/DatasetMetaView/useDatasetCloudSync/useDatasetCloudSync";
import type { ReactNode } from "react";

type Props = {
  cloudSync: DatasetCloudSyncControl;
};

/**
 * Menu entry in `DatasetActionsMenu` for switching an uploaded dataset between
 * synced online storage and offline-only local storage.
 */
export function DatasetCloudSyncMenuItem({
  cloudSync,
}: Readonly<Props>): ReactNode {
  const isDisabled = cloudSync.isPending || cloudSync.isOfflineBlocked;

  return (
    <OfflineGated isBlocked={cloudSync.isOfflineBlocked}>
      <Menu.Item
        leftSection={
          cloudSync.isInCloudStorage ? (
            <IconCloudOff size={16} aria-hidden />
          ) : (
            <IconCloudUpload size={16} aria-hidden />
          )
        }
        data-disabled={isDisabled || undefined}
        aria-disabled={isDisabled || undefined}
        closeMenuOnClick={!isDisabled}
        onClick={(event) => {
          if (isDisabled) {
            event.preventDefault();
            return;
          }
          cloudSync.openToggleConfirm();
        }}
      >
        {cloudSync.isInCloudStorage ? (
          <>
            <Text size="sm">
              <Trans>Make offline-only</Trans>
            </Text>
            <Text size="xs" c="dimmed">
              <Trans>Keep on this computer only</Trans>
            </Text>
          </>
        ) : (
          <>
            <Text size="sm">
              <Trans>Sync online</Trans>
            </Text>
            <Text size="xs" c="dimmed">
              <Trans>Store online for your team and devices</Trans>
            </Text>
          </>
        )}
      </Menu.Item>
    </OfflineGated>
  );
}
