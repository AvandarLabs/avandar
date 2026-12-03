import { useT } from "@avandar/plugin-sdk";
import { Table } from "@avandar/plugin-ui";
import type { PluginVizTransformResult } from "@avandar/plugin-sdk";
import type { ReactNode } from "react";

type Props = {
  epicurve: PluginVizTransformResult;
};

/** The tallest the table gets before it scrolls, in pixels. */
const TABLE_MAX_HEIGHT = 240;

/** Scrollable data table showing bucket counts for each epicurve series. */
export function CaseEpicurveTableGrid(props: Readonly<Props>): ReactNode {
  const t = useT();
  const { xColumn, series } = props.epicurve.chart;

  return (
    <Table.ScrollContainer
      minWidth={240}
      maxHeight={TABLE_MAX_HEIGHT}
      tabIndex={0}
      role="region"
      aria-label={t("caseEpicurve.tableCaption")}
    >
      <Table stickyHeader>
        <Table.Caption>{t("caseEpicurve.tableCaption")}</Table.Caption>
        <Table.Thead>
          <Table.Tr>
            <Table.Th scope="col">{t("caseEpicurve.tableBucket")}</Table.Th>
            {series.map((oneSeries) => {
              return (
                <Table.Th key={oneSeries.column} scope="col">
                  {oneSeries.label ?? oneSeries.column}
                </Table.Th>
              );
            })}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {props.epicurve.rows.map((row) => {
            return (
              <Table.Tr key={String(row[xColumn])}>
                <Table.Th scope="row">{String(row[xColumn])}</Table.Th>
                {series.map((seriesItem) => {
                  return (
                    <Table.Td key={seriesItem.column}>
                      {String(row[seriesItem.column])}
                    </Table.Td>
                  );
                })}
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}
