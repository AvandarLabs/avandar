import { getCapacityFromFloorTiles } from "../getCapacityFromFloorTiles";
import {
  SHELTER_UNIT_HALF_STROKE,
  type ShelterFramePose,
  type ShelterThemeMetrics,
  type ShelterTilePose,
} from "../ShelterUsableAreaCapacityTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ShelterUsableAreaCapacity.schema";

const UNIT = SHELTER_UNIT_HALF_STROKE;

function _getTileExposedEdges(
  tile: Readonly<Input["floorTiles"][number]>,
  occupied: ReadonlySet<string>,
  half: number,
): StockObstacleBox[] {
  const x = 60 + tile.column * 82;
  const y = 145 + tile.row * 62;
  const edges: ReadonlyArray<{ exposed: boolean; box: StockObstacleBox }> = [
    {
      exposed: !occupied.has(`${tile.column},${tile.row - 1}`),
      box: { xMin: x, xMax: x + 82, yMin: y - half, yMax: y + half },
    },
    {
      exposed: !occupied.has(`${tile.column + 1},${tile.row}`),
      box: { xMin: x + 82 - half, xMax: x + 82 + half, yMin: y, yMax: y + 62 },
    },
    {
      exposed: !occupied.has(`${tile.column},${tile.row + 1}`),
      box: { xMin: x, xMax: x + 82, yMin: y + 62 - half, yMax: y + 62 + half },
    },
    {
      exposed: !occupied.has(`${tile.column - 1},${tile.row}`),
      box: { xMin: x - half, xMax: x + half, yMin: y, yMax: y + 62 },
    },
  ];
  return edges
    .filter((edge) => {
      return edge.exposed;
    })
    .map((edge) => {
      return edge.box;
    });
}

function _getGrossOutlineBoxes(
  tiles: Readonly<Input["floorTiles"]>,
  defaultHalf: number,
): StockObstacleBox[] {
  const occupied = new Set(
    tiles.map((tile) => {
      return `${tile.column},${tile.row}`;
    }),
  );
  return tiles.flatMap((tile) => {
    return _getTileExposedEdges(tile, occupied, defaultHalf);
  });
}

function _getPlaceDivisionBoxes(
  input: Readonly<Input>,
  divisionHalf: number,
): StockObstacleBox[] {
  const values = getCapacityFromFloorTiles(input);
  const stripWidth = (360 * values.sleeping.length) / input.floorTiles.length;
  return Array.from({ length: values.equivalents + 1 }, (_unused, index) => {
    const tickX =
      60 +
      (values.usable === 0
        ? 0
        : ((index * input.illustrativeAreaPerPlace) / values.usable) *
          stripWidth);
    return {
      xMin: tickX - divisionHalf,
      xMax: tickX + divisionHalf,
      yMin: 388,
      yMax: 416,
    };
  });
}

/** Returns bounding boxes for one tile's rect and optional cutaway lip. */
export function getShelterTileBoxes(
  tile: Readonly<ShelterTilePose>,
): StockObstacleBox[] {
  const rectBox: StockObstacleBox = {
    xMin: tile.x - UNIT,
    xMax: tile.x + tile.width + UNIT,
    yMin: tile.y - UNIT,
    yMax: tile.y + tile.height + UNIT,
  };
  if (tile.isSleeping || tile.lift <= 0) {
    return [rectBox];
  }
  return [
    rectBox,
    {
      xMin: tile.x - UNIT,
      xMax: tile.x + 82 + UNIT,
      yMin: tile.y + tile.height,
      yMax: tile.y + tile.height + tile.lift + UNIT,
    },
  ];
}

/**
 * Returns obstacle boxes visible at `pose` for `shelter-usable-area-capacity`,
 * including gross outline, all floor tiles, cutaway lips, and place divisions.
 */
export function getShelterPoseObstacles(
  input: Readonly<Input>,
  pose: Readonly<ShelterFramePose>,
  metrics: Readonly<ShelterThemeMetrics>,
): StockObstacleBox[] {
  return [
    ...(input.keepGrossOutline || pose.frame < 36
      ? _getGrossOutlineBoxes(input.floorTiles, metrics.defaultHalf)
      : []),
    ...pose.tiles.flatMap(getShelterTileBoxes),
    ...(pose.reveal > 0
      ? _getPlaceDivisionBoxes(input, metrics.divisionHalf)
      : []),
  ];
}
