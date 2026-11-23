import type { Input } from "./SpatialGridBinning.schema";
/** Intrinsic ledger cell geometry before motion. */
type GridCell = Readonly<{
  index: number;
  column: number;
  row: number;
  count: number;
  x: number;
  y: number;
  width: number;
  height: number;
}>;
/** Source observation and its intrinsic transfer endpoints. */
type GridPoint = Input["points"][number] &
  Readonly<{
    index: number;
    cell: number;
    sourceX: number;
    sourceY: number;
    targetX: number;
    targetY: number;
  }>;
/** Exact assignments and source/destination geometry, before motion. */
export function getGridGeometry(
  input: Input,
): Readonly<{ cells: readonly GridCell[]; points: readonly GridPoint[] }> {
  const { columns, rows } = input.grid;
  const assignments = input.points.map((point) => {
    return (
      Math.min(rows - 1, Math.floor((point.y / 100) * rows)) * columns +
      Math.min(columns - 1, Math.floor((point.x / 100) * columns))
    );
  });
  const cells = Array.from({ length: columns * rows }, (_, index) => {
    return {
      index,
      column: index % columns,
      row: Math.floor(index / columns),
      count: assignments.filter((cell) => {
        return cell === index;
      }).length,
      x: 450 + ((index % columns) * 420) / columns,
      y: 164 + (Math.floor(index / columns) * 300) / rows,
      width: 420 / columns,
      height: 300 / rows,
    };
  });
  const points = input.points.map((point, index) => {
    const cell = assignments[index];
    const rank = assignments.slice(0, index).filter((assigned) => {
      return assigned === cell;
    }).length;
    return {
      ...point,
      index,
      cell,
      sourceX: 48 + point.x * 3.3,
      sourceY: 164 + point.y * 3.3,
      targetX: cells[cell].x + 20 + (rank % 4) * 26,
      targetY: cells[cell].y + 52 + Math.floor(rank / 4) * 18,
    };
  });
  return { cells, points };
}
