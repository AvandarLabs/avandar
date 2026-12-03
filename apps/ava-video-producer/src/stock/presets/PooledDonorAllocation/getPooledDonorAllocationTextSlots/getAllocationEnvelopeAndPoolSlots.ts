import { prop } from "@avandar/utils";
import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  ALLOCATION_ITEM,
  ALLOCATION_UNIT_HALF_STROKE,
  createAllocationNeighbor,
  createAllocationRawSlot,
  getAllocationEnvelopeGeometry,
  getAllocationSlotDiagnostic,
  type AllocationFramePose,
  type AllocationThemeMetrics,
} from "../PooledDonorAllocationTextGeometry";
import { getAllocationObstacleBoxes } from "./getAllocationObstacleBoxes";
import {
  getClippedAllocationSegmentBoxes,
  type AllocationPoseObstacles,
} from "./getAllocationSegmentObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../PooledDonorAllocation.schema";

/** Shared theme, timeline, and scaled geometry context for allocation slots. */
export type AllocationBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly AllocationFramePose[];
  metrics: AllocationThemeMetrics;
  defaultPoseObstacles: readonly AllocationPoseObstacles[];
};

/** Full viewBox edges for outer canvas clearance checks. */
export const ALLOCATION_CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _getRawSlotBands(slot: SingleLineTextSlot): StockSlotLineBox[] {
  const paint = getStockTextPaint(slot);
  return paint ? [paint] : [];
}

function _getDistinctWitnesses(values: readonly number[]): string[] {
  return [...new Set(values)]
    .sort((first, second) => {
      return first - second;
    })
    .map(String);
}

function _collectAllocationObstacles(
  context: Readonly<AllocationBuildContext>,
  bands: readonly StockSlotLineBox[],
  excludeEnvelopeIndex?: number,
): StockObstacleBox[] {
  if (bands.length === 0) {
    return [];
  }
  const { input, timeline, metrics } = context;
  const poses =
    excludeEnvelopeIndex === undefined
      ? context.defaultPoseObstacles
      : timeline.map((pose) => {
          return getAllocationObstacleBoxes({
            input,
            pose,
            metrics,
            excludeEnvelopeIndex,
          });
        });
  return poses.flatMap((collected) => {
    return [
      ...collected.boxes,
      ...getClippedAllocationSegmentBoxes(collected.segments, bands),
    ];
  });
}

