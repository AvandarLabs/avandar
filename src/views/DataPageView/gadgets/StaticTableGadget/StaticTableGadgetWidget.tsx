import { ScrollArea, Table } from "@mantine/core";
import type { StaticTableGadgetSettings } from "$/models/DataPage/gadgets/StaticTableGadgetDescriptor/StaticTableGadgetDescriptor";
import type { GadgetWidgetProps } from "../GadgetView.types";
import type { ReactNode } from "react";
/** Draws the saved cells of a typed table. */
export function StaticTableGadgetWidget({
  settings,
}: GadgetWidgetProps<StaticTableGadgetSettings>): ReactNode {
  const { rows, hasHeaderRow } = settings;
  return (
    <ScrollArea>
      <Table withTableBorder withColumnBorders withRowBorders>
        {hasHeaderRow && rows[0] ? (
          <Table.Thead>
            <Table.Tr>
              {rows[0].map((cell, index) => {
                return <Table.Th key={index}>{cell}</Table.Th>;
              })}
            </Table.Tr>
          </Table.Thead>
        ) : null}
        <Table.Tbody>
          {rows.slice(hasHeaderRow ? 1 : 0).map((row, index) => {
            return (
              <Table.Tr key={index}>
                {row.map((cell, cellIndex) => {
                  return <Table.Td key={cellIndex}>{cell}</Table.Td>;
                })}
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </ScrollArea>
  );
}
