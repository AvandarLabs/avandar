import { Tooltip } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Badge } from "@mantine/core";
import { useUserAppRoles } from "@/hooks/permissions/useUserAppRoles/useUserAppRoles";
import { DatasetActionsMenu } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DatasetActionsMenu";
import { FindLocationsRunWatcher } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsRunWatcher/FindLocationsRunWatcher";
import { useStartedLocationsRun } from "@/views/DataManagerApp/FindLocationsModal/StartedLocationsRunStore/useStartedLocationsRun";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetCloudSyncControl } from "@/views/DataManagerApp/DatasetMetaView/useDatasetCloudSync/useDatasetCloudSync";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  cloudSync: DatasetCloudSyncControl | undefined;
};

/**
 * Trailing action cluster rendered inside `DatasetMetaHeader`: share-only
 * badge, dataset overflow menu, and the watcher that refreshes the dataset
 * when a run started from that menu or from the Locations section ends. The
 * window the run was started in is closed by then.
 */
export function DatasetMetaHeaderActions({
  dataset,
  cloudSync,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [appRoles] = useUserAppRoles();
  // True when the user has no data_sources app role; the dataset is visible
  // only through a resource share.
  const isShareOnlyAccess = !!appRoles && !appRoles.data_sources;
  const { jobId, onRunFinished, onRunStarted } = useStartedLocationsRun(
    dataset.id,
  );

  return (
    <>
      {isShareOnlyAccess ? (
        <Tooltip
          label={t`You can view this dataset because it was shared with you.`}
        >
          <Badge variant="light" color="neutral" size="sm" tt="none">
            <Trans>Shared with you</Trans>
          </Badge>
        </Tooltip>
      ) : null}
      <DatasetActionsMenu
        dataset={dataset}
        cloudSync={cloudSync}
        onLocationsRunStarted={onRunStarted}
      />
      {jobId === undefined ? null : (
        <FindLocationsRunWatcher
          key={jobId}
          jobId={jobId}
          onFinished={() => {
            onRunFinished(jobId);
          }}
        />
      )}
    </>
  );
}
