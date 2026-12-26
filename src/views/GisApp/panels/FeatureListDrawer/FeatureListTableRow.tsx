import { useLingui } from "@lingui/react/macro";
import { Button, Table } from "@mantine/core";
import css from "@/views/GisApp/panels/FeatureListDrawer/FeatureListDrawer.module.css";
import { formatFeatureListCell } from "@/views/GisApp/panels/FeatureListDrawer/formatFeatureListCell/formatFeatureListCell";
import { getFeatureListRowLabel } from "@/views/GisApp/panels/FeatureListDrawer/getFeatureListRowLabel/getFeatureListRowLabel";
import type { MapLayerFeatureList } from "@/clients/maps/MapLayerFeatureList/MapLayerFeatureList.types";
import type { I18n } from "@lingui/core";
import type { ReactNode } from "react";

type Props = {
  row: MapLayerFeatureList["rows"][number];
  list: MapLayerFeatureList;
  /** The row's 1-based position in the table as shown. */
  position: number;
  onRowClick: (row: MapLayerFeatureList["rows"][number]) => void;
};

function _formatFeatureRowCells({
  row,
  list,
  i18n,
}: Readonly<{
  row: MapLayerFeatureList["rows"][number];
  list: MapLayerFeatureList;
  i18n: I18n;
}>): Array<{ key: string; text: string }> {
  return list.columns.map((column) => {
    return {
      key: column.key,
      text: formatFeatureListCell({
        value: row[column.key],
        column,
        distanceUnit: list.distanceUnit,
        i18n,
      }),
    };
  });
}

/**
 * One row of `FeatureListTable`. Pressing the row, or its "Show" button for
 * keyboard users, shows the feature on the map.
 */
export function FeatureListTableRow(props: Readonly<Props>): ReactNode {
  const { row, list, position, onRowClick } = props;
  const { i18n, t } = useLingui();
  const cells = _formatFeatureRowCells({ row, list, i18n });
  const rowLabel = getFeatureListRowLabel({ columns: list.columns, row });
  const onActivate = (): void => {
    onRowClick(row);
  };
  return (
    <Table.Tr className={css.featureListRow} onClick={onActivate}>
      {cells.map((cell) => {
        return <Table.Td key={cell.key}>{cell.text}</Table.Td>;
      })}
      <Table.Td>
        <Button
          size="compact-xs"
          variant="subtle"
          color="neutral"
          aria-label={
            rowLabel
              ? t`Show ${rowLabel} on the map`
              : t`Show feature ${position} on the map`
          }
          onClick={(event) => {
            event.stopPropagation();
            onActivate();
          }}
        >
          {t`Show`}
        </Button>
      </Table.Td>
    </Table.Tr>
  );
}
