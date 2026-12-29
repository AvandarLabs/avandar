import { Table } from "@mantine/core";
import { PdfReviewGridCell } from "./PdfReviewGridCell";
import type { PdfCellFlag } from "@/workers/pdfSniff/pdfSniff.types";
import type { ReactNode } from "react";

type Props = {
  row: readonly string[];
  rowIndex: number;
  header: readonly string[];
  cellFlags: readonly PdfCellFlag[];
  onEditCell: (rowIndex: number, columnIndex: number, value: string) => void;
  onRowFocus: (rowIndex: number) => void;
};

function _findCellFlagDetail({
  cellFlags,
  rowIndex,
  columnIndex,
}: {
  cellFlags: readonly PdfCellFlag[];
  rowIndex: number;
  columnIndex: number;
}): string | undefined {
  return cellFlags.find((flag) => {
    return flag.rowIndex === rowIndex && flag.columnIndex === columnIndex;
  })?.detail;
}

/** One editable data row inside PdfReviewGrid. */
export function PdfReviewGridRow({
  row,
  rowIndex,
  header,
  cellFlags,
  onEditCell,
  onRowFocus,
}: Readonly<Props>): ReactNode {
  return (
    <Table.Tr
      onClick={() => {
        onRowFocus(rowIndex);
      }}
    >
      {row.map((value, columnIndex) => {
        return (
          <PdfReviewGridCell
            key={columnIndex}
            rowIndex={rowIndex}
            columnIndex={columnIndex}
            columnHeader={header[columnIndex]}
            value={value}
            flagDetail={_findCellFlagDetail({
              cellFlags,
              rowIndex,
              columnIndex,
            })}
            onChange={(nextValue) => {
              onEditCell(rowIndex, columnIndex, nextValue);
            }}
            onFocus={() => {
              onRowFocus(rowIndex);
            }}
          />
        );
      })}
    </Table.Tr>
  );
}
