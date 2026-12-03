import { Table } from "@avandar/plugin-ui";
import type { PluginVizTransformResult } from "@avandar/plugin-sdk";
import type { ReactNode } from "react";

type Props = {
  rows: PluginVizTransformResult["rows"];
  xColumn: string;
  series: PluginVizTransformResult["chart"]["series"];
};

/** Renders the bucket count rows inside `CaseEpicurveTableGrid`. */
export function CaseEpicurveTableRows({
  rows,
  xColumn,
  series,
}: Readonly<Props>): ReactNode {
  return (
    <Table.Tbody>
      {rows.map((row) => {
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
  );
}
