import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  createColdChainNeighbor,
  getColdChainSlotDiagnostic,
} from "../ColdChainCustodyTextGeometry";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ColdChainSlotBuildContext } from "./getColdChainLegendSlots";
import type { ColdChainObstacle } from "./getColdChainObstaclesForPose";

const RIBBON_SLOT_PATTERN = /^crates\.(\d+)\.id$/;
const WIDE_MOVING_CANVAS: StockTextRectangle = {
  x: -STOCK_TEXT_CANVAS.width,
  y: -STOCK_TEXT_CANVAS.height,
  width: STOCK_TEXT_CANVAS.width * 3,
  height: STOCK_TEXT_CANVAS.height * 3,
};

function _createEdgesFromRect(
  rect: Readonly<StockTextRectangle>,
): StockBoundsEdges {
  return {
    left: rect.x,
    top: rect.y,
    right: rect.x + rect.width,
    bottom: rect.y + rect.height,
  };
}

function _boundsMatch(
  first: Readonly<StockTextRectangle>,
  second: Readonly<StockTextRectangle>,
): boolean {
  return (
    Math.abs(first.x - second.x) < 1e-6 &&
    Math.abs(first.y - second.y) < 1e-6 &&
    Math.abs(first.width - second.width) < 1e-6 &&
    Math.abs(first.height - second.height) < 1e-6
  );
}

function _getSlotBands(slot: TextSlot): StockObstacleBox[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

function _clearStaticAcrossPoses(
  bands: readonly StockObstacleBox[],
  baseRect: Readonly<StockTextRectangle>,
  poseObstacles: ColdChainSlotBuildContext["poseObstacles"],
  predicate: (obstacle: ColdChainObstacle) => boolean,
): StockTextRectangle {
  const initial = _createEdgesFromRect(baseRect);
  return poseObstacles.reduce<StockTextRectangle>((current, { obstacles }) => {
    return getIntersectedStockBounds(
      current,
      getBoundsClearedOfObstacles({
        bands,
        initial,
        obstacles: obstacles.filter(predicate),
      }),
    );
  }, baseRect);
}

function _clearMovingAcrossPoses(
  bands: readonly StockObstacleBox[],
  crateIndex: number,
  laneY: number,
  poseObstacles: ColdChainSlotBuildContext["poseObstacles"],
  predicate: (obstacle: ColdChainObstacle) => boolean,
): StockTextRectangle {
  return poseObstacles.reduce<StockTextRectangle>(
    (current, { pose, obstacles }) => {
      const deltaX = pose.containerXs[crateIndex];
      const shiftedCanvas: StockBoundsEdges = {
        left: STOCK_TEXT_CANVAS.x - deltaX,
        top: STOCK_TEXT_CANVAS.y - laneY,
        right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width - deltaX,
        bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height - laneY,
      };
      const shiftedObstacles: StockObstacleBox[] = obstacles
        .filter(predicate)
        .map((obstacle) => {
          return {
            xMin: obstacle.xMin - deltaX,
            xMax: obstacle.xMax - deltaX,
            yMin: obstacle.yMin - laneY,
            yMax: obstacle.yMax - laneY,
          };
        });
      return getIntersectedStockBounds(
        current,
        getBoundsClearedOfObstacles({
          bands,
          initial: shiftedCanvas,
          obstacles: shiftedObstacles,
        }),
      );
    },
    WIDE_MOVING_CANVAS,
  );
}

function _getMovingRibbonDiagnostic(
  crateIndex: number,
  context: ColdChainSlotBuildContext,
  canvasOnly: Readonly<StockTextRectangle>,
  runMoving: (
    predicate: (obstacle: ColdChainObstacle) => boolean,
  ) => StockTextRectangle,
): ReturnType<typeof getColdChainSlotDiagnostic> {
  const doesTighten = (kind: ColdChainObstacle["kind"]): boolean => {
    return !_boundsMatch(
      canvasOnly,
      runMoving((obstacle) => {
        return obstacle.kind === kind;
      }),
    );
  };
  return getColdChainSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: doesTighten("box")
      ? createColdChainNeighbor(`crates.${crateIndex}.ackMark`, "sketch.box")
      : undefined,
    shapeNeighbor: doesTighten("shape")
      ? createColdChainNeighbor(`crates.${crateIndex}.track`, "sketch.shape")
      : undefined,
    motionNeighbor: createColdChainNeighbor(
      `crates.${crateIndex}.travel`,
      "motion.travel.easing",
    ),
  });
}

function _clearMovingRibbonSlot(
  slot: TextSlot,
  crateIndex: number,
  context: ColdChainSlotBuildContext,
): TextSlot {
  const laneY = 165 + crateIndex * 50;
  const bands = _getSlotBands(slot);
  const runMoving = (
    predicate: (obstacle: ColdChainObstacle) => boolean,
  ): StockTextRectangle => {
    return _clearMovingAcrossPoses(
      bands,
      crateIndex,
      laneY,
      context.poseObstacles,
      predicate,
    );
  };
  const canvasOnly = runMoving(() => {
    return false;
  });
  return {
    ...slot,
    availableBounds: runMoving(() => {
      return true;
    }),
    ..._getMovingRibbonDiagnostic(crateIndex, context, canvasOnly, runMoving),
  };
}

function _clearStaticPostTextSlot(
  slot: TextSlot,
  context: ColdChainSlotBuildContext,
): TextSlot {
  if (slot.text.trim().length === 0) {
    return slot;
  }
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const bands = _getSlotBands(slot);
  const doesTighten = (kind: ColdChainObstacle["kind"]): boolean => {
    return !_boundsMatch(
      baseRect,
      _clearStaticAcrossPoses(bands, baseRect, context.poseObstacles, (o) => {
        return o.kind === kind;
      }),
    );
  };
  return {
    ...slot,
    availableBounds: _clearStaticAcrossPoses(
      bands,
      baseRect,
      context.poseObstacles,
      () => {
        return true;
      },
    ),
    ...getColdChainSlotDiagnostic({
      theme: context.theme,
      boxNeighbor: doesTighten("box")
        ? createColdChainNeighbor("custody.box", "sketch.box")
        : undefined,
      shapeNeighbor: doesTighten("shape")
        ? createColdChainNeighbor("custody.shape", "sketch.shape")
        : undefined,
      motionNeighbor: doesTighten("motion")
        ? createColdChainNeighbor("custody.travel", "motion.travel.easing")
        : undefined,
    }),
  };
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

/**
 * Clears post-text-clearance `cold-chain-custody` static and moving-ribbon
 * slots against pose obstacles with differential attribution.
 */
export function clearColdChainTextSlots(
  slots: readonly TextSlot[],
  context: ColdChainSlotBuildContext,
): TextSlot[] {
  return slots
    .map((slot) => {
      const ribbonMatch = slot.slotId.match(RIBBON_SLOT_PATTERN);
      return ribbonMatch
        ? _clearMovingRibbonSlot(slot, Number(ribbonMatch[1]), context)
        : _clearStaticPostTextSlot(slot, context);
    })
    .map(_clampClearedSlot);
}
