import {
  ColumnWidths,
  MAX_ROW_COLUMNS,
} from "@/views/DataPageView/layout/ColumnWidths/ColumnWidths";
import { PageRows } from "@/views/DataPageView/layout/PageRows/PageRows";
import type { SnapPoint } from "@/views/DataPageView/layout/ColumnWidths/ColumnWidths";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

/** The rows of a page or box, by where they start. */
function _getRows(options: {
  doc: ProseMirrorNode;
  rowPosition: number;
}): Array<{ row: ProseMirrorNode; position: number }> {
  const $row = options.doc.resolve(options.rowPosition);
  const rows: Array<{ row: ProseMirrorNode; position: number }> = [];
  $row.parent.forEach((node, offset) => {
    if (node.type.name === "row") {
      rows.push({ row: node, position: $row.start() + offset });
    }
  });
  return rows;
}

/**
 * The gaps of the nearest row above and the nearest one below, past any text
 * and single blocks between them, for a gap to line up with. A gap that both
 * of them have is one stop that names both. A row with more columns than can
 * be made is drawn by another rule, so it neither gives nor takes stops.
 */
export function getNearbyRowStopsFromDocument(
  options: Readonly<{
    doc: ProseMirrorNode;
    rowPosition: number;

    /** Whether the row at a position is close enough on screen. */
    isNear: (rowPosition: number) => boolean;
  }>,
): SnapPoint[] {
  const { doc, rowPosition, isNear } = options;
  const rows = _getRows({ doc, rowPosition });
  const index = rows.findIndex(({ position }) => {
    return position === rowPosition;
  });
  const isDense = (row: ProseMirrorNode) => {
    return row.childCount > MAX_ROW_COLUMNS;
  };
  const positionsByBoundary = new Map<number, number[]>();
  const nearbyRows = [rows[index - 1], rows[index + 1]];
  (isDense(rows[index]!.row) ? [] : nearbyRows).forEach((nearby) => {
    if (!nearby || isDense(nearby.row) || !isNear(nearby.position)) {
      return;
    }
    const widths = PageRows.getColumnWidths(nearby.row);
    ColumnWidths.getBoundaries(widths).forEach((boundary) => {
      const positions = positionsByBoundary.get(boundary) ?? [];
      positionsByBoundary.set(boundary, [...positions, nearby.position]);
    });
  });
  return [...positionsByBoundary].map(([boundary, rowPositions]) => {
    return { boundary, source: "row", rowPositions };
  });
}
