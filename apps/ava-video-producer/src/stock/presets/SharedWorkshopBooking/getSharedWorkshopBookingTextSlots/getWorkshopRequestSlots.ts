import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SHARED_WORKSHOP_ITEM,
  createWorkshopNeighbor,
  getWorkshopSlotDiagnostic,
  type WorkshopFramePose,
  type WorkshopThemeMetrics,
} from "../SharedWorkshopBookingTextGeometry";
import {
  getWorkshopRequestPoseObstacles,
  shiftWorkshopObstacles,
} from "./getWorkshopObstacleHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SharedWorkshopBooking.schema";

type WorkshopRequestSlotOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  timeline: readonly WorkshopFramePose[];
  metrics: Readonly<WorkshopThemeMetrics>;
  staticObstacles: readonly StockObstacleBox[];
  allDynamicObstacles: readonly StockObstacleBox[];
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _intersectCanvasPoses(
  initial: Readonly<StockTextRectangle>,
  deltas: ReadonlyArray<Readonly<{ deltaX: number; deltaY: number }>>,
): StockTextRectangle {
  return deltas.reduce<StockTextRectangle>((current, { deltaX, deltaY }) => {
    return getIntersectedStockBounds(current, {
      x: STOCK_TEXT_CANVAS.x - deltaX,
      y: STOCK_TEXT_CANVAS.y - deltaY,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, initial);
}

function _getShiftedStripObstacles(
  options: Readonly<WorkshopRequestSlotOptions>,
  index: number,
): StockObstacleBox[] {
  const { timeline, metrics, staticObstacles } = options;
  const refPose = timeline[0].requests[index];
  return timeline.flatMap((pose) => {
    const current = pose.requests[index];
    const poseBoxes = pose.requests.flatMap((reqPose, reqIndex) => {
      return getWorkshopRequestPoseObstacles(
        reqPose,
        metrics,
        reqIndex !== index,
      );
    });
    return shiftWorkshopObstacles(
      [...staticObstacles, ...poseBoxes],
      current.x - refPose.requestedX,
      current.y - refPose.requestedY,
    );
  });
}

function _toEdges(rect: Readonly<StockTextRectangle>) {
  return {
    left: rect.x,
    top: rect.y,
    right: rect.x + rect.width,
    bottom: rect.y + rect.height,
  };
}

function _buildStripNumberSlot(
  options: Readonly<WorkshopRequestSlotOptions>,
  index: number,
  diagnostic: ReturnType<typeof getWorkshopSlotDiagnostic>,
): WrappedTextSlot {
  const { theme, timeline, metrics } = options;
  const refPose = timeline[0].requests[index];
  const baseSlot = getStockLabelSlot(
    theme,
    SHARED_WORKSHOP_ITEM,
    ["requests", index, "stripNumber"],
    String(index + 1),
    refPose.requestedX + 10,
    refPose.requestedY + 26,
    40,
    16,
    1,
  );
  const deltas = timeline.map((pose) => {
    const current = pose.requests[index];
    return {
      deltaX: current.x - refPose.requestedX,
      deltaY: current.y - refPose.requestedY,
    };
  });
  const container = _intersectCanvasPoses(
    {
      x: refPose.requestedX + metrics.defaultHalf,
      y: refPose.requestedY + metrics.defaultHalf,
      width: Math.max(0.01, refPose.width - metrics.defaultHalf * 2),
      height: Math.max(0.01, 40 - metrics.defaultHalf * 2),
    },
    deltas,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: _toEdges(container),
      obstacles: _getShiftedStripObstacles(options, index),
    }),
    ...diagnostic,
  };
}

function _getShiftedPersonObstacles(
  options: Readonly<WorkshopRequestSlotOptions>,
  index: number,
  refPersonX: number,
  refPersonY: number,
): StockObstacleBox[] {
  const { timeline, metrics, staticObstacles } = options;
  return timeline.flatMap((pose) => {
    const current = pose.requests[index];
    const poseBoxes = pose.requests.flatMap((reqPose) => {
      return getWorkshopRequestPoseObstacles(reqPose, metrics, true);
    });
    return shiftWorkshopObstacles(
      [...staticObstacles, ...poseBoxes],
      current.personX - refPersonX,
      current.personY - refPersonY,
    );
  });
}

function _buildPersonNumberSlot(
  options: Readonly<WorkshopRequestSlotOptions>,
  index: number,
  diagnostic: ReturnType<typeof getWorkshopSlotDiagnostic>,
): WrappedTextSlot {
  const { theme, timeline } = options;
  const refPose = timeline[0].requests[index];
  const refPersonX = refPose.requestedX + refPose.width / 2;
  const refPersonY = refPose.requestedY - 28;
  const baseSlot = getStockLabelSlot(
    theme,
    SHARED_WORKSHOP_ITEM,
    ["requests", index, "personNumber"],
    String(index + 1),
    refPersonX - 28,
    refPersonY - 18,
    20,
    12,
    1,
  );
  const deltas = timeline.map((pose) => {
    const current = pose.requests[index];
    return {
      deltaX: current.personX - refPersonX,
      deltaY: current.personY - refPersonY,
    };
  });
  const container = _intersectCanvasPoses(STOCK_TEXT_CANVAS, deltas);
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: _toEdges(container),
      obstacles: _getShiftedPersonObstacles(
        options,
        index,
        refPersonX,
        refPersonY,
      ),
    }),
    ...diagnostic,
  };
}

