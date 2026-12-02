import { Tooltip } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Badge } from "@mantine/core";
import { ShareResourceButton } from "@/components/permissions/ShareResourceModal/ShareResourceButton/ShareResourceButton";
import { useUserAppRoles } from "@/hooks/permissions/useUserAppRoles/useUserAppRoles";
import { DatasetActionsMenu } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DatasetActionsMenu";
import { ToggleOfflineOnlyButton } from "@/views/DataManagerApp/DatasetMetaView/ToggleOfflineOnlyButton";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetSourceRecord } from "@/views/DataManagerApp/DatasetMetaView/DatasetSourceRail";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  source: DatasetSourceRecord | undefined;
  canToggleOfflineOnly: boolean;
};

/**
 * Trailing action cluster rendered inside `DatasetMetaHeader`: share-only
 * badge, offline toggle, share button, and dataset overflow menu.
 */
export function DatasetMetaHeaderActions({
  dataset,
  source,
  canToggleOfflineOnly,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [appRoles] = useUserAppRoles();
  // True when the user has no data_sources app role; the dataset is visible
  // only through a resource share.
  const isShareOnlyAccess = !!appRoles && !appRoles.data_sources;
  const offlineSource =
    canToggleOfflineOnly && source !== undefined && "isInCloudStorage" in source
      ? source
      : undefined;

  return (
    <>
      {isShareOnlyAccess ? (
        <Tooltip
          label={t`You can view this dataset because it was shared with you.`}
        >
          <Badge variant="light" color="neutral" size="sm">
            <Trans>Shared with you</Trans>
          </Badge>
        </Tooltip>
      ) : null}
      {offlineSource ? (
        <ToggleOfflineOnlyButton
          isInCloudStorage={offlineSource.isInCloudStorage}
          dataSource={offlineSource}
        />
      ) : null}
      <ShareResourceButton
        resourceName={dataset.name}
        resourceType="dataset"
        resourceId={dataset.id}
      />
      <DatasetActionsMenu dataset={dataset} />
    </>
  );
}
