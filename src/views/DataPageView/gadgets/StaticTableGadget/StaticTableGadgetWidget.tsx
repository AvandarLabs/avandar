import { ScrollArea, Table } from "@mantine/core";
import type { StaticTableGadgetSettings } from "$/models/DataPage/gadgets/StaticTableGadgetDescriptor/StaticTableGadgetDescriptor";
import type { GadgetWidgetProps } from "../GadgetView.types";
import type { ReactNode } from "react";
/** Draws the saved cells of a typed table. */
export function StaticTableGadgetWidget({
  settings,
}: GadgetWidgetProps<StaticTableGadgetSettings>): ReactNode {
  const { rows, hasHeaderRow } = settings;
  const width = Math.max(0, ...rows.map((row) => row.length));
  const cells = (row: string[], header: boolean) =>
    Array.from({ length: width }, (_, index) =>
      header ? (
        <Table.Th key={index}>{row[index] ?? ""}</Table.Th>
      ) : (
        <Table.Td key={index}>{row[index] ?? ""}</Table.Td>
      ),
    );
  return (
    <ScrollArea>
      <Table>
        {hasHeaderRow && rows[0] ? (
          <Table.Thead>
            <Table.Tr>{cells(rows[0], true)}</Table.Tr>
          </Table.Thead>
        ) : null}
        <Table.Tbody>
          {rows.slice(hasHeaderRow ? 1 : 0).map((row, index) => (
            <Table.Tr key={index}>{cells(row, false)}</Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </ScrollArea>
  );
}
