import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ColumnTypeState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingColumns/DataCatalogListingColumns";
import type { ReactNode } from "react";

type Props = {
  columnTypeState: ColumnTypeState;
  columnCount: number;
};

/** Status note explaining unverified or failed column type inference. */
export function DataCatalogColumnTypeNote({
  columnTypeState,
  columnCount,
}: Props): ReactNode {
  if (columnTypeState === "checking") {
    return (
      <Text size="sm" c="dimmed" maw="60ch">
        {columnCount === 0 ? (
          <Trans>Reading a sample of this dataset to find its columns.</Trans>
        ) : (
          <Trans>
            Reading a sample of this dataset to confirm its columns and their
            types. The list below may change.
          </Trans>
        )}
      </Text>
    );
  }
  if (columnTypeState === "failed") {
    return (
      <Text size="sm" c="danger.8" maw="60ch">
        <Trans>
          We couldn't read a sample of this dataset, so its columns and their
          types are not confirmed. Adding it will try again.
        </Trans>
      </Text>
    );
  }
  return null;
}
