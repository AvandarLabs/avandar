import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  LOCATION_BOUNDARY_ITEM,
  createLocationNeighbor,
  getLocationSlotDiagnostic,
  type LocationFramePose,
  type LocationThemeMetrics,
} from "../LocationUncertaintyBoundaryTextGeometry";
import {
  clearLocationObstacleBands,
  doesCategoryContributeToEdge,
  getDistrictIndexFromSlotId,
  hasVisibleLocationText,
  makePlainLocationTextObstacleFromPaint,
  shiftLocationObstaclesY,
} from "./clearLocationObstacleBands";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { getAssignmentsFromLocations } from "../getAssignmentsFromLocations";
import type { Input } from "../LocationUncertaintyBoundary.schema";
import type { LocationObstacle } from "./getLocationObstacleBoxes";

type LocationAssignment = ReturnType<
  typeof getAssignmentsFromLocations
>[number];

/** Shared immutable build context for Location Uncertainty Boundary slots. */
export type LocationBuildContext = Readonly<{
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  assignments: readonly LocationAssignment[];
  possibleDistricts: ReadonlySet<number>;
  focusedIndex: number;
  metrics: LocationThemeMetrics;
  timeline: readonly LocationFramePose[];
}>;

type DistrictEntry = Readonly<{
  index: number;
  isPossible: boolean;
  slot: TextSlot;
}>;

/** Unique sampled pose paired with its animated graphic obstacles. */
export type UniqueLocationPose = Readonly<{
  pose: LocationFramePose;
  dynamicObstacles: readonly LocationObstacle[];
}>;

type ClearDistrictSlotOptions = Readonly<{
  context: LocationBuildContext;
  slot: TextSlot;
  districtEntries: readonly DistrictEntry[];
  stationaryTextObstacles: readonly LocationObstacle[];
  staticObstacles: readonly LocationObstacle[];
  uniquePoses: readonly UniqueLocationPose[];
}>;

function _toPlainObstacle(
  slot: TextSlot,
  motion?: "reveal",
): LocationObstacle[] {
  return makePlainLocationTextObstacleFromPaint({
    paint: getStockTextPaint(slot),
    motion,
  });
}

function _getRelativeTextObstacles(
  entry: DistrictEntry,
  selfDeltaY: number,
  lift: number,
  entries: readonly DistrictEntry[],
  stationaryTextObstacles: readonly LocationObstacle[],
): LocationObstacle[] {
  const otherDistricts = entries.flatMap((other) => {
    if (other.index === entry.index) {
      return [];
    }
    const otherDeltaY = other.isPossible ? -8 * lift : 0;
    const motion = other.isPossible || entry.isPossible ? "reveal" : undefined;
    return shiftLocationObstaclesY(
      _toPlainObstacle(other.slot, motion),
      otherDeltaY - selfDeltaY,
    );
  });
  const shiftedStationary = shiftLocationObstaclesY(
    stationaryTextObstacles.map((obstacle) => {
      return entry.isPossible ? { ...obstacle, motion: "reveal" } : obstacle;
    }),
    -selfDeltaY,
  );
  return [...otherDistricts, ...shiftedStationary];
}

