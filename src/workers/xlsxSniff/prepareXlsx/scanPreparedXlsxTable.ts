import { XlsxCellEvidence } from "./XlsxCellEvidence";
import type { XlsxSparseRows } from "../xlsxCalendar/readXlsxRows";
import type { ColumnEvidence } from "./XlsxCellEvidence";
import type * as XLSX from "xlsx";

/** Bounds, evidence, and row counts for one selected workbook table. */
export type PreparedXlsxTable = {
  left: number;
  firstData: number;
  end: number;
  rowCount: number;
  width: number;
  evidence: Map<number, ColumnEvidence>;
  date1904: boolean;
};

function _scanRow({
  row,
  evidence,
  date1904,
}: {
  date1904: boolean;
  row: ReadonlyMap<number, XLSX.CellObject> | undefined;
  evidence: Map<number, ColumnEvidence> | undefined;
}) {
  let left = Infinity;
  let right = -1;
  row?.forEach((cell, index) => {
    if (!XlsxCellEvidence.isXlsxCellPresent(cell)) {
      return;
    }
    left = Math.min(left, index);
    right = Math.max(right, index);
    if (evidence) {
      evidence.set(
        index,
        XlsxCellEvidence.addXlsxColumnEvidence({
          previous: evidence.get(index),
          cell,
          date1904,
        }),
      );
    }
  });
  return right < 0 ? undefined : { left, right };
}

/**
 * Finds the populated table bounds and column evidence for a worksheet.
 *
 * Called only by `prepareXlsx`.
 */
export function scanPreparedXlsxTable({
  rows,
  first,
  hasHeader,
  date1904,
}: {
  date1904: boolean;
  rows: XlsxSparseRows;
  first: number;
  hasHeader: boolean;
}): PreparedXlsxTable {
  const firstData = first + Number(hasHeader);
  let left = Infinity;
  let right = -1;
  let end = firstData;
  const evidence = new Map<number, ColumnEvidence>();
  const scan = (rowIndex: number): boolean => {
    const bounds = _scanRow({
      row: rows.get(rowIndex),
      date1904,
      evidence: rowIndex >= firstData ? evidence : undefined,
    });
    if (!bounds) {
      return false;
    }
    left = Math.min(left, bounds.left);
    right = Math.max(right, bounds.right);
    return true;
  };
  if (hasHeader) {
    scan(first);
  }
  // Stop at the first missing data row, independent of used-range padding.
  while (scan(end)) {
    end++;
  }
  return {
    left,
    firstData,
    end,
    rowCount: end - firstData,
    width: end > firstData ? right - left + 1 : 0,
    evidence,
    date1904,
  };
}
