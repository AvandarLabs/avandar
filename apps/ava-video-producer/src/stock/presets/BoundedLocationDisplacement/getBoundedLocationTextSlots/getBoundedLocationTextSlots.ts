import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  BOUNDED_CANVAS_EDGES,
  BOUNDED_LOCATION_ITEM,
  createBoundedNeighbor,
  getBoundedSlotDiagnostic,
  getBoundedThemeMetrics,
} from "../BoundedLocationDisplacementTextGeometry";
import { getBoundedApproximateSlots } from "./getBoundedApproximateSlots";
import { getBoundedClearanceRelations } from "./getBoundedClearanceRelations";
import { getBoundedMapMarkerSlots } from "./getBoundedMapMarkerSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../BoundedLocationDisplacement.schema";

const LOCAL_MAP: StockObstacleBox = {
  xMin: 49.5,
  xMax: 400.5,
  yMin: 173.5,
  yMax: 424.5,
};
const PUBLIC_MAP: StockObstacleBox = {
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

function _isBlank(text: string): boolean {
  return text.trim().length === 0;
}

function _createLabel(
  theme: ResolvedVideoTheme,
  path: ReadonlyArray<string | number>,
  text: string,
  geometry: readonly [number, number, number, 12 | 16, number],
): WrappedTextSlot {
  const [x, y, width, fontSize, maxLines] = geometry;
  return getStockLabelSlot(
    theme,
    BOUNDED_LOCATION_ITEM,
    path,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
  );
}

function _clearOfMap(
  theme: ResolvedVideoTheme,
  baseSlot: WrappedTextSlot,
  obstacles: readonly StockObstacleBox[],
  neighborId: string,
): WrappedTextSlot {
  if (obstacles.length === 0) {
    return baseSlot;
  }
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: BOUNDED_CANVAS_EDGES,
      obstacles,
    }),
    ...getBoundedSlotDiagnostic({
      theme,
      boxNeighbor: createBoundedNeighbor(neighborId, "sketch.box"),
    }),
  };
}

function _getContextSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const left = _isBlank(input.labels.source) && _isBlank(input.copy.before);
  const right = _isBlank(input.labels.display) && _isBlank(input.copy.after);
  const contextObs = [
    ...(left ? [LOCAL_MAP] : []),
    ...(right ? [PUBLIC_MAP] : []),
  ];
  const base = _createLabel(
    theme,
    ["copy", "context"],
    input.copy.context,
    [40, 30, 880, 16, 2],
  );
  return _clearOfMap(
    theme,
    base,
    contextObs,
    left ? "localMap.frame" : "publicMap.frame",
  );
}

function _getTopHeaderSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const sourceBase = _createLabel(
    theme,
    ["labels", "source"],
    input.labels.source,
    [40, 82, 400, 12, 2],
  );
  const displayBase = _createLabel(
    theme,
    ["labels", "display"],
    input.labels.display,
    [485, 82, 430, 12, 2],
  );
  return [
    _getContextSlot(input, theme),
    _clearOfMap(
      theme,
      sourceBase,
      _isBlank(input.copy.before) ? [LOCAL_MAP] : [],
      "localMap.frame",
    ),
    _clearOfMap(
      theme,
      displayBase,
      _isBlank(input.copy.after) ? [PUBLIC_MAP] : [],
      "publicMap.frame",
    ),
  ];
}

function _getMapCaptionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const specs = [
    {
      path: ["copy", "before"],
      text: input.copy.before,
      geo: [40, 128, 400, 12, 3] as const,
      obstacle: LOCAL_MAP,
      neighbor: "localMap.frame",
    },
    {
      path: ["copy", "after"],
      text: input.copy.after,
      geo: [485, 128, 430, 12, 3] as const,
      obstacle: PUBLIC_MAP,
      neighbor: "publicMap.frame",
    },
    {
      path: ["labels", "bound"],
      text: input.labels.bound,
      geo: [40, 450, 400, 12, 2] as const,
      obstacle: LOCAL_MAP,
      neighbor: "localMap.frame",
    },
  ];
  return specs.map(({ path, text, geo, obstacle, neighbor }) => {
    return _clearOfMap(
      theme,
      _createLabel(theme, path, text, geo),
      [obstacle],
      neighbor,
    );
  });
}

function _getBoundRowSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const boundExposed = _isBlank(input.labels.bound);
  return input.locations.map((location, index) => {
    const distance = Math.hypot(location.offsetX, location.offsetY);
    const base: WrappedTextSlot = {
      ..._createLabel(
        theme,
        ["locations", index, "bound"],
        `${index + 1}· ${distance} ≤ ${input.radiusUnits}`,
        [40, 490 + index * 38, 400, 12, 2],
      ),
      fieldPath: ["locations", index],
    };
    return _clearOfMap(
      theme,
      base,
      index === 0 && boundExposed ? [LOCAL_MAP] : [],
      "localMap.frame",
    );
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
    ..._getTopHeaderSlots(input, theme),
    ..._getMapCaptionSlots(input, theme),
    ..._getBoundRowSlots(input, theme),
    ...getBoundedApproximateSlots(input, theme),
    ...getBoundedMapMarkerSlots(input, theme, metrics),
  ];
  return withStockTextClearance(slots, getBoundedClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
