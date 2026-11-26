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
} from "../../../primitives/stockTextSlots";
import {
  LOCATION_BOUNDARY_ITEM,
  createLocationNeighbor,
  getLocationSlotDiagnostic,
  type LocationFramePose,
  type LocationThemeMetrics,
} from "../LocationUncertaintyBoundaryTextGeometry";
import {
  getLocationObstacleBoxes,
  shiftLocationObstaclesY,
} from "./getLocationObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { getAssignmentsFromLocations } from "../getAssignmentsFromLocations";
import type { Input } from "../LocationUncertaintyBoundary.schema";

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
  slot: WrappedTextSlot;
}>;

function _toObstacleBox(slot: WrappedTextSlot): StockObstacleBox[] {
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
}

function _getDistrictEntries(
  context: Readonly<LocationBuildContext>,
): DistrictEntry[] {
  return context.input.districts.flatMap((district, index) => {
    const isPossible = context.possibleDistricts.has(index);
    const y = 132 + index * 40;
    return [
      {
        index,
        isPossible,
        slot: getStockLabelSlot(
          context.theme,
          LOCATION_BOUNDARY_ITEM,
          ["districts", index, "index"],
          String(index + 1),
          480,
          y,
          24,
          12,
          1,
        ),
      },
      {
        index,
        isPossible,
        slot: getStockLabelSlot(
          context.theme,
          LOCATION_BOUNDARY_ITEM,
          ["districts", index, "label"],
          district.label,
          520,
          y,
          380,
          14,
          2,
        ),
      },
    ];
  });
}

function _getRelativeDistrictTextBoxes(
  entry: DistrictEntry,
  selfDeltaY: number,
  lift: number,
  entries: readonly DistrictEntry[],
  neighborBoxes: readonly StockObstacleBox[],
): StockObstacleBox[] {
  const otherDistrictBoxes = entries.flatMap((other) => {
    if (other.index === entry.index) {
      return [];
    }
    const otherDeltaY = other.isPossible ? -8 * lift : 0;
    return shiftLocationObstaclesY(
      _toObstacleBox(other.slot),
      otherDeltaY - selfDeltaY,
    );
  });
  return [
    ...otherDistrictBoxes,
    ...shiftLocationObstaclesY(neighborBoxes, -selfDeltaY),
  ];
}

function _getClearedDistrictBounds(
  context: Readonly<LocationBuildContext>,
  entry: DistrictEntry,
  entries: readonly DistrictEntry[],
  stationaryNeighborBoxes: readonly StockObstacleBox[],
): StockTextRectangle {
  const bands = getStockSlotLineBounds(entry.slot);
  return context.timeline.reduce<StockTextRectangle>((acc, pose) => {
    const deltaY = entry.isPossible ? -8 * pose.lift : 0;
    const graphicObstacles = shiftLocationObstaclesY(
      getLocationObstacleBoxes(context, pose, true),
      -deltaY,
    );
    const textObstacles = _getRelativeDistrictTextBoxes(
      entry,
      deltaY,
      pose.lift,
      entries,
      stationaryNeighborBoxes,
    );
    const poseBounds = getBoundsClearedOfObstacles({
      bands,
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y - deltaY,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height - deltaY,
      },
      obstacles: [...graphicObstacles, ...textObstacles],
    });
    return getIntersectedStockBounds(acc, poseBounds);
  }, STOCK_TEXT_CANVAS);
}

/**
 * Builds the moving district index and label slots using per-pose `-deltaY`
 * shifting against all graphic obstacles and adjacent text envelopes.
 */
export function getLocationDistrictSlots(
  context: Readonly<LocationBuildContext>,
  stationaryNeighborBoxes: readonly StockObstacleBox[],
): {
  slots: WrappedTextSlot[];
  worldPaintBoxes: StockObstacleBox[];
} {
  const entries = _getDistrictEntries(context);
  const diagnostic = getLocationSlotDiagnostic({
    theme: context.theme,
    shapeNeighbor: createLocationNeighbor("districts.marks", "sketch.shape"),
    motionNeighbor: createLocationNeighbor(
      "districts.lift",
      "motion.reveal.easing",
    ),
  });
  const worldPaintBoxes = context.timeline.flatMap((pose) => {
    return entries.flatMap((entry) => {
      const deltaY = entry.isPossible ? -8 * pose.lift : 0;
      return shiftLocationObstaclesY(_toObstacleBox(entry.slot), deltaY);
    });
  });
  const slots = entries.map((entry) => {
    const availableBounds = _getClearedDistrictBounds(
      context,
      entry,
      entries,
      stationaryNeighborBoxes,
    );
    return { ...entry.slot, availableBounds, ...diagnostic };
  });
  return { slots, worldPaintBoxes };
}
