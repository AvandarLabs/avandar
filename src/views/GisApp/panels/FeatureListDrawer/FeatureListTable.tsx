import { propEq } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Table, VisuallyHidden } from "@mantine/core";
import { useState } from "react";
import { sortMapLayerFeatureListRows } from "@/clients/maps/MapLayerFeatureList/sortMapLayerFeatureListRows/sortMapLayerFeatureListRows";
import css from "@/views/GisApp/panels/FeatureListDrawer/FeatureListDrawer.module.css";
import { FeatureListSortHeader } from "@/views/GisApp/panels/FeatureListDrawer/FeatureListSortHeader";
import { FeatureListTableRow } from "@/views/GisApp/panels/FeatureListDrawer/FeatureListTableRow";
import type {
  MapLayerFeatureList,
  MapLayerFeatureListSort,
} from "@/clients/maps/MapLayerFeatureList/MapLayerFeatureList.types";
import type { ReactNode } from "react";

type Props = {
  list: MapLayerFeatureList;
  onRowClick: (row: MapLayerFeatureList["rows"][number]) => void;
};

/** Nearest first when the list has a distance column. */
function _getDefaultSort(
  list: MapLayerFeatureList,
): MapLayerFeatureListSort | undefined {
  const distanceColumn = list.columns.find(propEq("kind", "distance"));
  return distanceColumn
    ? { key: distanceColumn.key, direction: "asc" }
    : undefined;
}

function _getNextSort({
  current,
  key,
}: Readonly<{
  current: MapLayerFeatureListSort | undefined;
  key: string;
}>): MapLayerFeatureListSort {
  return current?.key === key && current.direction === "asc"
    ? { key, direction: "desc" }
    : { key, direction: "asc" };
}

/** Each row's position in the unsorted list, a key that survives sorting. */
function _getRowKeys(
  rows: MapLayerFeatureList["rows"],
): ReadonlyMap<MapLayerFeatureList["rows"][number], number> {
  return new Map(
    rows.map((row, rowIndex) => {
      return [row, rowIndex];
    }),
  );
}

type SortedFeatureListRows = {
  sort: MapLayerFeatureListSort | undefined;
  rows: MapLayerFeatureList["rows"];
  rowKeys: ReadonlyMap<MapLayerFeatureList["rows"][number], number>;
  onSort: (key: string) => void;
};

function useSortedFeatureListRows(
  list: MapLayerFeatureList,
): SortedFeatureListRows {
  const [sort, setSort] = useState(() => {
    return _getDefaultSort(list);
  });
  const rows = sort
    ? sortMapLayerFeatureListRows({ rows: list.rows, sort })
    : list.rows;
  const onSort = (key: string): void => {
    setSort(_getNextSort({ current: sort, key }));
  };
  return { sort, rows, rowKeys: _getRowKeys(list.rows), onSort };
}

/**
 * The feature list drawer's table: one sortable header per column, and rows
 * that show their feature on the map when pressed. Rendered by
 * `FeatureListBody`, keyed by its columns so the sort starts over (nearest
 * first, when there is a distance column) whenever the columns change.
 */
export function FeatureListTable({ list, onRowClick }: Props): ReactNode {
  const { t } = useLingui();
  const { sort, rows, rowKeys, onSort } = useSortedFeatureListRows(list);
  return (
    <div className={css.featureListScrollArea}>
      {/* Matches the toolbar's inset so columns line up with the count. */}
      <Table stickyHeader highlightOnHover horizontalSpacing="sm">
        <Table.Thead>
          <Table.Tr>
            {list.columns.map((column) => {
              return (
                <FeatureListSortHeader
                  key={column.key}
                  column={column}
                  sort={sort}
                  onSort={onSort}
                />
              );
            })}
            <Table.Th>
              <VisuallyHidden>{t`Actions`}</VisuallyHidden>
            </Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((row, rowIndex) => {
            return (
              <FeatureListTableRow
                key={rowKeys.get(row)}
                row={row}
                list={list}
                position={rowIndex + 1}
                onRowClick={onRowClick}
              />
            );
          })}
        </Table.Tbody>
      </Table>
    </div>
  );
}
