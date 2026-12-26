import { Tooltip } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Loader, Text } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import {
  estimateRemainingTimeFromJob,
  useImportJob,
} from "@/clients/datasets/ImportJobsManager/ImportJobsManager";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { ImportJob } from "@/clients/datasets/ImportJobsManager/ImportJobsManager";

type Props = {
  datasetId: DatasetId;
};

function useRunningJobTooltipLabel(
  activeJob: ImportJob | undefined,
): string | undefined {
  const { t } = useLingui();
  if (activeJob?.status !== "running") {
    return undefined;
  }
  const eta = estimateRemainingTimeFromJob(activeJob);
  if (eta === undefined) {
    return t`Processing dataset…`;
  }
  const remainingLabel =
    eta.kind === "lessThanMinute"
      ? t`less than a minute`
      : eta.kind === "aboutMinute"
        ? t`about a minute`
        : t`about ${eta.minutes} minutes`;
  return t`Processing, ${remainingLabel} remaining`;
}

/**
 * Inline badge surfaced next to a dataset's name while its background
 * parquet transcoding is in flight. Renders nothing once the dataset is
 * ready.
 *
 * Three visual states:
 *   - active job in `ImportJobsManager` → spinner + ETA tooltip
 *   - LocalDataset row says `parsing` but no active job → "Waiting to
 *     resume" spinner (likely a tab that just reopened and is about to
 *     redrive the background parquet transcoding from the cached source
 *     bytes).
 *   - LocalDataset row says `failed` → warning icon + reason tooltip.
 */
export function DatasetParseStatusIndicator({
  datasetId,
}: Props): JSX.Element | null {
  const { t } = useLingui();
  const activeJob = useImportJob(datasetId);
  const runningTooltipLabel = useRunningJobTooltipLabel(activeJob);
  const [localDataset] = LocalDatasetClient.useGetById({ id: datasetId });

  if (runningTooltipLabel !== undefined) {
    return (
      <Tooltip label={runningTooltipLabel}>
        <Loader size="xs" />
      </Tooltip>
    );
  }

  if (!localDataset) {
    return null;
  }

  if (localDataset.parseStatus === "parsing") {
    return (
      <Tooltip label={t`Resuming dataset processing…`}>
        <Loader size="xs" />
      </Tooltip>
    );
  }

  if (localDataset.parseStatus === "failed") {
    const reason = localDataset.parseFailedReason ?? t`Unknown error`;
    return (
      <Tooltip label={t`Import failed: ${reason}`}>
        <Text c="red" component="span" lh={1} display="inline-flex">
          <IconAlertTriangle size={16} />
        </Text>
      </Tooltip>
    );
  }

  return null;
}
