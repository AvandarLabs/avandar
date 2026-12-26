import { propEq } from "@avandar/utils";
import { Stack } from "@mantine/core";
import { foldSqlIdentifier } from "$/models/DataPage/publishing/foldSqlIdentifier/foldSqlIdentifier";
import { PublishSliceRowFilter } from "@/views/DashboardApp/DashboardShareModal/PublishSliceRowFilter/PublishSliceRowFilter";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { FilterableColumn } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection.types";
import type { ReactNode } from "react";

type Props = {
  filterableColumns: readonly FilterableColumn[];
  rowFilters: readonly PublishSliceConfig.RowFilter[];
  setRowFilters: (filters: readonly PublishSliceConfig.RowFilter[]) => void;
};

function _replaceRowFilterAt({
  rowFilters,
  rowFilterIndex,
  updatedRowFilter,
}: {
  rowFilters: readonly PublishSliceConfig.RowFilter[];
  rowFilterIndex: number;
  updatedRowFilter: PublishSliceConfig.RowFilter;
}): PublishSliceConfig.RowFilter[] {
  const updatedRowFilters = rowFilters.slice();
  updatedRowFilters[rowFilterIndex] = updatedRowFilter;
  return updatedRowFilters;
}

function _removeRowFilterAt({
  rowFilters,
  rowFilterIndex,
}: {
  rowFilters: readonly PublishSliceConfig.RowFilter[];
  rowFilterIndex: number;
}): PublishSliceConfig.RowFilter[] {
  return rowFilters.filter((_, index) => {
    return index !== rowFilterIndex;
  });
}

function _findColumnType({
  filterableColumns,
  columnName,
}: {
  filterableColumns: readonly FilterableColumn[];
  columnName: string;
}): FilterableColumn["type"] {
  return (
    (
      filterableColumns.find(propEq("name", columnName)) ??
      filterableColumns.find((column) => {
        return foldSqlIdentifier(column.name) === foldSqlIdentifier(columnName);
      })
    )?.type ?? "varchar"
  );
}

/** Renders the editable list of row filters for a custom published slice. */
export function RowFilterList(props: Readonly<Props>): ReactNode {
  const { filterableColumns, rowFilters, setRowFilters } = props;
  return (
    <Stack gap="xs">
      {rowFilters.map((rowFilter, rowFilterIndex) => {
        return (
          <PublishSliceRowFilter
            key={rowFilter.id ?? `${rowFilter.columnName}-${rowFilter.kind}`}
            rowFilter={rowFilter}
            columnType={_findColumnType({
              filterableColumns,
              columnName: rowFilter.columnName,
            })}
            onChange={(updatedRowFilter) => {
              setRowFilters(
                _replaceRowFilterAt({
                  rowFilters,
                  rowFilterIndex,
                  updatedRowFilter,
                }),
              );
            }}
            onRemove={() => {
              setRowFilters(_removeRowFilterAt({ rowFilters, rowFilterIndex }));
            }}
          />
        );
      })}
    </Stack>
  );
}
