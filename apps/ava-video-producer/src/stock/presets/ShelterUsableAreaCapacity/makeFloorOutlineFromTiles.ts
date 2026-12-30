import { OrthogonalGrid } from "../../geometry/OrthogonalGrid/OrthogonalGrid";
import { FLOOR } from "./shelterPlaces.constants";
import type { Input } from "./ShelterUsableAreaCapacity.schema";
/** Preserve the gross perimeter and real holes in the scene's floor grid. */
export function makeFloorOutlineFromTiles(
  tiles: Readonly<Input["floorTiles"]>,
): string {
  return OrthogonalGrid.getOutlineFromCells({
    cells: tiles,
    origin: { x: FLOOR.x, y: FLOOR.y },
    cellWidth: FLOOR.tileWidth,
    cellHeight: FLOOR.tileHeight,
  });
}
