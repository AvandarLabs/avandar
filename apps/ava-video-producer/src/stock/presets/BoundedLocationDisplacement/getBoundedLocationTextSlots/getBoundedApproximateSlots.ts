import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  getStockRawSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  BOUNDED_CANVAS_EDGES,
  BOUNDED_LOCATION_ITEM,
  createBoundedNeighbor,
  getBoundedSlotDiagnostic,
} from "../BoundedLocationDisplacementTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../BoundedLocationDisplacement.schema";

const PUBLIC_MAP: StockObstacleBox = {
  xMin: 484.5,
  xMax: 895.5,
  yMin: 173.5,
  yMax: 419.5,
};

function _isBlank(text: string): boolean {
  return text.trim().length === 0;
}

function _clearWrappedOfPublicMap(
  theme: ResolvedVideoTheme,
  baseSlot: WrappedTextSlot,
  exposed: boolean,
): WrappedTextSlot {
  if (!exposed) {
    return baseSlot;
  }
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: BOUNDED_CANVAS_EDGES,
      obstacles: [PUBLIC_MAP],
    }),
    ...getBoundedSlotDiagnostic({
      theme,
      boxNeighbor: createBoundedNeighbor("publicMap.frame", "sketch.box"),
    }),
  };
}

function _createApproxIndexSlot(
  theme: ResolvedVideoTheme,
  index: number,
  rowY: number,
): TextSlot {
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
  if (index > 0) {
    return {
      ...rawIndex,
      ...getBoundedSlotDiagnostic({ theme, checkDataTextEffect: true }),
    };
  }
  const rawPaint = getStockTextPaint(rawIndex);
  return {
    ...rawIndex,
    availableBounds: getBoundsClearedOfObstacles({
      bands: rawPaint ? [rawPaint] : [],
      initial: BOUNDED_CANVAS_EDGES,
      obstacles: [PUBLIC_MAP],
    }),
    ...getBoundedSlotDiagnostic({
      theme,
      checkDataTextEffect: true,
      boxNeighbor: createBoundedNeighbor("publicMap.frame", "sketch.box"),
    }),
  };
}

function _createOneApproximateRowSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  location: Readonly<Input["locations"][number]>,
  index: number,
): TextSlot[] {
  const rowY = 440 + index * 52;
  const labelExposed = input.locations.slice(0, index).every((earlier) => {
    return _isBlank(earlier.label);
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
  return [
    _createApproxIndexSlot(theme, index, rowY),
    _clearWrappedOfPublicMap(theme, labelBase, labelExposed),
    _clearWrappedOfPublicMap(
      theme,
      approxBase,
      index === 0 || _isBlank(input.labels.approximate),
    ),
  ];
}

/** Declares approximate disclosure index, label, and caption row slots. */
export function getBoundedApproximateSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  return input.locations.flatMap((location, index) => {
    return _createOneApproximateRowSlots(input, theme, location, index);
  });
}
