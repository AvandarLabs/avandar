import { Table as MantineTable, Text } from "@mantine/core";
import { getTableRowsFromText } from "@/views/DataPagesApp/AvaPage/utils/legacyBlockContent/legacyBlockContent";
import type { TableBlockProps } from "@/views/DataPagesApp/AvaPage/AvaPage.types";
import type { ReactNode } from "react";

type Props = {
  blockProps: TableBlockProps;
  emptyLabel: string;
};

/** Renders a simple tabular block from delimited text data. */
export function TableBlockView({
  blockProps,
  emptyLabel,
}: Readonly<Props>): ReactNode {
  const rows = getTableRowsFromText({
    data: blockProps.data,
    delimiter: blockProps.delimiter,
  });
  if (rows.length === 0) {
    return (
      <Text c="dimmed" fz="sm">
        {emptyLabel}
      </Text>
    );
  }
  const headerRow = blockProps.hasHeader ? rows[0] : undefined;
  const bodyRows = blockProps.hasHeader ? rows.slice(1) : rows;
  return (
    <MantineTable withTableBorder withColumnBorders withRowBorders>
      {headerRow ? (
        <MantineTable.Thead>
          <MantineTable.Tr>
            {headerRow.map((cell, idx) => {
              return <MantineTable.Th key={idx}>{cell}</MantineTable.Th>;
            })}
          </MantineTable.Tr>
        </MantineTable.Thead>
      ) : null}
      <MantineTable.Tbody>
        {bodyRows.map((row, rowIdx) => {
          return (
            <MantineTable.Tr key={rowIdx}>
              {row.map((cell, cellIdx) => {
                return <MantineTable.Td key={cellIdx}>{cell}</MantineTable.Td>;
              })}
            </MantineTable.Tr>
          );
        })}
      </MantineTable.Tbody>
    </MantineTable>
  );
}
