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
  createClassroomNeighbor,
  getClassroomSlotDiagnostic,
} from "../ClassroomDayPresenceTextGeometry";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ClassroomSlotBuildContext } from "./getClassroomDeskTextSlots";
import type { ClassroomObstacle } from "./getClassroomObstaclesForPose";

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

function _clearAcrossPoses(
  bands: readonly StockObstacleBox[],
  baseRect: Readonly<StockTextRectangle>,
  poseObstacles: ClassroomSlotBuildContext["poseObstacles"],
  predicate: (obstacle: ClassroomObstacle) => boolean,
): StockTextRectangle {
  const initial = _createEdgesFromRect(baseRect);
  return poseObstacles.reduce<StockTextRectangle>((current, { obstacles }) => {
    return getIntersectedStockBounds(
      current,
      getBoundsClearedOfObstacles({
        bands,
        initial,
        obstacles: obstacles.filter(predicate),
      }),
    );
  }, baseRect);
}

function _getTextEffectRole(
  slotId: string,
): "body" | "data" | "secondary" | undefined {
  if (/^days\.\d+\.number$/.test(slotId)) {
    return "secondary";
  }
  if (/^learners\.\d+\.unknown$/.test(slotId)) {
    return "body";
  }
  return /^learners\.\d+\.impressions\.\d+$/.test(slotId) ? "data" : undefined;
}

function _getClassroomDifferentialDiagnostic(
  context: ClassroomSlotBuildContext,
  textEffectRole: "body" | "data" | "secondary" | undefined,
  bands: readonly StockObstacleBox[],
  baseRect: Readonly<StockTextRectangle>,
  ignoreCrossFade: number | undefined,
  isActive: (obstacle: ClassroomObstacle) => boolean,
): ReturnType<typeof getClassroomSlotDiagnostic> {
  const doesTighten = (kind: ClassroomObstacle["kind"]): boolean => {
    return !_boundsMatch(
      baseRect,
      _clearAcrossPoses(bands, baseRect, context.poseObstacles, (obstacle) => {
        return isActive(obstacle) && obstacle.kind === kind;
      }),
    );
  };
  return getClassroomSlotDiagnostic({
    theme: context.theme,
    textEffectRole,
    boxNeighbor: doesTighten("box")
      ? createClassroomNeighbor("classroom.box", "sketch.box")
      : undefined,
    shapeNeighbor: doesTighten("shape")
      ? createClassroomNeighbor("classroom.shape", "sketch.shape")
      : undefined,
    motionNeighbor:
      ignoreCrossFade !== undefined || doesTighten("motion")
        ? createClassroomNeighbor("desks.silhouette", "motion.reveal.easing")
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

function _clearOneClassroomSlot(
  slot: TextSlot,
  context: ClassroomSlotBuildContext,
): TextSlot {
  const textEffectRole = _getTextEffectRole(slot.slotId);
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      ...getClassroomSlotDiagnostic({ theme: context.theme, textEffectRole }),
    };
  }
  const unknownMatch = slot.slotId.match(/^learners\.(\d+)\.unknown$/);
  const ignoreCrossFade = unknownMatch ? Number(unknownMatch[1]) : undefined;
  const isActive = (obstacle: ClassroomObstacle): boolean => {
    return (
      ignoreCrossFade === undefined ||
      obstacle.crossFadeLearnerIndex !== ignoreCrossFade
    );
  };
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const bands = _getSlotBands(slot);
  return {
    ...slot,
    availableBounds: _clearAcrossPoses(
      bands,
      baseRect,
      context.poseObstacles,
      isActive,
    ),
    ..._getClassroomDifferentialDiagnostic(
      context,
      textEffectRole,
      bands,
      baseRect,
      ignoreCrossFade,
      isActive,
    ),
  };
}

/**
 * Clears post-text-clearance `classroom-day-presence` slots against active
 * pose obstacles and attaches differential geometry and text-effect
 * diagnostics.
 */
export function clearClassroomTextSlots(
  slots: readonly TextSlot[],
  context: ClassroomSlotBuildContext,
): TextSlot[] {
  return slots
    .map((slot) => {
      return _clearOneClassroomSlot(slot, context);
    })
    .map(_clampClearedSlot);
}
