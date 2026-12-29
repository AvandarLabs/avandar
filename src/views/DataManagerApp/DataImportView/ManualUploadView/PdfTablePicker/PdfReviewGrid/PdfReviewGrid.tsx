import { Stack } from "@mantine/core";
import { PdfReviewGridAlerts } from "./PdfReviewGridAlerts";
import { PdfReviewGridCellFlagsList } from "./PdfReviewGridCellFlagsList";
import { PdfReviewGridTable } from "./PdfReviewGridTable";
import type {
  BBox,
  ExtractedTable,
  PdfCellFlag,
} from "@/workers/pdfSniff/pdfSniff.types";
import type { ReactNode } from "react";
import { prop } from "@avandar/utils";

type Props = {
  table: ExtractedTable;
  onTableChange: (table: ExtractedTable) => void;
  onRowFocus: (provenance: { page: number; bbox: BBox }) => void;
};

/** A flag with `rowIndex: -1` describes the whole region, not a single cell. */
function _isRegionFlag(flag: PdfCellFlag): boolean {
  return flag.rowIndex < 0;
}

function _editTableCell({
  table,
  rowIndex,
  columnIndex,
  value,
}: {
  table: ExtractedTable;
  rowIndex: number;
  columnIndex: number;
  value: string;
}): ExtractedTable {
  const cells = table.cells.map((row) => {
    return [...row];
  });
  cells[rowIndex + table.headerRows]![columnIndex] = value;
  return {
    ...table,
    cells,
    // An edited row is reviewed by definition; region-level flags survive.
    flags: table.flags.filter((flag) => {
      return _isRegionFlag(flag) || flag.rowIndex !== rowIndex;
    }),
  };
}

function _splitReviewFlags(flags: readonly PdfCellFlag[]): {
  cellFlags: PdfCellFlag[];
  regionFlags: PdfCellFlag[];
  flaggedRowCount: number;
} {
  const cellFlags = flags.filter((flag) => {
    return !_isRegionFlag(flag);
  });
  const regionFlags = flags.filter(_isRegionFlag);
  const flaggedRowCount = new Set(
    cellFlags.map(prop("rowIndex")),
  ).size;
  return { cellFlags, regionFlags, flaggedRowCount };
}

/**
 * Editable view of one region's extraction, with uncertain cells marked and
 * each row linked back to its origin on the rendered PDF page.
 */
export function PdfReviewGrid({
  table,
  onTableChange,
  onRowFocus,
}: Readonly<Props>): ReactNode {
  const header = table.cells[0] ?? [];
  const dataRows = table.cells.slice(table.headerRows);
  const { cellFlags, regionFlags, flaggedRowCount } = _splitReviewFlags(
    table.flags,
  );

  return (
    <Stack gap="sm">
      <PdfReviewGridAlerts
        flaggedRowCount={flaggedRowCount}
        totalRowCount={dataRows.length}
        regionFlags={regionFlags}
      />
      <PdfReviewGridTable
        header={header}
        dataRows={dataRows}
        cellFlags={cellFlags}
        onEditCell={(rowIndex, columnIndex, nextValue) => {
          onTableChange(
            _editTableCell({ table, rowIndex, columnIndex, value: nextValue }),
          );
        }}
        onRowFocus={(rowIndex) => {
          const provenance = table.rowProvenance[rowIndex];
          if (provenance) {
            onRowFocus(provenance);
          }
        }}
      />
      <PdfReviewGridCellFlagsList cellFlags={cellFlags} />
    </Stack>
  );
}
