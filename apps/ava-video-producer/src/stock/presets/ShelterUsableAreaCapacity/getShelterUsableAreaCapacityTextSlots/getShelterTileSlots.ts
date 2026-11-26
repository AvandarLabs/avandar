import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SHELTER_CAPACITY_ITEM,
  SHELTER_UNIT_HALF_STROKE,
  createShelterNeighbor,
  getShelterSlotDiagnostic,
  type ShelterFramePose,
  type ShelterMotionKind,
  type ShelterSlotDiagnostic,
  type ShelterThemeMetrics,
} from "../ShelterUsableAreaCapacityTextGeometry";
import {
  clearShelterObstacleBands,
  doesShelterCategoryContribute,
  doesShelterMotionStrictlyTighten,
  type ShelterObstacle,
} from "./clearShelterObstacleBands";
import {
  getShelterPlaceDivisionObstacles,
  getShelterTileBoxes,
} from "./getShelterObstacleHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ShelterUsableAreaCapacity.schema";

/** Context shared when clearing excluded-tile role-number slots. */
export type ShelterTileClearContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  timeline: readonly ShelterFramePose[];
  metrics: Readonly<ShelterThemeMetrics>;
  foregroundTextBands: readonly StockSlotLineBox[];
};

const UNIT = SHELTER_UNIT_HALF_STROKE;
const SHELTER_MOTION_KINDS: readonly ShelterMotionKind[] = [
  "entrance",
  "reveal",
];
const ROLE_NUMBER_BY_ROLE: Readonly<
  Record<Input["floorTiles"][number]["role"], string>
> = {
  sleeping: "1",
  circulation: "2",
  storage: "3",
  closed: "4",
};

