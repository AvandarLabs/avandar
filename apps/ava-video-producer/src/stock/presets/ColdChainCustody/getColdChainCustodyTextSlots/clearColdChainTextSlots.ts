import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createColdChainNeighbor,
  getColdChainSlotDiagnostic,
} from "../ColdChainCustodyTextGeometry";
import {
  COLD_CHAIN_RIBBON_SLOT_PATTERN,
  getColdChainSlotBands,
  prepareColdChainClearanceObstacles,
  translateColdChainRibbonBands,
  type PreparedColdChainObstacles,
} from "./prepareColdChainClearanceObstacles";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ColdChainSlotBuildContext } from "./getColdChainLegendSlots";
import type { ColdChainObstacle } from "./getColdChainObstaclesForPose";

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

function _shiftMovingObstaclesForPose(
  obstacles: readonly ColdChainObstacle[],
  containerXs: readonly number[],
  crateIndex: number,
  laneY: number,
  prepared: PreparedColdChainObstacles,
  predicate: (obstacle: ColdChainObstacle) => boolean,
): StockObstacleBox[] {
  const deltaX = containerXs[crateIndex];
  const combined: ColdChainObstacle[] = [
    ...obstacles,
    ...prepared.staticTextObstacles,
    ...translateColdChainRibbonBands(
      prepared.ribbonBands,
      containerXs,
      crateIndex,
    ),
  ];
  return combined.filter(predicate).map((obstacle) => {
    return {
      xMin: obstacle.xMin - deltaX,
      xMax: obstacle.xMax - deltaX,
      yMin: obstacle.yMin - laneY,
      yMax: obstacle.yMax - laneY,
    };
  });
}

function _clearMovingAcrossPoses(
  bands: readonly StockObstacleBox[],
  crateIndex: number,
  laneY: number,
  context: ColdChainSlotBuildContext,
  prepared: PreparedColdChainObstacles,
  predicate: (obstacle: ColdChainObstacle) => boolean,
): StockTextRectangle {
  return context.poseObstacles.reduce<StockTextRectangle>(
    (current, { pose, obstacles }) => {
      const deltaX = pose.containerXs[crateIndex];
      return getIntersectedStockBounds(
        current,
        getBoundsClearedOfObstacles({
          bands,
          initial: {
            left: STOCK_TEXT_CANVAS.x - deltaX,
            top: STOCK_TEXT_CANVAS.y - laneY,
            right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width - deltaX,
            bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height - laneY,
          },
          obstacles: _shiftMovingObstaclesForPose(
            obstacles,
            pose.containerXs,
            crateIndex,
            laneY,
            prepared,
            predicate,
          ),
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
  prepared: PreparedColdChainObstacles,
): TextSlot {
  const laneY = 165 + crateIndex * 50;
  const bands = getColdChainSlotBands(slot);
  const runMoving = (
    predicate: (obstacle: ColdChainObstacle) => boolean,
  ): StockTextRectangle => {
    return _clearMovingAcrossPoses(
      bands,
      crateIndex,
      laneY,
      context,
      prepared,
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

function _getStaticSlotDiagnostic(
  bands: readonly StockObstacleBox[],
  baseRect: Readonly<StockTextRectangle>,
  context: ColdChainSlotBuildContext,
  prepared: PreparedColdChainObstacles,
): ReturnType<typeof getColdChainSlotDiagnostic> {
  const doesTighten = (kind: ColdChainObstacle["kind"]): boolean => {
    return !_boundsMatch(
      baseRect,
      _clearStaticAcrossPoses(
        bands,
        baseRect,
        prepared.staticPoseObstacles,
        (obstacle) => {
          return obstacle.kind === kind;
        },
      ),
    );
  };
  return getColdChainSlotDiagnostic({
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
  });
}

function _clearStaticPostTextSlot(
  slot: TextSlot,
  context: ColdChainSlotBuildContext,
  prepared: PreparedColdChainObstacles,
): TextSlot {
  if (slot.text.trim().length === 0) {
    return slot;
  }
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const bands = getColdChainSlotBands(slot);
  return {
    ...slot,
    availableBounds: _clearStaticAcrossPoses(
      bands,
      baseRect,
      prepared.staticPoseObstacles,
      () => {
        return true;
      },
    ),
    ..._getStaticSlotDiagnostic(bands, baseRect, context, prepared),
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
  const prepared = prepareColdChainClearanceObstacles(slots, context);
  return slots
    .map((slot) => {
      const ribbonMatch = slot.slotId.match(COLD_CHAIN_RIBBON_SLOT_PATTERN);
      return ribbonMatch
        ? _clearMovingRibbonSlot(
            slot,
            Number(ribbonMatch[1]),
            context,
            prepared,
          )
        : _clearStaticPostTextSlot(slot, context, prepared);
    })
    .map(_clampClearedSlot);
}