function _buildStaticRequestSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  index: number,
  sceneObstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const legendBase = getStockLabelSlot(
    theme,
    SHARED_WORKSHOP_ITEM,
    ["requests", index, "legendNumber"],
    String(index + 1),
    48,
    130 + index * 58,
    30,
    14,
    1,
  );
  const participantBase = getStockLabelSlot(
    theme,
    SHARED_WORKSHOP_ITEM,
    ["requests", index, "participant"],
    input.requests[index].participant,
    85,
    130 + index * 58,
    245,
    14,
    3,
  );
  return [legendBase, participantBase].map((baseSlot) => {
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: CANVAS_EDGES,
        obstacles: sceneObstacles,
      }),
    };
  });
}

/**
 * Declares legend numbers, participant names, and moving strip and person
 * badge number slots for every request in `shared-workshop-booking`.
 */
export function getWorkshopRequestSlots(
  options: Readonly<WorkshopRequestSlotOptions>,
): WrappedTextSlot[] {
  const { input, theme, staticObstacles, allDynamicObstacles } = options;
  const hasAnyBooking = input.requests.some((request) => {
    return request.agreedSlotId !== null;
  });
  const motionKinds: ReadonlyArray<"travel" | "entrance" | "exit"> =
    hasAnyBooking && input.showUsageTurns
      ? ["travel", "entrance", "exit"]
      : hasAnyBooking
        ? ["travel"]
        : [];
  const movingDiag = getWorkshopSlotDiagnostic({
    theme,
    boxNeighbor: createWorkshopNeighbor("request.strip", "sketch.box"),
    shapeNeighbor: createWorkshopNeighbor("request.arm", "sketch.shape"),
    motionKinds,
    motionNeighbor: createWorkshopNeighbor(
      "request.motion",
      "motion.travel.easing",
    ),
  });
  const sceneObstacles = [...staticObstacles, ...allDynamicObstacles];
  return input.requests.flatMap((_request, index) => {
    const [legendSlot, participantSlot] = _buildStaticRequestSlots(
      input,
      theme,
      index,
      sceneObstacles,
    );
    return [
      _buildStripNumberSlot(options, index, movingDiag),
      legendSlot,
      participantSlot,
      _buildPersonNumberSlot(options, index, movingDiag),
    ];
  });
}