function _intersectCanvasYPoses(
  initial: Readonly<StockTextRectangle>,
  timeline: readonly ShelterFramePose[],
): StockTextRectangle {
  return timeline.reduce<StockTextRectangle>((current, pose) => {
    return getIntersectedStockBounds(current, {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y + pose.lift,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, initial);
}

function _createOwnTileBorderObstacles(
  tileX: number,
  tileY: number,
): ShelterObstacle[] {
  const borders: ReadonlyArray<readonly [number, number, number, number]> = [
    [tileX - UNIT, tileX + 82 + UNIT, tileY - UNIT, tileY + UNIT],
    [tileX - UNIT, tileX + 82 + UNIT, tileY + 62 - UNIT, tileY + 62 + UNIT],
    [tileX - UNIT, tileX + UNIT, tileY - UNIT, tileY + 62 + UNIT],
    [tileX + 82 - UNIT, tileX + 82 + UNIT, tileY - UNIT, tileY + 62 + UNIT],
  ];
  return borders.map(([xMin, xMax, yMin, yMax]): ShelterObstacle => {
    return { box: { xMin, xMax, yMin, yMax }, kind: "box", motions: [] };
  });
}

function _shiftObstacleY(
  obstacle: Readonly<ShelterObstacle>,
  lift: number,
): ShelterObstacle {
  return {
    ...obstacle,
    box: {
      xMin: obstacle.box.xMin,
      xMax: obstacle.box.xMax,
      yMin: obstacle.box.yMin + lift,
      yMax: obstacle.box.yMax + lift,
    },
  };
}

function _getShiftedForegroundObstacles(
  context: Readonly<ShelterTileClearContext>,
  index: number,
): ShelterObstacle[] {
  const divisions = getShelterPlaceDivisionObstacles(
    context.input,
    context.metrics.divisionHalf,
  );
  return context.timeline.flatMap((pose) => {
    const laterTiles = pose.tiles.slice(index + 1).flatMap((other) => {
      return getShelterTileBoxes(other, pose.unroll).map((obstacle) => {
        return _shiftObstacleY(obstacle, pose.lift);
      });
    });
    const shiftedDivisions =
      pose.reveal > 0
        ? divisions.map((obstacle) => {
            return _shiftObstacleY(obstacle, pose.lift);
          })
        : [];
    const shiftedText: ShelterObstacle[] = context.foregroundTextBands.map(
      (band) => {
        return {
          box: {
            xMin: band.xMin,
            xMax: band.xMax,
            yMin: band.yMin + pose.lift,
            yMax: band.yMax + pose.lift,
          },
          kind: "static",
          motions: pose.lift !== 0 ? ["entrance"] : [],
        };
      },
    );
    return [...laterTiles, ...shiftedDivisions, ...shiftedText];
  });
}

function _getTileTighteningMotions(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  poseCanvasBase: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly ShelterObstacle[],
): ShelterMotionKind[] {
  return SHELTER_MOTION_KINDS.filter((kind) => {
    const startRect = kind === "entrance" ? baseRect : poseCanvasBase;
    const withoutKind = clearShelterObstacleBands(
      bands,
      startRect,
      obstacles.filter((obstacle) => {
        return !obstacle.motions.some((motionKind) => {
          return motionKind === kind;
        });
      }),
    );
    return doesShelterMotionStrictlyTighten(withoutKind, allRect);
  });
}

type TileDiagnosticOptions = Readonly<{
  slot: Readonly<WrappedTextSlot>;
  theme: ResolvedVideoTheme;
  bands: readonly StockSlotLineBox[];
  baseRect: Readonly<StockTextRectangle>;
  poseCanvasBase: Readonly<StockTextRectangle>;
  allRect: Readonly<StockTextRectangle>;
  obstacles: readonly ShelterObstacle[];
}>;

function _filterTileObstacles(
  obstacles: readonly ShelterObstacle[],
  kind: "box" | "shape",
): ShelterObstacle[] {
  return obstacles.filter((obstacle) => {
    return obstacle.kind === kind;
  });
}

function _getTileSlotDiagnostic(
  options: TileDiagnosticOptions,
): ShelterSlotDiagnostic | undefined {
  const { slot, theme, bands, baseRect, poseCanvasBase, allRect, obstacles } =
    options;
  const boxRect = clearShelterObstacleBands(
    bands,
    poseCanvasBase,
    _filterTileObstacles(obstacles, "box"),
  );
  const shapeRect = clearShelterObstacleBands(
    bands,
    poseCanvasBase,
    _filterTileObstacles(obstacles, "shape"),
  );
  const motionKinds = _getTileTighteningMotions(
    bands,
    baseRect,
    poseCanvasBase,
    allRect,
    obstacles,
  );
  return getShelterSlotDiagnostic({
    theme,
    boxNeighbor: doesShelterCategoryContribute(poseCanvasBase, allRect, boxRect)
      ? createShelterNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: doesShelterCategoryContribute(
      poseCanvasBase,
      allRect,
      shapeRect,
    )
      ? createShelterNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createShelterNeighbor(slot.slotId, `motion.${motionKinds[0]}.easing`)
        : undefined,
  });
}

/** Declares base role-number slots for excluded (non-sleeping) floor tiles. */
export function getShelterTileSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return input.floorTiles.flatMap((tile, index) => {
    if (tile.role === "sleeping") {
      return [];
    }
    const tileX = 60 + tile.column * 82;
    const tileY = 145 + tile.row * 62;
    return [
      getStockLabelSlot(
        theme,
        SHELTER_CAPACITY_ITEM,
        ["floorTiles", index, "roleNumber"],
        ROLE_NUMBER_BY_ROLE[tile.role],
        tileX + 32,
        tileY + 36,
        30,
        16,
        1,
      ),
    ];
  });
}

/** Clears one excluded-tile role-number slot post-clearance. */
export function clearShelterTileSlot(
  slot: Readonly<WrappedTextSlot>,
  index: number,
  context: Readonly<ShelterTileClearContext>,
): WrappedTextSlot {
  const tile = context.input.floorTiles[index];
  const tileX = 60 + tile.column * 82;
  const tileY = 145 + tile.row * 62;
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const poseCanvasBase = _intersectCanvasYPoses(baseRect, context.timeline);
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(
        poseCanvasBase,
        poseCanvasBase,
      ),
    };
  }
  const bands = getStockSlotLineBounds(slot);
  const obstacles = [
    ..._createOwnTileBorderObstacles(tileX, tileY),
    ..._getShiftedForegroundObstacles(context, index),
  ];
  const allRect = clearShelterObstacleBands(bands, poseCanvasBase, obstacles);
  const diagnostic = _getTileSlotDiagnostic({
    slot,
    theme: context.theme,
    bands,
    baseRect,
    poseCanvasBase,
    allRect,
    obstacles,
  });
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}