function _clearRawSlot(
  context: Readonly<AllocationBuildContext>,
  baseSlot: SingleLineTextSlot,
  initial: Readonly<StockBoundsEdges>,
  excludeEnvelopeIndex?: number,
): SingleLineTextSlot {
  const bands = _getRawSlotBands(baseSlot);
  const obstacles = _collectAllocationObstacles(
    context,
    bands,
    excludeEnvelopeIndex,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({ bands, initial, obstacles }),
    ...getAllocationSlotDiagnostic({
      theme: context.theme,
      boxNeighbor:
        excludeEnvelopeIndex === undefined
          ? createAllocationNeighbor("funding.pool", "sketch.box")
          : undefined,
      shapeNeighbor: createAllocationNeighbor(
        "allocation.shapes",
        "sketch.shape",
      ),
      motionNeighbor: createAllocationNeighbor(
        "allocation.motion",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getPoolRemainingSlot(
  context: Readonly<AllocationBuildContext>,
): SingleLineTextSlot[] {
  const { input, theme, timeline } = context;
  if (!input.showAllocationTotals) {
    return [];
  }
  const witnesses = _getDistinctWitnesses(timeline.map(prop("poolRemaining")));
  const settled = timeline[150]?.poolRemaining ?? 0;
  const baseSlot = createAllocationRawSlot({
    theme,
    slotId: "pool.remaining",
    fieldPath: [],
    roleName: "secondary",
    text: String(settled),
    x: 220,
    y: 277,
    width: STOCK_TEXT_CANVAS.width - 220,
    envelopeTexts: witnesses,
    availableBounds: STOCK_TEXT_CANVAS,
  });
  return [_clearRawSlot(context, baseSlot, ALLOCATION_CANVAS_EDGES)];
}

function _getEnvelopeInnerEdges(
  input: Readonly<Input>,
  index: number,
): StockBoundsEdges {
  const envelope = getAllocationEnvelopeGeometry(input, index);
  const half = ALLOCATION_UNIT_HALF_STROKE;
  return {
    left: envelope.x + half,
    top: envelope.top + half,
    right: envelope.x + envelope.width - 18 - half,
    bottom: envelope.top + 42 - half,
  };
}

function _getEnvelopeLabelSlot(
  context: Readonly<AllocationBuildContext>,
  index: number,
): WrappedTextSlot {
  const { input, theme } = context;
  const envelope = getAllocationEnvelopeGeometry(input, index);
  const baseSlot = getStockLabelSlot(
    theme,
    ALLOCATION_ITEM,
    ["requests", index, "label"],
    input.requests[index].label,
    envelope.x + 12,
    497,
    envelope.width - 42,
    12,
    3,
  );
  const bands = getStockSlotLineBounds(baseSlot);
  const obstacles = _collectAllocationObstacles(context, bands);
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: ALLOCATION_CANVAS_EDGES,
      obstacles,
    }),
    ...getAllocationSlotDiagnostic({
      theme,
      shapeNeighbor: createAllocationNeighbor(
        `requests.${index}.envelope`,
        "sketch.shape",
      ),
      motionNeighbor: createAllocationNeighbor(
        "allocation.motion",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getEnvelopeTotalSlot(
  context: Readonly<AllocationBuildContext>,
  index: number,
  innerEdges: Readonly<StockBoundsEdges>,
): SingleLineTextSlot[] {
  const { input, theme, timeline } = context;
  if (!input.showAllocationTotals) {
    return [];
  }
  const envelope = getAllocationEnvelopeGeometry(input, index);
  const witnesses = _getDistinctWitnesses(
    timeline.map((pose) => {
      return pose.arrivedCounts[index] ?? 0;
    }),
  );
  const settled = timeline[150]?.arrivedCounts[index] ?? 0;
  const baseSlot = createAllocationRawSlot({
    theme,
    slotId: `requests.${index}.allocatedCredits`,
    fieldPath: [],
    roleName: "value",
    text: String(settled),
    x: envelope.x + envelope.width - 36,
    y: envelope.top + 27,
    width: envelope.width - 36,
    anchor: "end",
    envelopeTexts: witnesses,
    availableBounds: STOCK_TEXT_CANVAS,
  });
  return [_clearRawSlot(context, baseSlot, innerEdges, index)];
}

/** Builds pool balance and envelope ordinal, label, and total slots. */
export function getAllocationEnvelopeAndPoolSlots(
  context: Readonly<AllocationBuildContext>,
): TextSlot[] {
  const { input, theme } = context;
  const requestSlots = input.requests.flatMap((_request, index) => {
    const envelope = getAllocationEnvelopeGeometry(input, index);
    const innerEdges = _getEnvelopeInnerEdges(input, index);
    const ordinalBase = createAllocationRawSlot({
      theme,
      slotId: `requests.${index}.ordinal`,
      fieldPath: [],
      roleName: "value",
      text: String(index + 1),
      x: envelope.x + 12,
      y: envelope.top + 27,
      width: envelope.width - 36,
      availableBounds: STOCK_TEXT_CANVAS,
    });
    return [
      _clearRawSlot(context, ordinalBase, innerEdges, index),
      _getEnvelopeLabelSlot(context, index),
      ..._getEnvelopeTotalSlot(context, index, innerEdges),
    ];
  });
  return [..._getPoolRemainingSlot(context), ...requestSlots];
}
