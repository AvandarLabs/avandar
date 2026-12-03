import { Tooltip } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Badge, Loader } from "@mantine/core";
import { IconCloudCheck, IconCloudOff } from "@tabler/icons-react";
import { clsx } from "clsx";
import { match } from "ts-pattern";
import css from "@/views/DataManagerApp/DatasetMetaView/DatasetSyncStatusPill/DatasetSyncStatusPill.module.css";
import type { DatasetCloudSyncStatus } from "@/views/DataManagerApp/DatasetMetaView/useDatasetCloudSync/useDatasetCloudSync";
import type { ReactNode } from "react";

type Props = {
  status: DatasetCloudSyncStatus;
};

/**
 * Pill shown beside a dataset's title stating whether it is synced online or
 * kept offline-only, with an explanatory tooltip reachable by hover and
 * keyboard focus. Rendered by `DatasetMetaView` as `AppViewHeader`'s
 * `titleAccessory`.
 */
export function DatasetSyncStatusPill({ status }: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  const presentation = match(status)
    .with("synced_online", () => {
      return {
        color: "primary" as const,
        icon: <IconCloudCheck size={14} stroke={1.75} aria-hidden />,
        isOfflineTone: false,
        label: <Trans>Synced online</Trans>,
        tooltip: t`Stored online so teammates and other devices can open it.`,
      };
    })
    .with("offline_only", () => {
      return {
        color: "neutral" as const,
        icon: <IconCloudOff size={14} stroke={1.75} aria-hidden />,
        isOfflineTone: true,
        label: <Trans>Offline-only</Trans>,
        tooltip: t`Stored only on this computer. Teammates and other devices cannot open it.`,
      };
    })
    .with("syncing_online", () => {
      return {
        color: "primary" as const,
        icon: <Loader size={12} color="primary" aria-hidden />,
        isOfflineTone: false,
        label: <Trans>Syncing online…</Trans>,
        tooltip: t`Uploading this dataset so it is available online.`,
      };
    })
    .with("making_offline_only", () => {
      return {
        color: "neutral" as const,
        icon: <Loader size={12} color="neutral" aria-hidden />,
        isOfflineTone: true,
        label: <Trans>Making offline-only…</Trans>,
        tooltip: t`Removing the online copy so this dataset stays on this computer only.`,
      };
    })
    .exhaustive();

  return (
    <span className={css.liveRegion} aria-live="polite">
      <Tooltip label={presentation.tooltip} multiline maw={280}>
        <Badge
          variant="light"
          color={presentation.color}
          radius="xl"
          size="lg"
          tt="none"
          fw={500}
          tabIndex={0}
          leftSection={presentation.icon}
          className={clsx(
            css.pill,
            presentation.isOfflineTone && css.pillOfflineOnly,
          )}
        >
          {presentation.label}
        </Badge>
      </Tooltip>
    </span>
  );
}
