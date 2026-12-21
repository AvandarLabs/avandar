import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Text } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { OfflineGated } from "@/components/offline/OfflineGated/OfflineGated";
import { useOfflineGate } from "@/lib/hooks/browser/useOfflineGate/useOfflineGate";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetail.module.css";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { ReactNode } from "react";

type Props = {
  listing: DataCatalogListing.T;
  isAddAllowed: boolean;
  isAdding: boolean;
  isWaitingForColumnTypes: boolean;
  isLoadingColumnMetadata: boolean;
  onAddToWorkspace: () => void;
};

function _isAddBlocked({
  props,
  isOfflineBlocked,
}: Readonly<{
  props: Props;
  isOfflineBlocked: boolean;
}>): boolean {
  const isAddPending = props.isAdding || props.isWaitingForColumnTypes;
  return (
    !props.listing.isWorkspaceLoadable ||
    props.listing.isInvalid ||
    !props.isAddAllowed ||
    isAddPending ||
    props.isLoadingColumnMetadata ||
    isOfflineBlocked
  );
}

/** Fixed footer with the primary Add to workspace action and status notes. */
export function DataCatalogListingDetailFoot(props: Props): ReactNode {
  const { t } = useLingui();
  const offline = useOfflineGate();
  const isAddPending = props.isAdding || props.isWaitingForColumnTypes;
  const isAddBlocked = _isAddBlocked({
    props,
    isOfflineBlocked: offline.isBlocked,
  });

  return (
    <div className={css.dataCatalogListingDetailFoot}>
      {props.isWaitingForColumnTypes ? (
        <Text size="xs" c="dimmed" role="status">
          <Trans>
            Checking this dataset's columns first. It will be added to your
            workspace as soon as that finishes.
          </Trans>
        </Text>
      ) : null}
      {!props.isAddAllowed ? (
        <Text c="danger.8" size="xs">
          <Trans>
            You cannot add more datasets on your current plan. Upgrade to add
            this catalog dataset.
          </Trans>
        </Text>
      ) : null}
      <OfflineGated>
        <Button
          leftSection={<IconPlus size={16} />}
          loading={isAddPending || props.isLoadingColumnMetadata}
          data-disabled={isAddBlocked || undefined}
          aria-disabled={isAddBlocked}
          aria-label={t`Add dataset to workspace`}
          className={css.dataCatalogListingDetailAdd}
          onClick={offline.guard(props.onAddToWorkspace)}
        >
          <Trans>Add to workspace</Trans>
        </Button>
      </OfflineGated>
    </div>
  );
}
