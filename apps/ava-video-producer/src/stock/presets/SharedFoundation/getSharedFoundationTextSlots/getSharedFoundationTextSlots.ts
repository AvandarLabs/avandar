import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  SHARED_FOUNDATION_ITEM,
  createFoundationNeighbor,
  getFoundationSlotDiagnostic,
  getFoundationThemeMetrics,
  getFoundationTimelineFromTheme,
  type FoundationFramePose,
  type FoundationThemeMetrics,
} from "../SharedFoundationTextGeometry";
import { getFoundationClearanceRelations } from "./getFoundationClearanceRelations";
import {
  getApproachLocalObstaclesForPose,
  getConnectorObstaclesForPose,
  getFoundationObstaclesForPose,
} from "./getFoundationObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SharedFoundation.schema";

type FoundationBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly FoundationFramePose[];
  metrics: Readonly<FoundationThemeMetrics>;
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _getConnectorSlot(
  context: Readonly<FoundationBuildContext>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SHARED_FOUNDATION_ITEM,
      ["openingConnector"],
      input.openingConnector,
      480,
      66,
      840,
      20,
      1,
    ),
    anchor: "middle",
  };
  const obstacles = timeline
    .filter((pose) => {
      return pose.connectorVisible;
    })
    .flatMap((pose) => {
      return getConnectorObstaclesForPose(pose, metrics);
    });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getFoundationSlotDiagnostic({
      theme,
      shapeNeighbor: createFoundationNeighbor(
        "approaches.frame",
        "sketch.shape",
      ),
      motionNeighbor: createFoundationNeighbor(
        "approaches.lift",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getApproachCardBounds(
  index: number,
  timeline: readonly FoundationFramePose[],
  metrics: Readonly<FoundationThemeMetrics>,
): StockTextRectangle {
  const leftX = 80 + index * 440;
  const half = metrics.approachStrokeHalf;
  const initial: StockTextRectangle = {
    x: leftX + half,
    y: 180 + half,
    width: Math.max(0.01, 360 - half * 2),
    height: Math.max(0.01, 190 - half * 2),
  };
  return timeline
    .filter((pose) => {
      return pose.approachVisible[index];
    })
    .reduce<StockTextRectangle>((current, pose) => {
      return getIntersectedStockBounds(current, {
        x: STOCK_TEXT_CANVAS.x,
        y: STOCK_TEXT_CANVAS.y - pose.approachOffsetY[index],
        width: STOCK_TEXT_CANVAS.width,
        height: STOCK_TEXT_CANVAS.height,
      });
    }, initial);
}

function _buildApproachTextSlot(
  context: Readonly<FoundationBuildContext>,
  index: number,
  baseSlot: WrappedTextSlot,
  cardBounds: Readonly<StockTextRectangle>,
): WrappedTextSlot {
  const obstacles = context.timeline
    .filter((pose) => {
      return pose.approachVisible[index];
    })
    .flatMap((pose) => {
      return getApproachLocalObstaclesForPose(index, pose, context.metrics);
    });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: cardBounds.x,
        top: cardBounds.y,
        right: cardBounds.x + cardBounds.width,
        bottom: cardBounds.y + cardBounds.height,
      },
      obstacles,
    }),
    ...getFoundationSlotDiagnostic({
      theme: context.theme,
      shapeNeighbor: createFoundationNeighbor(
        `approaches.${index}.frame`,
        "sketch.shape",
      ),
      motionNeighbor: createFoundationNeighbor(
        `approaches.${index}.lift`,
        "motion.travel.easing",
      ),
    }),
  };
}

function _getApproachSlots(
  context: Readonly<FoundationBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  return input.approaches.flatMap((approach, index) => {
    const centerX = 80 + index * 440 + 180;
    const cardBounds = _getApproachCardBounds(index, timeline, metrics);
    const labelBase: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        SHARED_FOUNDATION_ITEM,
        ["approaches", index, "label"],
        approach.label,
        centerX,
        220,
        320,
        20,
        3,
      ),
      anchor: "middle",
    };
    const traitBase: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        SHARED_FOUNDATION_ITEM,
        ["approaches", index, "distinction"],
        approach.distinction,
        centerX,
        285,
        320,
        16,
        3,
      ),
      anchor: "middle",
    };
    return [
      _buildApproachTextSlot(context, index, labelBase, cardBounds),
      _buildApproachTextSlot(context, index, traitBase, cardBounds),
    ];
  });
}

function _createFoundationCopyBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return [
    {
      ...getStockLabelSlot(
        theme,
        SHARED_FOUNDATION_ITEM,
        ["foundationLabel"],
        input.foundationLabel,
        480,
        420,
        760,
        16,
        1,
      ),
      anchor: "middle",
    },
    {
      ...getStockLabelSlot(
        theme,
        SHARED_FOUNDATION_ITEM,
        ["sharedPrinciple"],
        input.sharedPrinciple,
        480,
        460,
        760,
        20,
        3,
      ),
      anchor: "middle",
    },
  ];
}

function _getFoundationCopySlots(
  context: Readonly<FoundationBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const obstacles = timeline
    .filter((pose) => {
      return pose.foundationVisible;
    })
    .flatMap((pose) => {
      return getFoundationObstaclesForPose(pose, metrics);
    });
  const clipEdges = { left: 80, top: 390, right: 880, bottom: 550 };
  const diagnostic = getFoundationSlotDiagnostic({
    theme,
    shapeNeighbor: createFoundationNeighbor(
      "foundation.groundLine",
      "sketch.shape",
    ),
    motionNeighbor: createFoundationNeighbor(
      "foundation.join",
      "motion.travel.easing",
    ),
  });
  return _createFoundationCopyBaseSlots(input, theme).map((baseSlot) => {
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: clipEdges,
        obstacles,
      }),
      ...diagnostic,
    };
  });
}

/**
 * Declares opening connector, both approach cards, and shared foundation copy
 * text slots for `shared-foundation`.
 */
export function getSharedFoundationTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: FoundationBuildContext = {
    input,
    theme,
    timeline: getFoundationTimelineFromTheme(theme),
    metrics: getFoundationThemeMetrics(theme),
  };
  const slots = [
    _getConnectorSlot(context),
    ..._getApproachSlots(context),
    ..._getFoundationCopySlots(context),
  ];
  return [...withStockTextClearance(slots, getFoundationClearanceRelations())];
}
