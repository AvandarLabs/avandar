import { COLUMN_TOLERANCE, deriveColumns } from "../../deriveColumns";
import { groupLines } from "../../groupLines/groupLines";
import { normalizeCellValue } from "../../normalizeCellValue/normalizeCellValue";
import type {
  BBox,
  ExtractedTable,
  RegionGeometry,
  TextLine,
} from "../../pdfSniff.types";

/** Fewer than this many lines is not a table. */
const MIN_ROWS = 2;

function _findColumnIndex({
  itemX,
  columns,
}: {
  itemX: number;
  columns: readonly number[];
}): number {
  // The rightmost column at or left of the item, so a value indented
  // slightly inside its column still lands in it.
  return columns.reduce((columnIndex, columnX, idx) => {
    return itemX >= columnX - COLUMN_TOLERANCE ? idx : columnIndex;
  }, 0);
}

function _buildRowCells({
  line,
  columns,
}: {
  line: TextLine;
  columns: readonly number[];
}): string[] {
  const rowCells = Array.from({ length: columns.length }, () => {
    return "";
  });
  line.items.forEach((item) => {
    const columnIndex = _findColumnIndex({ itemX: item.x, columns });
    const existing = rowCells[columnIndex]!;
    rowCells[columnIndex] =
      existing === "" ? item.text : `${existing} ${item.text}`;
  });
  return rowCells.map((value) => {
    return normalizeCellValue(value);
  });
}

function _buildRowProvenance({
  lines,
  headerRows,
  pageIndex,
}: {
  lines: readonly TextLine[];
  headerRows: number;
  pageIndex: number;
}): Array<{ page: number; bbox: BBox }> {
  return lines.slice(headerRows).map((line) => {
    const xs = line.items.flatMap((item) => {
      return [item.x, item.x + item.width];
    });
    return {
      page: pageIndex,
      bbox: [
        Math.min(...xs),
        line.y,
        Math.max(...xs),
        line.y + (line.items[0]?.height ?? 10),
      ] as BBox,
    };
  });
}

/**
 * Reads a region of aligned cells into rows and columns.
 *
 * Takes a grid from `options` when one is available, because a detector that
 * drew an outline for the user has already committed to specific boundaries,
 * and silently re-deriving different ones would produce a table that does not
 * match the picture they approved.
 */
export function extractGridTable(
  region: RegionGeometry,
  options: {
    regionId: string;
    gridX?: readonly number[];
    headerRows?: number;
  },
): ExtractedTable {
  const lines = groupLines(region.textItems);
  const columns =
    options.gridX && options.gridX.length > 0
      ? [...options.gridX]
      : deriveColumns(lines);

  if (lines.length < MIN_ROWS || columns.length < 2) {
    return {
      regionId: options.regionId,
      cells: [],
      headerRows: 0,
      flags: [],
      extractedBy: "rules",
      rowProvenance: [],
    };
  }

  const cells = lines.map((line) => {
    return _buildRowCells({ line, columns });
  });
  const headerRows = options.headerRows ?? 1;

  return {
    regionId: options.regionId,
    cells,
    headerRows,
    flags: [],
    extractedBy: "rules",
    rowProvenance: _buildRowProvenance({
      lines,
      headerRows,
      pageIndex: region.pageIndex,
    }),
  };
}
