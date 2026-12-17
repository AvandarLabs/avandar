import { useLingui } from "@lingui/react/macro";
import { Button, Table } from "@mantine/core";
import css from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/ClusterFeatureTable.module.css";
import type { ClusterTableColumns } from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/getClusterTableColumnsFromLeaves/getClusterTableColumnsFromLeaves";
import type { ReactNode } from "react";

type Props = {
  leaf: GeoJSON.Feature;
  columns: ClusterTableColumns;
  onRowClick: (feature: GeoJSON.Feature) => void;
};

/** Reads one cell's display value from either a leaf's properties or id. */
function _getCellValue({
  leaf,
  columns,
  key,
}: Readonly<{
  leaf: GeoJSON.Feature;
  columns: ClusterTableColumns;
  key: string;
}>): unknown {
  return columns.source === "id" ? leaf.id : leaf.properties?.[key];
}

/** A short label identifying one row, for the row's "view" button. */
function _getRowLabel({
  leaf,
  columns,
}: Readonly<{ leaf: GeoJSON.Feature; columns: ClusterTableColumns }>): string {
  const [firstKey] = columns.keys;
  const value = firstKey
    ? _getCellValue({ leaf, columns, key: firstKey })
    : undefined;
  return value == null ? String(leaf.id) : String(value);
}

/** One clickable table row representing a single feature inside a cluster. */
export function ClusterFeatureTableRow(props: Readonly<Props>): ReactNode {
  const { leaf, columns, onRowClick } = props;
  const { t } = useLingui();
  const onActivate = (): void => {
    onRowClick(leaf);
  };
  return (
    <Table.Tr className={css.clusterFeatureTableRow} onClick={onActivate}>
      {columns.keys.map((key) => {
        const value = _getCellValue({ leaf, columns, key });
        return (
          <Table.Td key={key}>{value == null ? "" : String(value)}</Table.Td>
        );
      })}
      <Table.Td>
        <Button
          size="compact-xs"
          variant="subtle"
          aria-label={t`View details for ${_getRowLabel({ leaf, columns })}`}
          onClick={(event) => {
            event.stopPropagation();
            onActivate();
          }}
        >
          {t`View`}
        </Button>
      </Table.Td>
    </Table.Tr>
  );
}
