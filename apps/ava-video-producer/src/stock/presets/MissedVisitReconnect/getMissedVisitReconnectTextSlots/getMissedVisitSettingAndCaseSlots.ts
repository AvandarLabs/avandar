import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  MISSED_VISIT_ITEM,
  createMissedVisitNeighbor,
  getMissedVisitBuildingBox,
  getMissedVisitCalendarBox,
  getMissedVisitClinicDoorBox,
  getMissedVisitSlotDiagnostic,
  type MissedVisitThemeMetrics,
} from "../MissedVisitReconnectTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MissedVisitReconnect.schema";

function _clearWrappedAgainstObstacles(
  slot: Readonly<WrappedTextSlot>,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  return {
    ...slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(slot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
  };
}

function _buildHomePlaceSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<MissedVisitThemeMetrics>,
): WrappedTextSlot {
  const personScale = 29 / 48;
  const homeObstacles: StockObstacleBox[] = [
    getMissedVisitBuildingBox(160, metrics.defaultStrokeHalf),
    {
      xMin: 240 - (10 + metrics.personStrokeHalf) * personScale,
      xMax: 240 + (10 + metrics.personStrokeHalf) * personScale,
      yMin: 160 - (21 + metrics.personStrokeHalf) * personScale,
      yMax: 160 + (25 + metrics.personStrokeHalf) * personScale,
    },
  ];
  return _clearWrappedAgainstObstacles(
    getStockLabelSlot(
      theme,
      MISSED_VISIT_ITEM,
      ["places", "homeLabel"],
      input.places.homeLabel,
      32,
      75,
      230,
      12,
      3,
    ),
    homeObstacles,
  );
}

function _buildStructurePlaceSlot(
  theme: ResolvedVideoTheme,
  key: "calendarLabel" | "clinicLabel",
  text: string,
  x: number,
  width: number,
  box: StockObstacleBox,
  neighborId: string,
): WrappedTextSlot {
  return {
    ..._clearWrappedAgainstObstacles(
      getStockLabelSlot(
        theme,
        MISSED_VISIT_ITEM,
        ["places", key],
        text,
        x,
        75,
        width,
        12,
        3,
      ),
      [box],
    ),
    ...getMissedVisitSlotDiagnostic({
      theme,
      shapeNeighbor: createMissedVisitNeighbor(neighborId, "sketch.shape"),
    }),
  };
}

function _buildCaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<MissedVisitThemeMetrics>,
): WrappedTextSlot[] {
  const buildingBoxes = input.cases.map((_item, index) => {
    return getMissedVisitBuildingBox(
      160 + index * 48,
      metrics.defaultStrokeHalf,
    );
  });
  return input.cases.map((item, index) => {
    const base = getStockLabelSlot(
      theme,
      MISSED_VISIT_ITEM,
      ["cases", index, "label"],
      item.label,
      32,
      154 + index * 48,
      165,
      12,
      3,
    );
    const motionKinds: Array<"travel" | "entrance"> = [
      ...(item.outcome === "attended" ? (["travel"] as const) : []),
      ...(item.outcome === "booked" ? (["entrance"] as const) : []),
    ];
    return {
      ..._clearWrappedAgainstObstacles(base, buildingBoxes),
      ...getMissedVisitSlotDiagnostic({
        theme,
        motionKinds,
        motionNeighbor:
          motionKinds.length > 0
            ? createMissedVisitNeighbor(
                `cases.${index}.motion`,
                `motion.${motionKinds[0]}.easing`,
              )
            : undefined,
      }),
    };
  });
}

/**
 * Declares scene heading, place headers, and case row label slots for
 * `getMissedVisitReconnectTextSlots`.
 */
export function getMissedVisitSettingAndCaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<MissedVisitThemeMetrics>,
): WrappedTextSlot[] {
  return [
    getStockLabelSlot(
      theme,
      MISSED_VISIT_ITEM,
      ["sceneLabel"],
      input.sceneLabel,
      32,
      30,
      700,
      12,
      3,
    ),
    _buildHomePlaceSlot(input, theme, metrics),
    _buildStructurePlaceSlot(
      theme,
      "calendarLabel",
      input.places.calendarLabel,
      485,
      220,
      getMissedVisitCalendarBox(),
      "calendar.frame",
    ),
    _buildStructurePlaceSlot(
      theme,
      "clinicLabel",
      input.places.clinicLabel,
      745,
      185,
      getMissedVisitClinicDoorBox(),
      "clinic.door",
    ),
    ..._buildCaseSlots(input, theme, metrics),
  ];
}
