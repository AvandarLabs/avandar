import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  createGisNeighbor,
  getGisBadgeCenter,
  getGisSlotDiagnostic,
  getGisTallyQuantities,
  GIS_BADGE_RADIUS,
  GIS_TALLY_ITEM,
  type GisFramePose,
  type GisThemeMetrics,
} from "../GisLayerIntersectionTallyTextGeometry";
import { getGisObstacleBoxes } from "./getGisObstacleBoxes";
import {
  getClippedGisObstacles,
  shiftGisPoseObstacles,
} from "./getGisSegmentObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../GisLayerIntersectionTally.schema";

/** Shared build context for GIS Layer Intersection Tally slot builders. */
export type GisBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly GisFramePose[];
  metrics: GisThemeMetrics;
};

/** ViewBox edges used as the outer clearance frame for static GIS labels. */
export const GIS_CANVAS_EDGES: StockBoundsEdges = {
  left: 0,
  top: 0,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _getBadgeCircleEdges(
  centerX: number,
  centerY: number,
  innerRadius: number,
  bands: readonly StockSlotLineBox[],
): StockBoundsEdges {
  const maxRelY = bands.reduce((worst, band) => {
    return Math.max(
      worst,
      Math.abs(band.yMin - centerY),
      Math.abs(band.yMax - centerY),
    );
  }, 0);
  const halfChord =
    maxRelY < innerRadius
      ? Math.sqrt(innerRadius * innerRadius - maxRelY * maxRelY)
      : 0;
  return {
    left: centerX - halfChord,
    top: centerY - innerRadius,
    right: centerX + halfChord,
    bottom: centerY + innerRadius,
  };
}

function _getBadgePoseBounds(
  context: Readonly<GisBuildContext>,
  pose: Readonly<GisFramePose>,
  bands: readonly StockSlotLineBox[],
  ownEdges: Readonly<StockBoundsEdges>,
  index: number,
  settledX: number,
  settledY: number,
): StockTextRectangle {
  const { input, metrics } = context;
  const badge = pose.badges[index];
  const deltaX = badge.x - settledX;
  const deltaY = badge.y - settledY;
  const poseEdges: StockBoundsEdges = {
    left: Math.max(ownEdges.left, -deltaX),
    top: Math.max(ownEdges.top, -deltaY),
    right: Math.min(ownEdges.right, STOCK_TEXT_CANVAS.width - deltaX),
    bottom: Math.min(ownEdges.bottom, STOCK_TEXT_CANVAS.height - deltaY),
  };
  const later = shiftGisPoseObstacles(
    getGisObstacleBoxes({
      input,
      pose,
      metrics,
      includeBackgroundLayers: false,
      minHouseholdIndex: index + 1,
    }),
    deltaX,
    deltaY,
  );
  return getBoundsClearedOfObstacles({
    bands,
    initial: poseEdges,
    obstacles: getClippedGisObstacles(later, bands),
  });
}

function _getBadgeAvailableBounds(
  context: Readonly<GisBuildContext>,
  baseSlot: WrappedTextSlot,
  index: number,
  settledX: number,
  settledY: number,
): StockTextRectangle {
  const { timeline, metrics } = context;
  const bands = getStockSlotLineBounds(baseSlot);
  const ownEdges = _getBadgeCircleEdges(
    settledX,
    settledY,
    Math.max(0, GIS_BADGE_RADIUS - metrics.defaultHalf),
    bands,
  );
  const ownRect: StockTextRectangle = {
    x: ownEdges.left,
    y: ownEdges.top,
    width: Math.max(0.01, ownEdges.right - ownEdges.left),
    height: Math.max(0.01, ownEdges.bottom - ownEdges.top),
  };
  return timeline.reduce<StockTextRectangle>((current, pose) => {
    const poseBounds = _getBadgePoseBounds(
      context,
      pose,
      bands,
      ownEdges,
      index,
      settledX,
      settledY,
    );
    return getIntersectedStockBounds(current, poseBounds);
  }, ownRect);
}

function _buildBadgeSlot(
  context: Readonly<GisBuildContext>,
  index: number,
  isSelected: boolean,
): WrappedTextSlot {
  const { theme } = context;
  const settled = getGisBadgeCenter(index, isSelected, isSelected ? 1 : 0);
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      GIS_TALLY_ITEM,
      ["households", index, "badge"],
      String(index + 1),
      settled.x,
      settled.y + 4,
      20,
      12,
      1,
    ),
    anchor: "middle",
    breakLongWords: false,
    normalizeWhitespace: true,
  };
  return {
    ...baseSlot,
    availableBounds: _getBadgeAvailableBounds(
      context,
      baseSlot,
      index,
      settled.x,
      settled.y,
    ),
    ...getGisSlotDiagnostic({
      theme,
      shapeNeighbor: createGisNeighbor("household.badge", "sketch.shape"),
      motionKinds: ["travel"],
      motionNeighbor: createGisNeighbor(
        "household.lift",
        "motion.travel.easing",
      ),
    }),
  };
}

function _clearHouseholdCaptionSlot(
  context: Readonly<GisBuildContext>,
  baseSlot: WrappedTextSlot,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const bands = getStockSlotLineBounds(baseSlot);
  const obstacles = timeline.flatMap((pose) => {
    return getClippedGisObstacles(
      getGisObstacleBoxes({
        input,
        pose,
        metrics,
        includeBackgroundLayers: true,
        minHouseholdIndex: 0,
      }),
      bands,
    );
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: GIS_CANVAS_EDGES,
      obstacles,
    }),
    ...getGisSlotDiagnostic({
      theme,
      shapeNeighbor: createGisNeighbor("counting.bracket", "sketch.shape"),
      motionKinds: ["travel"],
      motionNeighbor: createGisNeighbor(
        "household.lift",
        "motion.travel.easing",
      ),
    }),
  };
}

function _buildCaptionPair(
  context: Readonly<GisBuildContext>,
  index: number,
  label: string,
): WrappedTextSlot[] {
  const { theme } = context;
  const y = 178 + index * 28;
  const indexBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      GIS_TALLY_ITEM,
      ["households", index, "index"],
      String(index + 1),
      610,
      y,
      24,
      12,
      1,
    ),
    breakLongWords: false,
    normalizeWhitespace: true,
  };
  const labelBase = getStockLabelSlot(
    theme,
    GIS_TALLY_ITEM,
    ["households", index, "label"],
    label,
    645,
    y,
    280,
    12,
    1,
  );
  return [
    _clearHouseholdCaptionSlot(context, indexBase),
    _clearHouseholdCaptionSlot(context, labelBase),
  ];
}

/** Declares moving badge numeral slots and right-column household captions. */
export function getGisHouseholdSlots(
  context: Readonly<GisBuildContext>,
): WrappedTextSlot[] {
  const { selected } = getGisTallyQuantities(context.input);
  return context.input.households.flatMap((household, index) => {
    return [
      _buildBadgeSlot(context, index, selected[index]),
      ..._buildCaptionPair(context, index, household.label),
    ];
  });
}
