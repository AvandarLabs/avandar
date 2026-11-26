import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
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
} from "../ShelterUsableAreaCapacityTextGeometry";
import { getShelterTileBoxes } from "./getShelterObstacleHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ShelterUsableAreaCapacity.schema";

type ShelterTileSlotOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  timeline: readonly ShelterFramePose[];
};

const ROLE_ORDER = ["sleeping", "circulation", "storage", "closed"] as const;
const UNIT = SHELTER_UNIT_HALF_STROKE;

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

function _getLaterTileObstacles(
  timeline: readonly ShelterFramePose[],
  index: number,
) {
  return timeline.flatMap((pose) => {
    return pose.tiles.slice(index + 1).flatMap((other) => {
      return getShelterTileBoxes(other).map((box) => {
        return {
          xMin: box.xMin,
          xMax: box.xMax,
          yMin: box.yMin + pose.lift,
          yMax: box.yMax + pose.lift,
        };
      });
    });
  });
}

function _buildExcludedTileSlot(
  tile: Readonly<Input["floorTiles"][number]>,
  index: number,
  options: Readonly<ShelterTileSlotOptions>,
  diagnostic: ReturnType<typeof getShelterSlotDiagnostic>,
): WrappedTextSlot {
  const tileX = 60 + tile.column * 82;
  const tileY = 145 + tile.row * 62;
  const baseSlot = getStockLabelSlot(
    options.theme,
    SHELTER_CAPACITY_ITEM,
    ["floorTiles", index, "roleNumber"],
    String(ROLE_ORDER.indexOf(tile.role) + 1),
    tileX + 32,
    tileY + 36,
    30,
    16,
    1,
  );
  const container = _intersectCanvasYPoses(
    {
      x: tileX + UNIT,
      y: tileY + UNIT,
      width: 82 - UNIT * 2,
      height: 62 - UNIT * 2,
    },
    options.timeline,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: container.x,
        top: container.y,
        right: container.x + container.width,
        bottom: container.y + container.height,
      },
      obstacles: _getLaterTileObstacles(options.timeline, index),
    }),
    ...diagnostic,
  };
}

/**
 * Declares moving role-number slots for every excluded (non-sleeping) floor
 * tile, bounded by its own opaque rect and later-painted foreground tiles.
 */
export function getShelterTileSlots(
  options: Readonly<ShelterTileSlotOptions>,
): WrappedTextSlot[] {
  const diagnostic = getShelterSlotDiagnostic({
    theme: options.theme,
    boxNeighbor: createShelterNeighbor("floor.tile", "sketch.box"),
    shapeNeighbor: createShelterNeighbor("floor.cutawayLip", "sketch.shape"),
    motionKinds: ["entrance"],
    motionNeighbor: createShelterNeighbor(
      "floor.lift",
      "motion.entrance.easing",
    ),
  });
  return options.input.floorTiles.flatMap((tile, index) => {
    return tile.role === "sleeping"
      ? []
      : [_buildExcludedTileSlot(tile, index, options, diagnostic)];
  });
}
