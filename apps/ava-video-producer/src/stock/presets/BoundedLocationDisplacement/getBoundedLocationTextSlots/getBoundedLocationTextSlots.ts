import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
  getStockTextPaint,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  BOUNDED_LOCATION_ITEM,
  createBoundedNeighbor,
  getBoundedSlotDiagnostic,
  getBoundedThemeMetrics,
} from "../BoundedLocationDisplacementTextGeometry";
import { getBoundedClearanceRelations } from "./getBoundedClearanceRelations";
import { getBoundedMapMarkerSlots } from "./getBoundedMapMarkerSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../BoundedLocationDisplacement.schema";

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

const LOCAL_MAP_OBSTACLE: StockObstacleBox = {
  xMin: 49.5,
  xMax: 400.5,
  yMin: 173.5,
  yMax: 424.5,
};

const PUBLIC_MAP_OBSTACLE: StockObstacleBox = {
  xMin: 484.5,
  xMax: 895.5,
  yMin: 173.5,
  yMax: 419.5,
};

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

function _clearWrappedOfMap(
  theme: ResolvedVideoTheme,
  baseSlot: WrappedTextSlot,
  obstacle: Readonly<StockObstacleBox>,
  neighborId: string,
): WrappedTextSlot {
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles: [obstacle],
    }),
    ...getBoundedSlotDiagnostic({
      theme,
      boxNeighbor: createBoundedNeighbor(neighborId, "sketch.box"),
    }),
  };
}

function _getHeaderAndBoundSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const before = _clearWrappedOfMap(
    theme,
    getStockLabelSlot(
      theme,
      BOUNDED_LOCATION_ITEM,
      ["copy", "before"],
      input.copy.before,
      40,
      128,
      400,
      12,
      3,
    ),
    LOCAL_MAP_OBSTACLE,
    "localMap.frame",
  );
  const after = _clearWrappedOfMap(
    theme,
    getStockLabelSlot(
      theme,
      BOUNDED_LOCATION_ITEM,
      ["copy", "after"],
      input.copy.after,
      485,
      128,
      430,
      12,
      3,
    ),
    PUBLIC_MAP_OBSTACLE,
    "publicMap.frame",
  );
  const boundHeading = _clearWrappedOfMap(
    theme,
    getStockLabelSlot(
      theme,
      BOUNDED_LOCATION_ITEM,
      ["labels", "bound"],
      input.labels.bound,
      40,
      450,
      400,
      12,
      2,
    ),
    LOCAL_MAP_OBSTACLE,
    "localMap.frame",
  );
  const boundRows = input.locations.map((location, index) => {
    const distance = Math.hypot(location.offsetX, location.offsetY);
    return {
      ...getStockLabelSlot(
        theme,
        BOUNDED_LOCATION_ITEM,
        ["locations", index, "bound"],
        `${index + 1}· ${distance} ≤ ${input.radiusUnits}`,
        40,
        490 + index * 38,
        400,
        12,
        2,
      ),
      fieldPath: ["locations", index],
    };
  });
  return [
    getStockLabelSlot(
      theme,
      BOUNDED_LOCATION_ITEM,
      ["copy", "context"],
      input.copy.context,
      40,
      30,
      880,
      16,
      2,
    ),
    getStockLabelSlot(
      theme,
      BOUNDED_LOCATION_ITEM,
      ["labels", "source"],
      input.labels.source,
      40,
      82,
      400,
      12,
      2,
    ),
    getStockLabelSlot(
      theme,
      BOUNDED_LOCATION_ITEM,
      ["labels", "display"],
      input.labels.display,
      485,
      82,
      430,
      12,
      2,
    ),
    before,
    after,
    boundHeading,
    ...boundRows,
  ];
}

function _getApproximateSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  return input.locations.flatMap((location, index) => {
    const rowY = 440 + index * 52;
    const rawIndex = getStockRawSlot(theme, {
      item: BOUNDED_LOCATION_ITEM,
      slotId: `locations.${index}.approximateIndex`,
      fieldPath: ["locations", index],
      text: `${index + 1}·`,
      x: 485,
      y: rowY,
      width: 25,
      roleName: "data",
    });
    const labelBase = getStockLabelSlot(
      theme,
      BOUNDED_LOCATION_ITEM,
      ["locations", index, "label"],
      location.label,
      510,
      rowY,
      165,
      12,
      3,
    );
    const approxBase: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        BOUNDED_LOCATION_ITEM,
        ["locations", index, "approximate"],
        input.labels.approximate,
        695,
        rowY,
        220,
        12,
        3,
      ),
      fieldPath: ["labels", "approximate"],
    };
    if (index > 0) {
      return [rawIndex, labelBase, approxBase];
    }
    const rawPaint = getStockTextPaint(rawIndex);
    return [
      {
        ...rawIndex,
        availableBounds: getBoundsClearedOfObstacles({
          bands: rawPaint ? [rawPaint] : [],
          initial: CANVAS_EDGES,
          obstacles: [PUBLIC_MAP_OBSTACLE],
        }),
        ...getBoundedSlotDiagnostic({
          theme,
          boxNeighbor: createBoundedNeighbor("publicMap.frame", "sketch.box"),
        }),
      },
      _clearWrappedOfMap(
        theme,
        labelBase,
        PUBLIC_MAP_OBSTACLE,
        "publicMap.frame",
      ),
      _clearWrappedOfMap(
        theme,
        approxBase,
        PUBLIC_MAP_OBSTACLE,
        "publicMap.frame",
      ),
    ];
  });
}

/**
 * Declares headings, bound rows, map marker indices, and approximate labels
 * for `bounded-location-displacement` with map frame and text clearance.
 */
export function getBoundedLocationTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const metrics = getBoundedThemeMetrics(theme);
  const slots: TextSlot[] = [
    ..._getHeaderAndBoundSlots(input, theme),
    ..._getApproximateSlots(input, theme),
    ...getBoundedMapMarkerSlots(input, theme, metrics),
  ];
  return withStockTextClearance(slots, getBoundedClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
