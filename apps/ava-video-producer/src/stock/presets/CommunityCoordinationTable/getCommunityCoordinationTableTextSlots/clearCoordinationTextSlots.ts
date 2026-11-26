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
  createCoordinationNeighbor,
  getCoordinationSlotDiagnostic,
  type CoordinationSlotDiagnostic,
} from "../CommunityCoordinationTableTextGeometry";
import {
  getCoordinationDynamicObstacles,
  type CoordinationObstacle,
} from "./getCoordinationObstacles";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { CoordinationSlotContext } from "./getCoordinationPlaceSlots";

type SlotObstaclePlan = Readonly<{
  obstacles: readonly CoordinationObstacle[];
  enclosingBox?: string;
  enclosingShape?: string;
}>;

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

type DynamicSlices = Readonly<{
  initial: readonly CoordinationObstacle[];
  agreed: readonly CoordinationObstacle[];
  all: readonly CoordinationObstacle[];
}>;

function _getPlanOrOpenObstaclePlan(
  slotId: string,
  context: Readonly<CoordinationSlotContext>,
  dynamic: DynamicSlices,
): SlotObstaclePlan | undefined {
  const { obstacles } = context;
  const shared = [
    obstacles.tableSurface,
    ...obstacles.placeCircles,
    ...obstacles.teamLegendMarkers,
  ];
  if (slotId === "planLabels.initial") {
    return { obstacles: [...shared, ...dynamic.initial] };
  }
  if (slotId === "planLabels.agreed") {
    return {
      obstacles: [...shared, ...obstacles.openPlaceCircles, ...dynamic.agreed],
    };
  }
  if (slotId.startsWith("openRequests.") && slotId.endsWith(".key")) {
    return { obstacles: [], enclosingShape: `${slotId}.circle` };
  }
  if (slotId.startsWith("openRequests.")) {
    return {
      obstacles: [...shared, ...obstacles.openPlaceCircles, ...dynamic.agreed],
    };
  }
  return undefined;
}

function _getRailObstaclePlan(
  slotId: string,
  context: Readonly<CoordinationSlotContext>,
  dynamicAll: readonly CoordinationObstacle[],
): SlotObstaclePlan {
  const { obstacles } = context;
  if (
    slotId.endsWith(".key") ||
    slotId.endsWith("AssignmentKey") ||
    slotId.endsWith(".assignmentKey")
  ) {
    return { obstacles: [], enclosingShape: `${slotId}.circle` };
  }
  if (slotId.endsWith(".legendKey")) {
    return { obstacles: [], enclosingBox: `${slotId}.marker` };
  }
  if (slotId.endsWith(".requestLabel")) {
    return {
      obstacles: [...obstacles.placeConnectors, ...dynamicAll],
      enclosingBox: `${slotId}.card`,
    };
  }
  if (slotId.startsWith("places.")) {
    return {
      obstacles: [
        obstacles.tableSurface,
        ...obstacles.placeCircles,
        ...obstacles.placeCards,
        ...obstacles.placeConnectors,
        ...obstacles.openPlaceCircles,
        ...dynamicAll,
      ],
    };
  }
  return {
    obstacles: [
      obstacles.tableSurface,
      ...obstacles.teamLegendMarkers,
      ...obstacles.teamAssignmentShapes,
      ...obstacles.openPlaceCircles,
      ...dynamicAll,
    ],
  };
}

function _getSlotObstaclePlan(
  slotId: string,
  context: Readonly<CoordinationSlotContext>,
  dynamic: DynamicSlices,
): SlotObstaclePlan {
  const topPlan = _getPlanOrOpenObstaclePlan(slotId, context, dynamic);
  if (topPlan) {
    return topPlan;
  }
  const { obstacles } = context;
  if (slotId === "communityLabel" || slotId === "scenarioCaption") {
    return {
      obstacles: [
        obstacles.tableSurface,
        ...obstacles.placeCards,
        ...obstacles.teamAssignmentShapes,
        ...dynamic.all,
      ],
    };
  }
  return _getRailObstaclePlan(slotId, context, dynamic.all);
}

function _doesTighten(
  bands: readonly StockObstacleBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly CoordinationObstacle[],
  predicate: (obstacle: CoordinationObstacle) => boolean,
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
  context: Readonly<CoordinationSlotContext>,
  bands: readonly StockObstacleBox[],
  baseRect: Readonly<StockTextRectangle>,
  plan: SlotObstaclePlan,
): CoordinationSlotDiagnostic | undefined {
  const hasBox =
    plan.enclosingBox !== undefined ||
    _doesTighten(bands, baseRect, plan.obstacles, (obstacle) => {
      return obstacle.kind === "box";
    });
  const hasShape =
    plan.enclosingShape !== undefined ||
    _doesTighten(bands, baseRect, plan.obstacles, (obstacle) => {
      return obstacle.kind === "shape";
    });
  const hasMotion = _doesTighten(
    bands,
    baseRect,
    plan.obstacles,
    (obstacle) => {
      return Boolean(obstacle.isTravel);
    },
  );
  return getCoordinationSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: hasBox
      ? createCoordinationNeighbor(plan.enclosingBox ?? slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createCoordinationNeighbor(
          plan.enclosingShape ?? slotId,
          "sketch.shape",
        )
      : undefined,
    motionNeighbor: hasMotion
      ? createCoordinationNeighbor(slotId, "motion.travel.easing")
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

function _clearOneSlot(
  slot: TextSlot,
  context: Readonly<CoordinationSlotContext>,
  dynamic: DynamicSlices,
): TextSlot {
  if (slot.slotId.endsWith(".ordinal") || slot.text.trim().length === 0) {
    return slot;
  }
  const plan = _getSlotObstaclePlan(slot.slotId, context, dynamic);
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const bands = _getSlotBands(slot);
  const cleared = getBoundsClearedOfObstacles({
    bands,
    initial: _createEdgesFromRect(baseRect),
    obstacles: plan.obstacles,
  });
  return {
    ...slot,
    ...(slot.policy === "single-line" ? { width: cleared.width } : {}),
    availableBounds: cleared,
    ..._getDifferentialDiagnostic(slot.slotId, context, bands, baseRect, plan),
  };
}

/**
 * Clears post-text-clearance `community-coordination-table` slots against
 * active static and dynamic obstacles with differential geometry attribution.
 */
export function clearCoordinationTextSlots(
  slots: readonly TextSlot[],
  context: Readonly<CoordinationSlotContext>,
): TextSlot[] {
  const { input, metrics, timeline } = context;
  const initial = getCoordinationDynamicObstacles(
    input,
    metrics,
    timeline.slice(0, 108),
  );
  const agreed = getCoordinationDynamicObstacles(
    input,
    metrics,
    timeline.slice(108),
  );
  const dynamic: DynamicSlices = {
    initial,
    agreed,
    all: [...initial, ...agreed],
  };
  return slots
    .map((slot) => {
      return _clearOneSlot(slot, context, dynamic);
    })
    .map(_clampClearedSlot);
}
