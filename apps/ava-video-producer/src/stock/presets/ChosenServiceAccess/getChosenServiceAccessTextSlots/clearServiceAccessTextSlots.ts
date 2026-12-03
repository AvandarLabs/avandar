import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createServiceAccessNeighbor,
  getServiceAccessSlotDiagnostic,
  type ServiceAccessFramePose,
} from "../ChosenServiceAccessTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ServiceAccessPoseObstacles } from "./getServiceAccessObstaclesForPose";

/** One sampled loop pose paired with its categorized scene obstacles. */
export type ServiceAccessPoseObstaclesEntry = Readonly<{
  pose: ServiceAccessFramePose;
  obstacles: ServiceAccessPoseObstacles;
}>;

type ObstacleSelector = (
  obstacles: ServiceAccessPoseObstacles,
) => readonly StockObstacleBox[];

type ClearPoseQuery = Readonly<{
  bands: readonly StockObstacleBox[];
  poseObstacles: readonly ServiceAccessPoseObstaclesEntry[];
  includePose: (pose: ServiceAccessFramePose) => boolean;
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

function _clearAcrossPoses(
  query: ClearPoseQuery,
  baseRect: Readonly<StockTextRectangle>,
  selectObstacles: ObstacleSelector,
): StockTextRectangle {
  const initial = _createEdgesFromRect(baseRect);
  return query.poseObstacles.reduce<StockTextRectangle>(
    (current, { pose, obstacles }) => {
      if (!query.includePose(pose)) {
        return current;
      }
      return getIntersectedStockBounds(
        current,
        getBoundsClearedOfObstacles({
          bands: query.bands,
          initial,
          obstacles: selectObstacles(obstacles),
        }),
      );
    },
    baseRect,
  );
}

function _doesTighten(
  query: ClearPoseQuery,
  baseRect: Readonly<StockTextRectangle>,
  selectObstacles: ObstacleSelector,
): boolean {
  return !_boundsMatch(
    baseRect,
    _clearAcrossPoses(query, baseRect, selectObstacles),
  );
}

function _getDifferentialDiagnostic(
  slot: TextSlot,
  theme: ResolvedVideoTheme,
  query: ClearPoseQuery,
  baseRect: Readonly<StockTextRectangle>,
): ReturnType<typeof getServiceAccessSlotDiagnostic> {
  const staticShapes = _clearAcrossPoses(query, baseRect, (poseObstacles) => {
    return poseObstacles.staticShapeObstacles;
  });
  const boxBase = slot.y > 356 ? staticShapes : baseRect;
  const boxTightens = _doesTighten(query, boxBase, (poseObstacles) => {
    return poseObstacles.boxObstacles;
  });
  const shapeTightens = _doesTighten(query, baseRect, (poseObstacles) => {
    return [
      ...poseObstacles.staticShapeObstacles,
      ...poseObstacles.motionObstacles,
    ];
  });
  const motionTightens = _doesTighten(query, baseRect, (poseObstacles) => {
    return poseObstacles.motionObstacles;
  });
  return getServiceAccessSlotDiagnostic({
    theme,
    boxNeighbor: boxTightens
      ? createServiceAccessNeighbor("services.frame", "sketch.box")
      : undefined,
    shapeNeighbor: shapeTightens
      ? createServiceAccessNeighbor("scene.accessShapes", "sketch.shape")
      : undefined,
    motionNeighbor: motionTightens
      ? createServiceAccessNeighbor(
          "scene.travelMotion",
          "motion.travel.easing",
        )
      : undefined,
  });
}

function _clearOnePostTextSlot(
  slot: TextSlot,
  theme: ResolvedVideoTheme,
  poseEntries: readonly ServiceAccessPoseObstaclesEntry[],
): TextSlot {
  if (slot.policy === "single-line" || slot.text.trim().length === 0) {
    return slot;
  }
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const query: ClearPoseQuery = {
    bands: getStockSlotLineBounds(slot),
    poseObstacles: poseEntries,
    includePose: (pose) => {
      return slot.slotId !== "labels.choice" || pose.showChoiceLabel;
    },
  };
  return {
    ...slot,
    availableBounds: _clearAcrossPoses(query, baseRect, (poseObstacles) => {
      return poseObstacles.allObstacles;
    }),
    ..._getDifferentialDiagnostic(slot, theme, query, baseRect),
  };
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

/**
 * Clears post-text-clearance `chosen-service-access` slots against pose
 * obstacles with differential box, shape, and travel-easing attribution.
 */
export function clearServiceAccessTextSlots(
  slots: readonly TextSlot[],
  theme: ResolvedVideoTheme,
  poseObstacles: readonly ServiceAccessPoseObstaclesEntry[],
): TextSlot[] {
  return slots
    .map((slot) => {
      return _clearOnePostTextSlot(slot, theme, poseObstacles);
    })
    .map(_clampClearedSlot);
}
