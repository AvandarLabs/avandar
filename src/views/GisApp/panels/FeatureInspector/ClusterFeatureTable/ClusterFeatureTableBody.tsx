import { Pagination, Table } from "@mantine/core";
import css from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/ClusterFeatureTable.module.css";
import { ClusterFeatureTableRow } from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/ClusterFeatureTableRow";
import { getClusterTableColumns } from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/getClusterTableColumns/getClusterTableColumns";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ReactNode } from "react";

type Props = {
  leaves: readonly GeoJSON.Feature[];
  layer: MapLayer.T | undefined;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onRowClick: (feature: GeoJSON.Feature) => void;

  /** Columns never shown, even when the layer's popup would show them. */
  hiddenColumnNames?: readonly string[];
};

/**
 * A row's React key. The type keeps the number 1 apart from the string "1",
 * and a feature without an ID is told apart by its place on the page.
 */
function _getRowKey({
  leaf,
  rowIndex,
}: Readonly<{ leaf: GeoJSON.Feature; rowIndex: number }>): string {
  return leaf.id === undefined
    ? `anonymous:${rowIndex}`
    : `${typeof leaf.id}:${leaf.id}`;
}

/** One resolved page of point features, rendered as clickable table rows. */
export function ClusterFeatureTableBody(props: Readonly<Props>): ReactNode {
  const { leaves, layer, page, totalPages, onPageChange, onRowClick } = props;
  const columns = getClusterTableColumns({
    layer,
    leaves,
    hiddenColumnNames: props.hiddenColumnNames,
  });

  return (
    <>
      <div className={css.clusterFeatureTableScrollArea}>
        <Table>
          <Table.Thead>
            <Table.Tr>
              {columns.keys.map((key) => {
                return <Table.Th key={key}>{key}</Table.Th>;
              })}
              <Table.Th />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {leaves.map((leaf, rowIndex) => {
              return (
                <ClusterFeatureTableRow
                  key={_getRowKey({ leaf, rowIndex })}
                  leaf={leaf}
                  columns={columns}
                  onRowClick={onRowClick}
                />
              );
            })}
          </Table.Tbody>
        </Table>
      </div>
      {totalPages > 1 ? (
        <div className={css.clusterFeatureTablePagination}>
          <Pagination total={totalPages} value={page} onChange={onPageChange} />
        </div>
      ) : null}
    </>
  );
}
