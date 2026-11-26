import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
  getStockTextPaint,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CLUSTER_EPICURVE_LINK_ITEM,
  createClusterNeighbor,
  getClusterSlotDiagnostic,
  getClusterTimelineFromTheme,
} from "../ClusterEpicurveLinkTextGeometry";
import { getCasePositionsFromInput } from "../getCasePositionsFromInput";
import { getClusterCaseTextSlots } from "./getClusterCaseTextSlots";
import { getClusterClearanceRelations } from "./getClusterClearanceRelations";
import { getClusterCopySlots } from "./getClusterCopySlots";
import { getClusterObstacles } from "./getClusterObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ClusterEpicurveLink.schema";

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

function _clearSlot(
  slot: TextSlot,
  obstacles: readonly StockObstacleBox[],
): StockTextRectangle {
  const bands =
    slot.policy === "single-line"
      ? (() => {
          const paint = getStockTextPaint(slot);
          return paint ? [paint] : [];
        })()
      : getStockSlotLineBounds(slot);
  return getBoundsClearedOfObstacles({
    bands,
    initial: CANVAS_EDGES,
    obstacles,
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

function _getHistogramAxisSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): SingleLineTextSlot[] {
  return Array.from({ length: input.timeBins.length + 1 }, (_unused, index) => {
    const base = getStockRawSlot(theme, {
      item: CLUSTER_EPICURVE_LINK_ITEM,
      slotId: `histogram.bins.${index}.axis`,
      fieldPath:
        index === input.timeBins.length
          ? ["copy", "unknown"]
          : ["timeBins", index],
      text: index === input.timeBins.length ? "?" : String(index + 1),
      x: 365 + index * 38,
      y: 361,
      width: 38,
      anchor: "middle",
      nativeAttributes: true,
    });
    return {
      ...base,
      availableBounds: _clearSlot(base, obstacles),
      ...getClusterSlotDiagnostic({
        theme,
        shapeNeighbor: createClusterNeighbor(
          `histogram.bins.${index}.line`,
          "sketch.shape",
        ),
      }),
    };
  });
}

function _getTimeBinLabelSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): TextSlot[] {
  return input.timeBins.flatMap((bin, index): TextSlot[] => {
    const y = 385 + Math.floor(index / 3) * 48;
    const numberBase = getStockRawSlot(theme, {
      item: CLUSTER_EPICURVE_LINK_ITEM,
      slotId: `timeBins.${index}.number`,
      fieldPath: ["timeBins", index],
      text: String(index + 1),
      x: 40 + (index % 3) * 195,
      y,
      width: 18,
      anchor: "start",
      nativeAttributes: true,
    });
    const labelBase = getStockLabelSlot(
      theme,
      CLUSTER_EPICURVE_LINK_ITEM,
      ["timeBins", index, "label"],
      bin.label,
      58 + (index % 3) * 195,
      y,
      175,
      12,
      3,
    );
    return [
      { ...numberBase, availableBounds: _clearSlot(numberBase, obstacles) },
      { ...labelBase, availableBounds: _clearSlot(labelBase, obstacles) },
    ];
  });
}

/**
 * Declares every mounted heading, case, histogram, lifted-copy, and time-bin
 * slot for `cluster-epicurve-link` with obstacle and clearance checks.
 */
export function getClusterEpicurveLinkTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const positions = getCasePositionsFromInput(input);
  const timeline = getClusterTimelineFromTheme(input, theme);
  const obstacles = getClusterObstacles({ input, theme, positions });
  const slots = [
    ...getClusterCopySlots(input, theme, obstacles),
    ..._getHistogramAxisSlots(input, theme, obstacles),
    ..._getTimeBinLabelSlots(input, theme, obstacles),
    ...getClusterCaseTextSlots({ theme, positions, timeline, obstacles }),
  ];
  return withStockTextClearance(slots, getClusterClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
