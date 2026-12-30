import {
  type OrthogonalGridCell,
  OrthogonalGrid,
} from "../../geometry/OrthogonalGrid/OrthogonalGrid";
import { GRID } from "./groupingPlaces";

/**
 * The border of a zone along the edges of its squares, holes included. While
 * it is being drawn, every edge grows from its own start, so the pen never
 * leaves the edges the border will stand on.
 */
export function getBorderPathFromCells({
  cells,
  progress,
}: Readonly<{
  cells: readonly OrthogonalGridCell[];
  /** How much of every edge is there, from 0 to 1. */
  progress: number;
}>): string {
  const path = OrthogonalGrid.getOutlineFromCells({
    cells,
    origin: { x: GRID.x, y: GRID.y },
    cellWidth: GRID.cell,
    cellHeight: GRID.cell,
  });
  return progress === 1
    ? path
    : path.replace(/([hv])([\d.]+)/g, (_edge, direction, length) => {
        return `${direction}${Number(length) * progress}`;
      });
}
