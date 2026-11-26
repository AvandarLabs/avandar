import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createMaterialNeighbor,
  getMaterialSlotDiagnostic,
  type MaterialFramePose,
  type MaterialSlotDiagnostic,
} from "../ComponentMaterialReturnTextGeometry";
import {
  getMaterialOperatorObstacles,
  getMaterialOutputShellBorders,
  getMaterialPartBox,
  getMaterialShellAndBinObstacles,
  getMaterialSwatchObstacles,
  type MaterialObstacle,
} from "./getMaterialObstacles";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { MaterialSlotContext } from "./getMaterialPartSlots";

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

function _getObstaclesForPoses(
  context: Readonly<MaterialSlotContext>,
  poses: readonly MaterialFramePose[],
): MaterialObstacle[] {
  const { input, metrics, assembled } = context;
  return [
    ...getMaterialSwatchObstacles(),
    ...poses.flatMap((pose) => {
      return [
        ...getMaterialShellAndBinObstacles(input, metrics, pose.lidOpen),
        ...(assembled > 0 && pose.quantitiesVisible
          ? getMaterialOutputShellBorders(metrics)
          : []),
        ...getMaterialOperatorObstacles(pose, metrics),
        ...pose.parts.map(getMaterialPartBox),
      ];
    }),
  ];
}

function _doesTighten(
  bands: readonly StockObstacleBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly MaterialObstacle[],
  predicate: (obstacle: MaterialObstacle) => boolean,
): boolean {
  return !_boundsMatch(
    baseRect,
    getBoundsClearedOfObstacles({
      bands,
      initial: _createEdgesFromRect(baseRect),
      obstacles: obstacles.filter(predicate),
    }),
  );
}

function _getDifferentialDiagnostic(
  slotId: string,
  context: Readonly<MaterialSlotContext>,
  bands: readonly StockObstacleBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly MaterialObstacle[],
  isRevealGated: boolean,
): MaterialSlotDiagnostic | undefined {
  const hasBox = _doesTighten(bands, baseRect, obstacles, (obstacle) => {
    return obstacle.kind === "box";
  });
  const hasShape = _doesTighten(bands, baseRect, obstacles, (obstacle) => {
    return obstacle.kind === "shape";
  });
  const hasReveal =
    isRevealGated ||
    _doesTighten(bands, baseRect, obstacles, (obstacle) => {
      return obstacle.motion === "reveal";
    });
  const hasTravel = _doesTighten(bands, baseRect, obstacles, (obstacle) => {
    return obstacle.motion === "travel";
  });
  const motionKinds: ReadonlyArray<"reveal" | "travel"> = [
    ...(hasReveal ? (["reveal"] as const) : []),
    ...(hasTravel ? (["travel"] as const) : []),
  ];
  return getMaterialSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: hasBox
      ? createMaterialNeighbor(slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createMaterialNeighbor(slotId, "sketch.shape")
      : undefined,
    motionKinds: motionKinds.length > 0 ? motionKinds : undefined,
    motionNeighbor:
      motionKinds.length > 0
        ? createMaterialNeighbor(
            slotId,
            hasReveal ? "motion.reveal.easing" : "motion.travel.easing",
          )
        : undefined,
  });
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

function _clearOneStaticSlot(
  slot: TextSlot,
  context: Readonly<MaterialSlotContext>,
  allObstacles: readonly MaterialObstacle[],
  quantityObstacles: readonly MaterialObstacle[],
): TextSlot {
  if (
    slot.policy === "single-line" ||
    slot.slotId.startsWith("items.") ||
    slot.text.trim().length === 0
  ) {
    return slot;
  }
  const isQuantity = slot.slotId.startsWith("quantities.");
  const activeObstacles = isQuantity ? quantityObstacles : allObstacles;
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const bands = getStockSlotLineBounds(slot);
  return {
    ...slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: _createEdgesFromRect(baseRect),
      obstacles: activeObstacles,
    }),
    ..._getDifferentialDiagnostic(
      slot.slotId,
      context,
      bands,
      baseRect,
      activeObstacles,
      isQuantity,
    ),
  };
}

/**
 * Clears post-text-clearance `component-material-return` slots against active
 * static and dynamic obstacles with differential geometry attribution.
 */
export function clearMaterialTextSlots(
  slots: readonly TextSlot[],
  context: Readonly<MaterialSlotContext>,
): TextSlot[] {
  const allObstacles = _getObstaclesForPoses(context, context.timeline);
  const quantityPoses = context.timeline.filter((pose) => {
    return pose.quantitiesVisible;
  });
  const quantityObstacles = _getObstaclesForPoses(context, quantityPoses);
  return slots
    .map((slot) => {
      return _clearOneStaticSlot(
        slot,
        context,
        allObstacles,
        quantityObstacles,
      );
    })
    .map(_clampClearedSlot);
}
