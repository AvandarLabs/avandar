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
import {
  getClusterObstacles,
  type ClusterObstacle,
} from "./getClusterObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ClusterEpicurveLink.schema";

const CONTAINED_SLOT_PATTERN = /^cases\.\d+\.(key|segment|lifted)$/;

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

function _createHistogramAxisSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot[] {
  return Array.from({ length: input.timeBins.length + 1 }, (_u, index) => {
    return getStockRawSlot(theme, {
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
  });
}

function _createTimeBinLabelSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  return input.timeBins.flatMap((bin, index): TextSlot[] => {
    const y = 385 + Math.floor(index / 3) * 48;
    return [
      getStockRawSlot(theme, {
        item: CLUSTER_EPICURVE_LINK_ITEM,
        slotId: `timeBins.${index}.number`,
        fieldPath: ["timeBins", index],
        text: String(index + 1),
        x: 40 + (index % 3) * 195,
        y,
        width: 18,
        anchor: "start",
        nativeAttributes: true,
      }),
      getStockLabelSlot(
        theme,
        CLUSTER_EPICURVE_LINK_ITEM,
        ["timeBins", index, "label"],
        bin.label,
        58 + (index % 3) * 195,
        y,
        175,
        12,
        3,
      ),
    ];
  });
}

function _doesKindTighten(
  bands: readonly StockObstacleBox[],
  initial: Readonly<StockBoundsEdges>,
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ClusterObstacle[],
  kind: ClusterObstacle["kind"],
): boolean {
  return !_boundsMatch(
    baseRect,
    getBoundsClearedOfObstacles({
      bands,
      initial,
      obstacles: obstacles.filter((obstacle) => {
        return obstacle.kind === kind;
      }),
    }),
  );
}

function _clearPostTextSlot(
  slot: TextSlot,
  theme: ResolvedVideoTheme,
  obstacles: readonly ClusterObstacle[],
): TextSlot {
  if (
    CONTAINED_SLOT_PATTERN.test(slot.slotId) ||
    slot.text.trim().length === 0
  ) {
    return slot;
  }
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const initial = _createEdgesFromRect(baseRect);
  const bands = _getSlotBands(slot);
  return {
    ...slot,
    availableBounds: getBoundsClearedOfObstacles({ bands, initial, obstacles }),
    ...getClusterSlotDiagnostic({
      theme,
      boxNeighbor: _doesKindTighten(bands, initial, baseRect, obstacles, "box")
        ? createClusterNeighbor("cases.keyBox", "sketch.box")
        : undefined,
      shapeNeighbor: _doesKindTighten(
        bands,
        initial,
        baseRect,
        obstacles,
        "shape",
      )
        ? createClusterNeighbor("cluster.shape", "sketch.shape")
        : undefined,
    }),
  };
}

/**
 * Declares every mounted heading, case, histogram, lifted-copy, and time-bin
 * slot for `cluster-epicurve-link` with post-clearance obstacle checks and
 * differential attribution.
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
  const baseSlots = [
    ...getClusterCopySlots(input, theme),
    ..._createHistogramAxisSlots(input, theme),
    ..._createTimeBinLabelSlots(input, theme),
    ...getClusterCaseTextSlots({ theme, positions, timeline }),
  ];
  const cleared = withStockTextClearance(
    baseSlots,
    getClusterClearanceRelations(input),
  );
  return cleared
    .map((slot) => {
      return _clearPostTextSlot(slot, theme, obstacles);
    })
    .map(_clampClearedSlot);
}
