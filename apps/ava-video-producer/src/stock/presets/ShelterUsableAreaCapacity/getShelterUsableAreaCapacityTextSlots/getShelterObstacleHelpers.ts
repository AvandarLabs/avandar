import { getCapacityFromFloorTiles } from "../getCapacityFromFloorTiles";
import {
  SHELTER_UNIT_HALF_STROKE,
  type ShelterFramePose,
  type ShelterMotionKind,
  type ShelterThemeMetrics,
  type ShelterTilePose,
} from "../ShelterUsableAreaCapacityTextGeometry";
import type { Input } from "../ShelterUsableAreaCapacity.schema";
import type { ShelterObstacle } from "./clearShelterObstacleBands";

const UNIT = SHELTER_UNIT_HALF_STROKE;

function _createEdgeObstacle(
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
): ShelterObstacle {
  return { box: { xMin, xMax, yMin, yMax }, kind: "shape", motions: [] };
}

function _getTileExposedEdges(
  tile: Readonly<Input["floorTiles"][number]>,
  occupied: ReadonlySet<string>,
  half: number,
): ShelterObstacle[] {
  const x = 60 + tile.column * 82;
  const y = 145 + tile.row * 62;
  const candidates: ReadonlyArray<readonly [boolean, ShelterObstacle]> = [
    [
      !occupied.has(`${tile.column},${tile.row - 1}`),
      _createEdgeObstacle(x - half, x + 82 + half, y - half, y + half),
    ],
    [
      !occupied.has(`${tile.column + 1},${tile.row}`),
      _createEdgeObstacle(
        x + 82 - half,
        x + 82 + half,
        y - half,
        y + 62 + half,
      ),
    ],
    [
      !occupied.has(`${tile.column},${tile.row + 1}`),
      _createEdgeObstacle(
        x - half,
        x + 82 + half,
        y + 62 - half,
        y + 62 + half,
      ),
    ],
    [
      !occupied.has(`${tile.column - 1},${tile.row}`),
      _createEdgeObstacle(x - half, x + half, y - half, y + 62 + half),
    ],
  ];
  return candidates
    .filter(([isExposed]) => {
      return isExposed;
    })
    .map(([_isExposed, obstacle]) => {
      return obstacle;
    });
}

function _getGrossOutlineObstacles(
  tiles: Readonly<Input["floorTiles"]>,
  defaultHalf: number,
): ShelterObstacle[] {
  const occupied = new Set(
    tiles.map((tile) => {
      return `${tile.column},${tile.row}`;
    }),
  );
  return tiles.flatMap((tile) => {
    return _getTileExposedEdges(tile, occupied, defaultHalf);
  });
}

/** Returns place-division tick obstacles revealed once `reveal > 0`. */
export function getShelterPlaceDivisionObstacles(
  input: Readonly<Input>,
  divisionHalf: number,
): ShelterObstacle[] {
  const values = getCapacityFromFloorTiles(input);
  const stripWidth = (360 * values.sleeping.length) / input.floorTiles.length;
  return Array.from(
    { length: values.equivalents + 1 },
    (_unused, index): ShelterObstacle => {
      const tickX =
        60 +
        (values.usable === 0
          ? 0
          : ((index * input.illustrativeAreaPerPlace) / values.usable) *
            stripWidth);
      return {
        box: {
          xMin: tickX - divisionHalf,
          xMax: tickX + divisionHalf,
          yMin: 388,
          yMax: 416,
        },
        kind: "shape",
        motions: ["reveal"],
      };
    },
  );
}

/** Returns tagged obstacles for one tile's rect and optional cutaway lip. */
export function getShelterTileBoxes(
  tile: Readonly<ShelterTilePose>,
  unroll: number,
): ShelterObstacle[] {
  const isMoving = tile.isSleeping ? unroll !== 0 : tile.lift !== 0;
  const motions: readonly ShelterMotionKind[] = isMoving ? ["entrance"] : [];
  const rectObstacle: ShelterObstacle = {
    box: {
      xMin: tile.x - UNIT,
      xMax: tile.x + tile.width + UNIT,
      yMin: tile.y - UNIT,
      yMax: tile.y + tile.height + UNIT,
    },
    kind: "box",
    motions,
  };
  if (tile.isSleeping || tile.lift === 0) {
    return [rectObstacle];
  }
  return [
    rectObstacle,
    {
      box: {
        xMin: tile.x - UNIT,
        xMax: tile.x + 82 + UNIT,
        yMin:
          Math.min(tile.y + tile.height, tile.y + tile.height + tile.lift) -
          UNIT,
        yMax:
          Math.max(tile.y + tile.height, tile.y + tile.height + tile.lift) +
          UNIT,
      },
      kind: "shape",
      motions: ["entrance"],
    },
  ];
}

/**
 * Returns tagged obstacles visible at `pose` for shelter capacity, including
 * gross outline, all floor tiles, cutaway lips, and place divisions.
 */
export function getShelterPoseObstacles(
  input: Readonly<Input>,
  pose: Readonly<ShelterFramePose>,
  metrics: Readonly<ShelterThemeMetrics>,
): ShelterObstacle[] {
  return [
    ...(input.keepGrossOutline || pose.frame < 36
      ? _getGrossOutlineObstacles(input.floorTiles, metrics.defaultHalf)
      : []),
    ...pose.tiles.flatMap((tile) => {
      return getShelterTileBoxes(tile, pose.unroll);
    }),
    ...(pose.reveal > 0
      ? getShelterPlaceDivisionObstacles(input, metrics.divisionHalf)
      : []),
  ];
}
