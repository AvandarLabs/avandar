import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  getStockRawSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  COORDINATION_ITEM,
  COORDINATION_UNIT_HALF_STROKE,
  createCoordinationNeighbor,
  getCoordinationOpenPlaces,
  getCoordinationSlotDiagnostic,
} from "../CommunityCoordinationTableTextGeometry";
import { getCoordinationDynamicObstacles } from "./getCoordinationObstacles";
import {
  getCoordinationCircleInnerBounds,
  type CoordinationSlotContext,
} from "./getCoordinationPlaceSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

function _getPlanObstacles(
  context: Readonly<CoordinationSlotContext>,
  phase: "initial" | "agreed",
): StockObstacleBox[] {
  const { input, metrics, timeline, obstacles } = context;
  const poses =
    phase === "initial" ? timeline.slice(0, 108) : timeline.slice(108);
  return [
    obstacles.tableSurface,
    ...obstacles.placeCircles,
    ...obstacles.teamLegendMarkers,
    ...(phase === "agreed" ? obstacles.openPlaceCircles : []),
    ...getCoordinationDynamicObstacles(input, metrics, poses),
  ];
}

function _buildPlanSlot(
  context: Readonly<CoordinationSlotContext>,
  phase: "initial" | "agreed",
): WrappedTextSlot {
  const { input, theme, obstacles } = context;
  const base = getStockLabelSlot(
    theme,
    COORDINATION_ITEM,
    ["planLabels", phase],
    input.planLabels[phase],
    50,
    60,
    860,
    16,
    2,
  );
  const hasOpen =
    phase === "agreed" &&
    input.showUnassignedRequests &&
    obstacles.openPlaceCircles.length > 0;
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: CANVAS_EDGES,
      obstacles: _getPlanObstacles(context, phase),
    }),
    ...getCoordinationSlotDiagnostic({
      theme,
      boxNeighbor: createCoordinationNeighbor("table.surface", "sketch.box"),
      shapeNeighbor: createCoordinationNeighbor(
        hasOpen ? "openRequests.key" : "actors.handlerArm",
        "sketch.shape",
      ),
      motionNeighbor: createCoordinationNeighbor(
        "teams.movingMarker",
        "motion.travel.easing",
      ),
    }),
  };
}

function _buildOpenKeySlot(
  theme: ResolvedVideoTheme,
  index: number,
  cx: number,
): SingleLineTextSlot {
  const base = getStockRawSlot(theme, {
    item: COORDINATION_ITEM,
    slotId: `openRequests.${index}.key`,
    fieldPath: ["places", index],
    text: String.fromCharCode(65 + index),
    x: cx,
    y: 86,
    width: 18,
    anchor: "middle",
    nativeAttributes: true,
  });
  const bounds = getCoordinationCircleInnerBounds(
    base,
    cx,
    82,
    9,
    COORDINATION_UNIT_HALF_STROKE,
  );
  return {
    ...base,
    width: bounds.width,
    availableBounds: bounds,
    ...getCoordinationSlotDiagnostic({
      theme,
      shapeNeighbor: createCoordinationNeighbor(
        `openRequests.${index}.circle`,
        "sketch.shape",
      ),
    }),
  };
}

function _buildOpenLabelSlot(
  context: Readonly<CoordinationSlotContext>,
  index: number,
  ordinal: number,
  cx: number,
): WrappedTextSlot {
  const { input, theme, obstacles } = context;
  const base = getStockLabelSlot(
    theme,
    COORDINATION_ITEM,
    ["planLabels", "unassigned"],
    input.planLabels.unassigned,
    cx + 20,
    86,
    405,
    12,
    2,
  );
  return {
    ...base,
    slotId: `openRequests.${index}.label`,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: CANVAS_EDGES,
      obstacles: [
        obstacles.tableSurface,
        ...obstacles.openPlaceCircles,
        ...obstacles.placeCircles,
        ...obstacles.teamLegendMarkers,
      ],
    }),
    ...getCoordinationSlotDiagnostic({
      theme,
      boxNeighbor:
        ordinal > 0
          ? createCoordinationNeighbor("table.surface", "sketch.box")
          : undefined,
      shapeNeighbor: createCoordinationNeighbor(
        `openRequests.${index}.circle`,
        "sketch.shape",
      ),
    }),
  };
}

function _buildCommunitySlot(
  context: Readonly<CoordinationSlotContext>,
  dynamicObstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const { input, theme, obstacles } = context;
  const base = getStockLabelSlot(
    theme,
    COORDINATION_ITEM,
    ["communityLabel"],
    input.communityLabel,
    340,
    530,
    580,
    14,
    2,
  );
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: CANVAS_EDGES,
      obstacles: [
        obstacles.tableSurface,
        ...obstacles.placeCards,
        ...obstacles.teamAssignmentShapes,
        ...dynamicObstacles,
      ],
    }),
    ...getCoordinationSlotDiagnostic({
      theme,
      boxNeighbor: createCoordinationNeighbor("table.surface", "sketch.box"),
      shapeNeighbor: createCoordinationNeighbor(
        "actors.representativeArm",
        "sketch.shape",
      ),
      motionNeighbor: createCoordinationNeighbor(
        "actors.representativeArm",
        "motion.travel.easing",
      ),
    }),
  };
}

function _buildScenarioCaptionSlot(
  context: Readonly<CoordinationSlotContext>,
): WrappedTextSlot {
  const { input, theme, obstacles } = context;
  const base = getStockLabelSlot(
    theme,
    COORDINATION_ITEM,
    ["scenarioCaption"],
    input.scenarioCaption,
    40,
    579,
    880,
    12,
    2,
  );
  const hasFourthCard = input.places.length >= 4;
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: CANVAS_EDGES,
      obstacles: hasFourthCard ? [obstacles.placeCards[3]] : [],
    }),
    ...getCoordinationSlotDiagnostic({
      theme,
      boxNeighbor: hasFourthCard
        ? createCoordinationNeighbor("places.3.card", "sketch.box")
        : undefined,
    }),
  };
}

/** Declares plan-status, open-request, community, and caption slots. */
export function getCoordinationPlanAndContextSlots(
  context: Readonly<CoordinationSlotContext>,
): TextSlot[] {
  const { input, theme, metrics, timeline } = context;
  const openSlots = input.showUnassignedRequests
    ? getCoordinationOpenPlaces(input).flatMap(({ index }, ordinal) => {
        const cx = 25 + ordinal * 460;
        return [
          _buildOpenKeySlot(theme, index, cx),
          _buildOpenLabelSlot(context, index, ordinal, cx),
        ];
      })
    : [];
  const dynamicObstacles = getCoordinationDynamicObstacles(
    input,
    metrics,
    timeline,
  );
  return [
    _buildPlanSlot(context, "initial"),
    _buildPlanSlot(context, "agreed"),
    ...openSlots,
    _buildCommunitySlot(context, dynamicObstacles),
    _buildScenarioCaptionSlot(context),
  ];
}
