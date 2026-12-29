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

/** A resolved page of cluster leaves, rendered as clickable table rows. */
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
            {leaves.map((leaf) => {
              return (
                <ClusterFeatureTableRow
                  key={String(leaf.id)}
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