function _getPoseCanvasBase(
  baseRect: Readonly<StockTextRectangle>,
  entry: DistrictEntry,
  uniquePoses: readonly UniqueLocationPose[],
): StockTextRectangle {
  return uniquePoses.reduce<StockTextRectangle>((currentRect, uniquePose) => {
    const deltaY = entry.isPossible ? -8 * uniquePose.pose.lift : 0;
    return getIntersectedStockBounds(currentRect, {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y - deltaY,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, baseRect);
}

function _clearAcrossPoses(
  options: ClearDistrictSlotOptions,
  entry: DistrictEntry,
  predicate: (obstacle: LocationObstacle) => boolean,
): StockTextRectangle {
  const {
    slot,
    districtEntries,
    stationaryTextObstacles,
    staticObstacles,
    uniquePoses,
  } = options;
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const bands =
    slot.policy === "single-line" ? [] : getStockSlotLineBounds(slot);
  const filteredStatic = staticObstacles.filter(predicate);
  return uniquePoses.reduce<StockTextRectangle>((currentRect, uniquePose) => {
    const { pose, dynamicObstacles } = uniquePose;
    const deltaY = entry.isPossible ? -8 * pose.lift : 0;
    const poseCanvas = getIntersectedStockBounds(baseRect, {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y - deltaY,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
    const obstacles = [
      ...shiftLocationObstaclesY(filteredStatic, -deltaY),
      ...shiftLocationObstaclesY(dynamicObstacles.filter(predicate), -deltaY),
      ..._getRelativeTextObstacles(
        entry,
        deltaY,
        pose.lift,
        districtEntries,
        stationaryTextObstacles,
      ).filter(predicate),
    ];
    return getIntersectedStockBounds(
      currentRect,
      clearLocationObstacleBands(bands, poseCanvas, obstacles),
    );
  }, baseRect);
}

type DistrictDiagnosticCheck = Readonly<{
  options: ClearDistrictSlotOptions;
  entry: DistrictEntry;
  baseRect: StockTextRectangle;
  allRect: StockTextRectangle;
}>;

function _matchesDistrictCategory(
  check: DistrictDiagnosticCheck,
  category: "box" | "shape" | "reveal",
): boolean {
  const predicate = (item: LocationObstacle): boolean => {
    return category === "reveal"
      ? item.motion === "reveal"
      : item.kind === category;
  };
  return doesCategoryContributeToEdge(
    check.baseRect,
    check.allRect,
    _clearAcrossPoses(check.options, check.entry, predicate),
  );
}

function _getDistrictDiagnostic(
  check: DistrictDiagnosticCheck,
): ReturnType<typeof getLocationSlotDiagnostic> {
  const { context, slot } = check.options;
  const { sketch } = context.theme.semantic;
  const reveal = createLocationNeighbor(slot.slotId, "motion.reveal.easing");
  const needsReveal =
    getLocationSlotDiagnostic({
      theme: context.theme,
      motionNeighbor: reveal,
    }) !== undefined;
  if (
    sketch.box.roughness <= 0 &&
    sketch.shape.roughness <= 0 &&
    !needsReveal
  ) {
    return undefined;
  }
  const hasBox =
    sketch.box.roughness > 0 && _matchesDistrictCategory(check, "box");
  const hasShape =
    sketch.shape.roughness > 0 && _matchesDistrictCategory(check, "shape");
  const hasReveal =
    needsReveal &&
    (check.entry.isPossible || _matchesDistrictCategory(check, "reveal"));
  return getLocationSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: hasBox
      ? createLocationNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createLocationNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionNeighbor: hasReveal ? reveal : undefined,
  });
}

/** Creates base district index and label slots before text clearance. */
export function getLocationDistrictSlots(
  context: Readonly<LocationBuildContext>,
): WrappedTextSlot[] {
  const { theme } = context;
  return context.input.districts.flatMap((district, index) => {
    const y = 132 + index * 40;
    const item = LOCATION_BOUNDARY_ITEM;
    return [
      getStockLabelSlot(
        theme,
        item,
        ["districts", index, "index"],
        `${index + 1}`,
        480,
        y,
        24,
        12,
        1,
      ),
      getStockLabelSlot(
        theme,
        item,
        ["districts", index, "label"],
        district.label,
        520,
        y,
        380,
        14,
        2,
      ),
    ];
  });
}

/**
 * Clears one post-text-clearance district slot across all unique lift poses
 * with `-deltaY` shifting and differential sketch and reveal-motion tagging.
 */
export function clearLocationDistrictSlot(
  options: ClearDistrictSlotOptions,
): TextSlot {
  const { context, slot } = options;
  const index = getDistrictIndexFromSlotId(slot.slotId) ?? 0;
  if (!hasVisibleLocationText(slot)) {
    return slot;
  }
  const entry: DistrictEntry = {
    index,
    isPossible: context.possibleDistricts.has(index),
    slot,
  };
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const poseCanvasBase = _getPoseCanvasBase(
    baseRect,
    entry,
    options.uniquePoses,
  );
  const allRect = _clearAcrossPoses(options, entry, () => {
    return true;
  });
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ..._getDistrictDiagnostic({
      options,
      entry,
      baseRect: poseCanvasBase,
      allRect,
    }),
  };
}
