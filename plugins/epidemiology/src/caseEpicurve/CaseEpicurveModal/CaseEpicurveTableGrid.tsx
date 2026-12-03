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
export function CaseEpicurveTableGrid({
  epicurve,
}: Readonly<Props>): ReactNode {
  const t = useT();
  const { xColumn, series } = epicurve.chart;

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
              const label = oneSeries.label ?? oneSeries.column;
              return (
                <Table.Th key={oneSeries.column} scope="col">
                  {label}
                </Table.Th>
              );
            })}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {epicurve.rows.map((row) => {
            return (
              <Table.Tr key={String(row[xColumn])}>
                <Table.Th scope="row">{String(row[xColumn])}</Table.Th>
                {series.map((seriesItem) => {
                  const cellValue = String(row[seriesItem.column]);
                  return (
                    <Table.Td key={seriesItem.column}>{cellValue}</Table.Td>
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
