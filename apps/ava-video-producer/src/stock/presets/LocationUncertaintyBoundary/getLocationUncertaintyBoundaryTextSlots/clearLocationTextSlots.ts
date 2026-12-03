import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  createLocationNeighbor,
  getLocationSlotDiagnostic,
  type LocationFramePose,
  type LocationSlotDiagnostic,
} from "../LocationUncertaintyBoundaryTextGeometry";
import {
  clearLocationObstacleBands,
  doesCategoryContributeToEdge,
  getAssignmentRowIndexFromSlotId,
  getDistrictIndexFromSlotId,
  hasVisibleLocationText,
  makePlainLocationTextObstacleFromPaint,
  shiftLocationObstaclesY,
} from "./clearLocationObstacleBands";
import {
  clearLocationDistrictSlot,
  type LocationBuildContext,
  type UniqueLocationPose,
} from "./getLocationDistrictSlots";
import {
  getLocationObstacleBoxes,
  getLocationStaticObstacles,
  type LocationObstacle,
} from "./getLocationObstacleBoxes";
import { getFocusedRowInteriorBounds } from "./getLocationRowSlots";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

type StationaryDiagnosticOptions = Readonly<{
  slotId: string;
  context: LocationBuildContext;
  bands: readonly StockSlotLineBox[];
  baseRect: StockTextRectangle;
  allRect: StockTextRectangle;
  obstacles: readonly LocationObstacle[];
  isFocusedRow: boolean;
}>;

function _matchesCategoryEdge(
  options: StationaryDiagnosticOptions,
  predicate: (obstacle: LocationObstacle) => boolean,
): boolean {
  const { bands, baseRect, allRect, obstacles } = options;
  return doesCategoryContributeToEdge(
    baseRect,
    allRect,
    clearLocationObstacleBands(bands, baseRect, obstacles.filter(predicate)),
  );
}

function _getStationaryDiagnostic(
  options: StationaryDiagnosticOptions,
): LocationSlotDiagnostic | undefined {
  const { slotId, context, isFocusedRow } = options;
  const needsBox = context.theme.semantic.sketch.box.roughness > 0;
  const needsShape = context.theme.semantic.sketch.shape.roughness > 0;
  const needsReveal =
    getLocationSlotDiagnostic({
      theme: context.theme,
      motionNeighbor: createLocationNeighbor(slotId, "motion.reveal.easing"),
    }) !== undefined;
  if (!needsBox && !needsShape && !needsReveal) {
    return undefined;
  }
  const hasBox =
    needsBox &&
    (isFocusedRow ||
      _matchesCategoryEdge(options, (obstacle) => {
        return obstacle.kind === "box";
      }));
  const hasShape =
    needsShape &&
    _matchesCategoryEdge(options, (obstacle) => {
      return obstacle.kind === "shape";
    });
  const hasReveal =
    needsReveal &&
    _matchesCategoryEdge(options, (obstacle) => {
      return obstacle.motion === "reveal";
    });
  return getLocationSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: hasBox
      ? createLocationNeighbor(slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createLocationNeighbor(slotId, "sketch.shape")
      : undefined,
    motionNeighbor: hasReveal
      ? createLocationNeighbor(slotId, "motion.reveal.easing")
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

function _toStationaryTextObstacles(
  slots: readonly TextSlot[],
): LocationObstacle[] {
  return slots
    .filter((slot) => {
      return getDistrictIndexFromSlotId(slot.slotId) === undefined;
    })
    .flatMap((slot) => {
      return makePlainLocationTextObstacleFromPaint({
        paint: getStockTextPaint(slot),
      });
    });
}

function _getUniqueLocationPoses(
  context: Readonly<LocationBuildContext>,
): UniqueLocationPose[] {
  const uniqueMap = new Map<string, LocationFramePose>();
  context.timeline.forEach((pose) => {
    const key = `${pose.footprintRamp}|${pose.lift}|${pose.bracketRamp}`;
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, pose);
    }
  });
  return [...uniqueMap.values()].map((pose) => {
    return { pose, dynamicObstacles: getLocationObstacleBoxes(context, pose) };
  });
}

