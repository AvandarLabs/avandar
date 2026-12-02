import { Trans, useLingui } from "@lingui/react/macro";
import { Group, Loader } from "@mantine/core";
import type { ColumnTypeState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingColumns/DataCatalogListingColumns";
import type { ReactNode } from "react";

type Props = {
  columnTypeState: ColumnTypeState;
  columnCount: number;
};

/** Metadata slot beside the Columns heading showing count or check status. */
export function DataCatalogColumnTypeMeta({
  columnTypeState,
  columnCount,
}: Props): ReactNode {
  const { t } = useLingui();
  if (columnTypeState === "checking") {
    return (
      <Group component="span" gap={6} wrap="nowrap">
        <Loader size={12} color="neutral" />
        <Trans>Checking column types</Trans>
      </Group>
    );
  }
  return t`${columnCount}`;
}
