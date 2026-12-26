import { Trans } from "@lingui/react/macro";
import { Group, Stack, Text } from "@mantine/core";
import { AddRowFilterMenu } from "@/views/DashboardApp/DashboardShareModal/AddRowFilterMenu";
import { RowFilterList } from "@/views/DashboardApp/DashboardShareModal/CustomSliceEditor/RowFilterList";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { FilterableColumn } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection.types";
import type { ReactNode } from "react";

type Props = {
  filterableColumns: readonly FilterableColumn[];
  rowFilters: readonly PublishSliceConfig.RowFilter[];
  setRowFilters: (filters: readonly PublishSliceConfig.RowFilter[]) => void;
};

/** Adds, edits and removes the row filters applied to a published slice. */
export function RowFilterEditor(props: Readonly<Props>): ReactNode {
  const { filterableColumns, rowFilters, setRowFilters } = props;
  return (
    <Stack gap={6}>
      <Group justify="space-between" align="end">
        <Text size="sm" fw={500}>
          <Trans>Row filters</Trans>
        </Text>
        <AddRowFilterMenu
          columns={filterableColumns}
          onAdd={(rowFilter) => {
            setRowFilters([...rowFilters, rowFilter]);
          }}
        />
      </Group>
      {rowFilters.length === 0 ? (
        <Text size="xs" c="dimmed">
          <Trans>
            No row filters. The slice will include every row in the dataset (for
            the selected columns).
          </Trans>
        </Text>
      ) : (
        <RowFilterList
          filterableColumns={filterableColumns}
          rowFilters={rowFilters}
          setRowFilters={setRowFilters}
        />
      )}
    </Stack>
  );
}
