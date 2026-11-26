import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CONFLICT_GLOBE_ITEM,
  createGlobeNeighbor,
  getGlobeSlotDiagnostic,
  getGlobeThemeMetrics,
  getGlobeTimelineFromTheme,
} from "../FictionalConflictGlobeTextGeometry";
import { getGlobeClearanceRelations } from "./getGlobeClearanceRelations";
import { getGlobeObstacleBoxes } from "./getGlobeObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../FictionalConflictGlobe.schema";

function _clearGlobeSlot(
  slot: WrappedTextSlot,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  return {
    ...slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(slot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
  };
}

function _getCopySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const globeDiagnostic = getGlobeSlotDiagnostic({
    theme,
    shapeNeighbor: createGlobeNeighbor("globe.surface", "sketch.shape"),
    motionNeighbor: createGlobeNeighbor("globe.sweep", "motion.travel.easing"),
  });
  const baseSlots: WrappedTextSlot[] = [
    {
      ...getStockLabelSlot(
        theme,
        CONFLICT_GLOBE_ITEM,
        ["scenarioCaption"],
        input.scenarioCaption,
        50,
        45,
        850,
        16,
        2,
      ),
      ...globeDiagnostic,
    },
    {
      ...getStockLabelSlot(
        theme,
        CONFLICT_GLOBE_ITEM,
        ["markerMeaning"],
        input.markerMeaning,
        50,
        550,
        720,
        16,
        2,
      ),
      ...globeDiagnostic,
    },
    {
      ...getStockLabelSlot(
        theme,
        CONFLICT_GLOBE_ITEM,
        ["incidents", "count"],
        `${input.incidents.length} ×`,
        890,
        550,
        100,
        24,
        1,
      ),
      anchor: "end",
      breakLongWords: false,
    },
  ];
  return baseSlots.map((slot) => {
    return _clearGlobeSlot(slot, obstacles);
  });
}

function _getIncidentSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  if (!input.showLabels) {
    return [];
  }
  const indexDiagnostic = getGlobeSlotDiagnostic({
    theme,
    shapeNeighbor: createGlobeNeighbor("incidents.leaders", "sketch.shape"),
    motionNeighbor: createGlobeNeighbor("globe.sweep", "motion.travel.easing"),
  });
  return input.incidents.flatMap((incident, index) => {
    const labelY = 145 + index * 100;
    const indexSlot = _clearGlobeSlot(
      {
        ...getStockLabelSlot(
          theme,
          CONFLICT_GLOBE_ITEM,
          ["incidents", index, "index"],
          String(index + 1),
          616,
          labelY,
          25,
          12,
          1,
        ),
        breakLongWords: false,
        ...indexDiagnostic,
      },
      obstacles,
    );
    const labelSlot = _clearGlobeSlot(
      getStockLabelSlot(
        theme,
        CONFLICT_GLOBE_ITEM,
        ["incidents", index, "label"],
        incident.label,
        650,
        labelY,
        260,
        14,
        3,
      ),
      obstacles,
    );
    return [indexSlot, labelSlot];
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

/**
 * Declares scenario caption, marker legend, incident count, and optional
 * incident callout text slots for `fictional-conflict-globe`.
 */
export function getFictionalConflictGlobeTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getGlobeTimelineFromTheme(input, theme);
  const metrics = getGlobeThemeMetrics(theme);
  const obstacles = getGlobeObstacleBoxes(timeline, metrics);
  const slots = [
    ..._getCopySlots(input, theme, obstacles),
    ..._getIncidentSlots(input, theme, obstacles),
  ];
  return withStockTextClearance(slots, getGlobeClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
