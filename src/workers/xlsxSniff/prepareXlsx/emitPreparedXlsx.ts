import { makeObjectFromEntries } from "@avandar/utils";
import { makeXlsxCsvWriter } from "./makeXlsxCsvWriter/makeXlsxCsvWriter";
import { XlsxCellEvidence } from "./XlsxCellEvidence";
import type { XlsxSparseRows } from "../xlsxCalendar/readXlsxRows";
import type {
  DuckDbColumnSchema,
  UnknownRow,
} from "@/clients/DuckDbClient/DuckDbClient.types";

type EmitTable = {
  left: number;
  firstData: number;
  end: number;
  columns: DuckDbColumnSchema[];
  date1904: boolean;
};

function _normalizedRowValues({
  rows,
  index,
  table,
}: {
  rows: XlsxSparseRows;
  index: number;
  table: EmitTable;
}): unknown[] {
  return table.columns.map((column, columnIndex) => {
    const cell = rows.get(index)?.get(table.left + columnIndex);
    if (!XlsxCellEvidence.isXlsxCellPresent(cell)) {
      return null;
    }
    return XlsxCellEvidence.getNormalizedXlsxCellValueFromCell({
      cell,
      column,
      date1904: table.date1904,
    });
  });
}

function _appendCsvRow({
  writer,
  values,
}: {
  writer: ReturnType<typeof makeXlsxCsvWriter>;
  values: readonly unknown[];
}): void {
  values.forEach((value, columnIndex) => {
    if (columnIndex) {
      writer.append(",");
    }
    if (value !== null) {
      writer.append(`"${String(value).replaceAll('"', '""')}"`);
    }
  });
  writer.append("\n");
}

type EmitPreparedRowOptions = {
  rows: XlsxSparseRows;
  index: number;
  table: EmitTable;
  writer: ReturnType<typeof makeXlsxCsvWriter>;
  previewRows: UnknownRow[];
  previewLimit: number;
};

function _emitPreparedRow({
  rows,
  index,
  table,
  writer,
  previewRows,
  previewLimit,
}: EmitPreparedRowOptions): void {
  const values = _normalizedRowValues({ rows, index, table });
  _appendCsvRow({ writer, values });
  if (previewRows.length < previewLimit) {
    previewRows.push(
      makeObjectFromEntries(
        table.columns.map((column, columnIndex) => {
          return [column.column_name, values[columnIndex]];
        }),
      ),
    );
  }
}

/**
 * Writes normalized CSV and preview rows for a scanned workbook table.
 *
 * Called only by `prepareXlsx`.
 */
export function emitPreparedXlsx({
  rows,
  table,
  previewLimit,
}: {
  rows: XlsxSparseRows;
  table: EmitTable;
  previewLimit: number;
}): { previewRows: UnknownRow[]; csvFile: File } {
  const previewRows: UnknownRow[] = [];
  const writer = makeXlsxCsvWriter();
  Array.from({ length: table.end - table.firstData }, (_, offset) => {
    return table.firstData + offset;
  }).forEach((index) => {
    _emitPreparedRow({
      rows,
      index,
      table,
      writer,
      previewRows,
      previewLimit,
    });
  });
  return { previewRows, csvFile: writer.finish() };
}
