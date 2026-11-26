import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import { getAssignmentsFromLocations } from "../getAssignmentsFromLocations";
import {
  LOCATION_BOUNDARY_ITEM,
  createLocationNeighbor,
  getLocationSlotDiagnostic,
  getLocationThemeMetrics,
  getLocationTimelineFromTheme,
} from "../LocationUncertaintyBoundaryTextGeometry";
import { getLocationClearanceRelations } from "./getLocationClearanceRelations";
import {
  getLocationDistrictSlots,
  type LocationBuildContext,
} from "./getLocationDistrictSlots";
import { getLocationObstacleBoxes } from "./getLocationObstacleBoxes";
import { getLocationRowSlots } from "./getLocationRowSlots";
import {
  getLocationSummarySpecs,
  type LocationSummarySpec,
} from "./getLocationSummarySpecs";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../LocationUncertaintyBoundary.schema";

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _getDistrictNeighborBoxes(
  theme: ResolvedVideoTheme,
  summarySpecs: readonly LocationSummarySpec[],
): StockObstacleBox[] {
  return summarySpecs
    .filter((spec) => {
      return spec.checksDistrictLift;
    })
    .flatMap((spec) => {
      const slot = getStockLabelSlot(
        theme,
        LOCATION_BOUNDARY_ITEM,
        spec.fieldPath,
        spec.text,
        spec.x,
        spec.y,
        spec.width,
        spec.fontSize,
        spec.maxLines,
      );
      const paint = getStockTextPaint(slot);
      return paint
        ? [
            {
              xMin: paint.xMin,
              xMax: paint.xMax,
              yMin: paint.yMin,
              yMax: paint.yMax,
            },
          ]
        : [];
    });
}

function _buildSummarySlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<LocationSummarySpec>,
  obstacles: readonly StockObstacleBox[],
  districtWorldBoxes: readonly StockObstacleBox[],
): WrappedTextSlot {
  const baseSlot = getStockLabelSlot(
    theme,
    LOCATION_BOUNDARY_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.fontSize,
    spec.maxLines,
  );
  const slotObstacles = spec.checksDistrictLift
    ? [...obstacles, ...districtWorldBoxes]
    : obstacles;
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles: slotObstacles,
    }),
    ...getLocationSlotDiagnostic({
      theme,
      boxNeighbor: spec.hasBoxNeighbor
        ? createLocationNeighbor("location.box", "sketch.box")
        : undefined,
      shapeNeighbor: spec.hasShapeNeighbor
        ? createLocationNeighbor("location.shape", "sketch.shape")
        : undefined,
      motionNeighbor: spec.hasMotionNeighbor
        ? createLocationNeighbor("location.motion", "motion.reveal.easing")
        : undefined,
    }),
  };
}

function _createContext(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): { context: LocationBuildContext; definiteCount: number } {
  const assignments = getAssignmentsFromLocations(input);
  const focusedIndex = Math.max(
    0,
    assignments.findIndex((location) => {
      return location.id === input.focusedLocationId;
    }),
  );
  const definiteCount = assignments.filter((location) => {
    return location.district >= 0;
  }).length;
  return {
    definiteCount,
    context: {
      input,
      theme,
      assignments,
      possibleDistricts: new Set(assignments[focusedIndex]?.possible ?? []),
      focusedIndex,
      metrics: getLocationThemeMetrics(theme),
      timeline: getLocationTimelineFromTheme(theme),
    },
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
 * Declares every header, summary, moving district, pin, and assignment-row
 * text slot for `location-uncertainty-boundary`.
 */
export function getLocationUncertaintyBoundaryTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const { context, definiteCount } = _createContext(input, theme);
  const obstaclesWithFocus = context.timeline.flatMap((pose) => {
    return getLocationObstacleBoxes(context, pose, true);
  });
  const obstaclesWithoutFocus = context.timeline.flatMap((pose) => {
    return getLocationObstacleBoxes(context, pose, false);
  });
  const summarySpecs = getLocationSummarySpecs(input, definiteCount);
  const { slots: districtSlots, worldPaintBoxes } = getLocationDistrictSlots(
    context,
    _getDistrictNeighborBoxes(theme, summarySpecs),
  );
  const summarySlots = summarySpecs.map((spec) => {
    return _buildSummarySlot(theme, spec, obstaclesWithFocus, worldPaintBoxes);
  });
  const rowSlots = getLocationRowSlots(
    context,
    obstaclesWithFocus,
    obstaclesWithoutFocus,
  );
  const slots = [...summarySlots, ...districtSlots, ...rowSlots];
  return withStockTextClearance(
    slots,
    getLocationClearanceRelations(input),
  ).map(_clampClearedSlot);
}
