import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  isWorkspaceLoadable: boolean;
  isInvalid: boolean;
};

/** Status subtitle shown under a listing row when it cannot be added. */
export function DataCatalogListingRowStatus({
  isWorkspaceLoadable,
  isInvalid,
}: Props): ReactNode {
  if (!isWorkspaceLoadable) {
    return (
      <Text c="dimmed" size="xs">
        <Trans>Not supported yet</Trans>
      </Text>
    );
  }
  if (isInvalid) {
    return (
      <Text c="danger.8" size="xs">
        <Trans>Can't be loaded</Trans>
      </Text>
    );
  }
  return null;
}
