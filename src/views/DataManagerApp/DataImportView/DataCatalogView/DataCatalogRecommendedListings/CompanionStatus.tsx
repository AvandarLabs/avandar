import { Trans, useLingui } from "@lingui/react/macro";
import { Badge, Button, Text } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useOfflineGate } from "@/lib/hooks/browser/useOfflineGate/useOfflineGate";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { ReactNode } from "react";

type Props = {
  companion: DataCatalogListing.ResolvedCompanion;
  isAddAllowed: boolean;
  isAdding: boolean;
  onAddCompanion: (companion: DataCatalogListing.ResolvedCompanion) => void;
};

/**
 * Whether a companion can be added, or the add button when it can. One in
 * the workspace already says so before anything else, since it needs no
 * action whatever else is true of it.
 */
export function CompanionStatus(props: Props): ReactNode {
  const { companion, isAddAllowed, isAdding, onAddCompanion } = props;
  const { t } = useLingui();
  const offline = useOfflineGate();
  if (companion.isInWorkspace) {
    return (
      <Badge variant="light" color="neutral" size="sm">
        <Trans>In your workspace</Trans>
      </Badge>
    );
  }
  if (!companion.isWorkspaceLoadable) {
    return (
      <Text size="xs" c="dimmed">
        <Trans>Not supported yet</Trans>
      </Text>
    );
  }
  if (companion.isInvalid) {
    return (
      <Text size="xs" c="danger.8">
        <Trans>Can't be loaded</Trans>
      </Text>
    );
  }
  const { displayName } = companion;
  return (
    <Button
      variant="default"
      size="compact-xs"
      leftSection={<IconPlus size={12} aria-hidden />}
      loading={isAdding}
      disabled={!isAddAllowed || offline.isBlocked}
      aria-label={t`Add ${displayName} to workspace`}
      onClick={offline.guard(() => {
        onAddCompanion(companion);
      })}
    >
      <Trans>Add</Trans>
    </Button>
  );
}
