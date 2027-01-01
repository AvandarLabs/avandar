import { Tooltip } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Badge } from "@mantine/core";
import { useUserAppRoles } from "@/hooks/permissions/useUserAppRoles/useUserAppRoles";
import { DatasetActionsMenu } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DatasetActionsMenu";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetCloudSyncControl } from "@/views/DataManagerApp/DatasetMetaView/useDatasetCloudSync/useDatasetCloudSync";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  cloudSync: DatasetCloudSyncControl | undefined;
  /** Whether an edit of the dataset is being saved. */
  isSaving: boolean;
};

/**
 * Trailing action cluster rendered inside `DatasetMetaHeader`: share-only
 * badge and dataset overflow menu.
 */
export function DatasetMetaHeaderActions({
  dataset,
  cloudSync,
  isSaving,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [appRoles] = useUserAppRoles();
  // True when the user has no data_sources app role; the dataset is visible
  // only through a resource share.
  const isShareOnlyAccess = !!appRoles && !appRoles.data_sources;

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
        isSaving={isSaving}
      />
    </>
  );
}
