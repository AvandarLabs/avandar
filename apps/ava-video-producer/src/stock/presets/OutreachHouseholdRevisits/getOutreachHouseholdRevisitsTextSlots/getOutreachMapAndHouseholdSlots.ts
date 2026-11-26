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
  OUTREACH_ITEM,
  OUTREACH_STROKE_HALF,
  createOutreachNeighbor,
  getOutreachHouseInnerBounds,
  getOutreachHouseholdMaxStrokeHalf,
  getOutreachHouseholdPoint,
  getOutreachSlotDiagnostic,
  type OutreachThemeMetrics,
} from "../OutreachHouseholdRevisitsTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../OutreachHouseholdRevisits.schema";

type MapAndHouseholdOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  metrics: Readonly<OutreachThemeMetrics>;
  mapObstacles: readonly StockObstacleBox[];
};

function _buildMapCaptionSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  mapObstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    OUTREACH_ITEM,
    ["copy", "map"],
    input.copy.map,
    50,
    78,
    540,
    14,
    3,
  );
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
      },
      obstacles: mapObstacles,
    }),
    ...getOutreachSlotDiagnostic({
      theme,
      shapeNeighbor: createOutreachNeighbor("households.map", "sketch.shape"),
      motionNeighbor: createOutreachNeighbor(
        "worker.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

function _createMapIndexBaseSlot(
  theme: ResolvedVideoTheme,
  point: Readonly<{ x: number; y: number }>,
  index: number,
): WrappedTextSlot {
  return {
    item: OUTREACH_ITEM,
    slotId: `households.${index}.mapIndex`,
    fieldPath: ["households", index, "id"],
    tokenPath: "text.graphic.data",
    text: String(index + 1),
    role: theme.semantic.text.graphic.data,
    x: point.x,
    y: point.y + 1,
    width: 30,
    fontSize: 14,
    maxLines: 1,
    anchor: "middle",
    normalizeWhitespace: true,
    breakLongWords: false,
  };
}

function _buildMapIndexSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<OutreachThemeMetrics>,
  household: Readonly<Input["households"][number]>,
  index: number,
): WrappedTextSlot {
  const point = getOutreachHouseholdPoint(household);
  const strokeHalf = getOutreachHouseholdMaxStrokeHalf(
    input,
    household.id,
    metrics,
  );
  const hasStamps =
    input.showVisitStamps &&
    input.visits.some((visit) => {
      return visit.householdId === household.id;
    });
  const base = _createMapIndexBaseSlot(theme, point, index);
  return {
    ...base,
    availableBounds: getOutreachHouseInnerBounds(
      point,
      strokeHalf,
      base,
      hasStamps,
    ),
    ...getOutreachSlotDiagnostic({
      theme,
      shapeNeighbor: createOutreachNeighbor(
        `households.${index}.outline`,
        "sketch.shape",
      ),
    }),
  };
}

function _buildListIndexSlot(
  theme: ResolvedVideoTheme,
  index: number,
  rowY: number,
): WrappedTextSlot {
  const leftEdge = 600 + OUTREACH_STROKE_HALF;
  return {
    item: OUTREACH_ITEM,
    slotId: `households.${index}.listIndex`,
    fieldPath: ["households", index, "id"],
    tokenPath: "text.graphic.data",
    text: String(index + 1),
    role: theme.semantic.text.graphic.data,
    x: 615,
    y: rowY,
    width: 25,
    fontSize: 12,
    maxLines: 1,
    normalizeWhitespace: true,
    breakLongWords: false,
    availableBounds: {
      x: leftEdge,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width - leftEdge,
      height: STOCK_TEXT_CANVAS.height,
    },
    ...getOutreachSlotDiagnostic({
      theme,
      shapeNeighbor: createOutreachNeighbor(
        `households.${index}.leader`,
        "sketch.shape",
      ),
    }),
  };
}

function _buildListLabelSlot(
  theme: ResolvedVideoTheme,
  label: string,
  index: number,
  rowY: number,
): WrappedTextSlot {
  const leftEdge = 620 + OUTREACH_STROKE_HALF;
  return {
    ...getStockLabelSlot(
      theme,
      OUTREACH_ITEM,
      ["households", index, "label"],
      label,
      650,
      rowY,
      270,
      12,
      2,
    ),
    availableBounds: {
      x: leftEdge,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width - leftEdge,
      height: STOCK_TEXT_CANVAS.height,
    },
    ...getOutreachSlotDiagnostic({
      theme,
      shapeNeighbor: createOutreachNeighbor(
        `households.${index}.leader`,
        "sketch.shape",
      ),
    }),
  };
}

/**
 * Declares scene heading, map caption, house index digits, and household list
 * rows for `getOutreachHouseholdRevisitsTextSlots`.
 */
export function getOutreachMapAndHouseholdSlots({
  input,
  theme,
  metrics,
  mapObstacles,
}: Readonly<MapAndHouseholdOptions>): WrappedTextSlot[] {
  const sceneSlot = getStockLabelSlot(
    theme,
    OUTREACH_ITEM,
    ["sceneLabel"],
    input.sceneLabel,
    50,
    38,
    850,
    14,
    2,
  );
  const householdSlots = input.households.flatMap((household, index) => {
    const rowY = 112 + index * 38;
    return [
      _buildMapIndexSlot(input, theme, metrics, household, index),
      _buildListIndexSlot(theme, index, rowY),
      _buildListLabelSlot(theme, household.label, index, rowY),
    ];
  });
  return [
    sceneSlot,
    _buildMapCaptionSlot(input, theme, mapObstacles),
    ...householdSlots,
  ];
}
