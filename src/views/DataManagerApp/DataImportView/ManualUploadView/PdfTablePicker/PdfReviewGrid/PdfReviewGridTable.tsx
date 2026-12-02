import { Box, Table } from "@mantine/core";
import css from "./PdfReviewGrid.module.css";
import { PdfReviewGridRow } from "./PdfReviewGridRow";
import type { PdfCellFlag } from "@/workers/pdfSniff/pdfSniff.types";
import type { ReactNode } from "react";

type Props = {
  header: readonly string[];
  dataRows: ReadonlyArray<readonly string[]>;
  cellFlags: readonly PdfCellFlag[];
  onEditCell: (rowIndex: number, columnIndex: number, value: string) => void;
  onRowFocus: (rowIndex: number) => void;
};

/** Scrollable editable table body for PdfReviewGrid. */
export function PdfReviewGridTable({
  header,
  dataRows,
  cellFlags,
  onEditCell,
  onRowFocus,
}: Readonly<Props>): ReactNode {
  return (
    <Box className={css.tableScroll}>
      <Table withTableBorder withColumnBorders striped>
        <Table.Thead>
          <Table.Tr>
            {header.map((name, columnIndex) => {
              return (
                <Table.Th key={`${name}-${columnIndex}`}>{name}</Table.Th>
              );
            })}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {dataRows.map((row, rowIndex) => {
            return (
              <PdfReviewGridRow
                key={rowIndex}
                row={row}
                rowIndex={rowIndex}
                header={header}
                cellFlags={cellFlags}
                onEditCell={onEditCell}
                onRowFocus={onRowFocus}
              />
            );
          })}
        </Table.Tbody>
      </Table>
    </Box>
  );
}
