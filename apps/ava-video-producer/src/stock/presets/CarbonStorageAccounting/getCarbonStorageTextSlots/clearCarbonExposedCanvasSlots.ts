import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createCarbonNeighbor,
  getCarbonSlotDiagnostic,
} from "../CarbonStorageAccountingTextGeometry";
import {
  getCarbonAccountingObstacles,
  getCarbonPhysicalBoxObstacles,
  getCarbonPhysicalMotionObstacles,
  getCarbonPhysicalShapeObstacles,
} from "./getCarbonObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { CarbonBuildContext } from "./getCarbonPhysicalSlots";

const EXPOSED_CANVAS_SLOT_IDS: ReadonlySet<string> = new Set([
  "boundary.label",
  "boundary.periodLabel",
  "boundary.includedActivities",
  "decision.actorLabel",
  "decision.actionLabel",
  "copy.disclaimer",
]);

type CanvasObstacleGroups = Readonly<{
  boxObstacles: readonly StockObstacleBox[];
  physicalShapeObstacles: readonly StockObstacleBox[];
  shapeObstacles: readonly StockObstacleBox[];
  motionObstacles: readonly StockObstacleBox[];
  allObstacles: readonly StockObstacleBox[];
}>;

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

function _hasObstacleTightening(
  bands: readonly StockObstacleBox[],
  initial: Readonly<StockBoundsEdges>,
  current: Readonly<StockTextRectangle>,
  obstacles: readonly StockObstacleBox[],
): boolean {
  return !_boundsMatch(
    getBoundsClearedOfObstacles({ bands, initial, obstacles }),
    current,
  );
}

function _getExposedCanvasDiagnostic(
  theme: ResolvedVideoTheme,
  slotId: string,
  bands: readonly StockObstacleBox[],
  initial: Readonly<StockBoundsEdges>,
  current: Readonly<StockTextRectangle>,
  groups: CanvasObstacleGroups,
): ReturnType<typeof getCarbonSlotDiagnostic> {
  const boxTightens = _hasObstacleTightening(
    bands,
    initial,
    current,
    groups.boxObstacles,
  );
  const physicalShapeTightens = _hasObstacleTightening(
    bands,
    initial,
    current,
    groups.physicalShapeObstacles,
  );
  const shapeTightens =
    physicalShapeTightens ||
    _hasObstacleTightening(bands, initial, current, groups.shapeObstacles);
  const motionTightens =
    _hasObstacleTightening(bands, initial, current, groups.motionObstacles) ||
    (slotId !== "copy.disclaimer" && (boxTightens || physicalShapeTightens));
  return getCarbonSlotDiagnostic({
    theme,
    boxNeighbor: boxTightens
      ? createCarbonNeighbor("physical.vessel", "sketch.box")
      : undefined,
    shapeNeighbor: shapeTightens
      ? createCarbonNeighbor("diagram.shapes", "sketch.shape")
      : undefined,
    motionNeighbor: motionTightens
      ? createCarbonNeighbor("physical.transfer", "motion.travel.easing")
      : undefined,
  });
}

function _clearOneExposedCanvasSlot(
  theme: ResolvedVideoTheme,
  slot: TextSlot,
  groups: CanvasObstacleGroups,
): TextSlot {
  if (
    slot.policy === "single-line" ||
    !EXPOSED_CANVAS_SLOT_IDS.has(slot.slotId) ||
    slot.text.trim().length === 0
  ) {
    return slot;
  }
  const current = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const initial = _createEdgesFromRect(current);
  const bands = getStockSlotLineBounds(slot);
  return {
    ...slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial,
      obstacles: groups.allObstacles,
    }),
    ..._getExposedCanvasDiagnostic(
      theme,
      slot.slotId,
      bands,
      initial,
      current,
      groups,
    ),
  };
}

/**
 * Clears post-clearance boundary, decision, and disclaimer slots against
 * physical and accounting obstacles with differential attribution.
 */
export function clearCarbonExposedCanvasSlots(
  context: Readonly<CarbonBuildContext>,
  slots: readonly TextSlot[],
): TextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const boxObstacles = getCarbonPhysicalBoxObstacles(metrics);
  const physicalShapeObstacles = getCarbonPhysicalShapeObstacles(
    input,
    timeline,
    metrics,
  );
  const shapeObstacles = [
    ...physicalShapeObstacles,
    ...getCarbonAccountingObstacles(input, metrics),
  ];
  const groups: CanvasObstacleGroups = {
    boxObstacles,
    physicalShapeObstacles,
    shapeObstacles,
    motionObstacles: getCarbonPhysicalMotionObstacles(timeline, metrics),
    allObstacles: [...boxObstacles, ...shapeObstacles],
  };
  return slots.map((slot) => {
    return _clearOneExposedCanvasSlot(theme, slot, groups);
  });
}