function _getDistrictWorldObstacles(
  context: Readonly<LocationBuildContext>,
  districtSlots: readonly TextSlot[],
  uniquePoses: readonly UniqueLocationPose[],
): LocationObstacle[] {
  const liftValues = [
    ...new Set(
      uniquePoses.map((entry) => {
        return entry.pose.lift;
      }),
    ),
  ];
  return liftValues.flatMap((lift) => {
    return districtSlots.flatMap((slot) => {
      const index = getDistrictIndexFromSlotId(slot.slotId);
      const isPossible =
        index !== undefined && context.possibleDistricts.has(index);
      return isPossible
        ? shiftLocationObstaclesY(
            makePlainLocationTextObstacleFromPaint({
              paint: getStockTextPaint(slot),
              motion: "reveal",
            }),
            -8 * lift,
          )
        : [];
    });
  });
}

function _clearStationarySlot(
  slot: TextSlot,
  context: LocationBuildContext,
  obstaclesWithFocus: readonly LocationObstacle[],
  obstaclesWithoutFocus: readonly LocationObstacle[],
): TextSlot {
  if (!hasVisibleLocationText(slot) || slot.policy === "single-line") {
    return _clampClearedSlot(slot);
  }
  const rowIndex = getAssignmentRowIndexFromSlotId(slot.slotId);
  const isFocusedRow =
    rowIndex !== undefined && rowIndex === context.focusedIndex;
  const rawBase = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const baseRect = isFocusedRow
    ? getIntersectedStockBounds(
        rawBase,
        getFocusedRowInteriorBounds(slot, rowIndex, context.metrics),
      )
    : rawBase;
  const obstacles = isFocusedRow ? obstaclesWithoutFocus : obstaclesWithFocus;
  const bands = getStockSlotLineBounds(slot);
  const cleared = clearLocationObstacleBands(bands, baseRect, obstacles);
  return _clampClearedSlot({
    ...slot,
    availableBounds: cleared,
    ..._getStationaryDiagnostic({
      slotId: slot.slotId,
      context,
      bands,
      baseRect,
      allRect: cleared,
      obstacles,
      isFocusedRow,
    }),
  });
}

type LocationObstacleSets = Readonly<{
  uniquePoses: UniqueLocationPose[];
  staticWithFocus: LocationObstacle[];
  obstaclesWithFocus: LocationObstacle[];
  obstaclesWithoutFocus: LocationObstacle[];
  stationaryTextObstacles: LocationObstacle[];
}>;

function _createObstacleSets(
  slots: readonly TextSlot[],
  context: Readonly<LocationBuildContext>,
  districtSlots: readonly TextSlot[],
): LocationObstacleSets {
  const uniquePoses = _getUniqueLocationPoses(context);
  const sharedDynamic = [
    ...uniquePoses.flatMap((entry) => {
      return entry.dynamicObstacles;
    }),
    ..._getDistrictWorldObstacles(context, districtSlots, uniquePoses),
  ];
  const staticWithFocus = getLocationStaticObstacles(context, true);
  const staticWithoutFocus = getLocationStaticObstacles(context, false);
  return {
    uniquePoses,
    staticWithFocus,
    obstaclesWithFocus: [...staticWithFocus, ...sharedDynamic],
    obstaclesWithoutFocus: [...staticWithoutFocus, ...sharedDynamic],
    stationaryTextObstacles: _toStationaryTextObstacles(slots),
  };
}

/**
 * Clears post-text-clearance `location-uncertainty-boundary` slots against
 * exact map, polygon, connector, footprint, pin, bracket, focused-row, and
 * moving-district obstacles with differential sketch and motion attribution.
 */
export function clearLocationTextSlots(
  slots: readonly TextSlot[],
  context: Readonly<LocationBuildContext>,
): TextSlot[] {
  const districtSlots = slots.filter((slot) => {
    return getDistrictIndexFromSlotId(slot.slotId) !== undefined;
  });
  const districtEntries = districtSlots.map((slot) => {
    const index = getDistrictIndexFromSlotId(slot.slotId) ?? 0;
    return { index, isPossible: context.possibleDistricts.has(index), slot };
  });
  const sets = _createObstacleSets(slots, context, districtSlots);
  return slots.map((slot) => {
    if (getDistrictIndexFromSlotId(slot.slotId) !== undefined) {
      return _clampClearedSlot(
        clearLocationDistrictSlot({
          context,
          slot,
          districtEntries,
          stationaryTextObstacles: sets.stationaryTextObstacles,
          staticObstacles: sets.staticWithFocus,
          uniquePoses: sets.uniquePoses,
        }),
      );
    }
    return _clearStationarySlot(
      slot,
      context,
      sets.obstaclesWithFocus,
      sets.obstaclesWithoutFocus,
    );
  });
}
