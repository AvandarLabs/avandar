import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
} from "../../../primitives/stockTextSlots";
import {
  CATCHMENT_UNION_ITEM,
  createCatchmentNeighbor,
  getCatchmentHouseInteriorBounds,
  getCatchmentSlotDiagnostic,
  isCatchmentHouseholdCovered,
} from "../CatchmentUnionGapsTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../CatchmentUnionGaps.schema";

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _getRowGlyphObstacles(
  railY: number,
  covered: boolean,
): StockObstacleBox[] {
  const houseBox: StockObstacleBox = {
    xMin: 629.5,
    xMax: 646.5,
    yMin: railY - 8.5,
    yMax: railY + 9.5,
  };
  if (covered) {
    return [houseBox];
  }
  return [
    houseBox,
    {
      xMin: 625.5,
      xMax: 650.5,
      yMin: railY - 11.5,
      yMax: railY + 13.5,
    },
  ];
}

function _buildHouseholdRowSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  household: Readonly<Input["households"][number]>,
  index: number,
): TextSlot[] {
  const railY = 154 + index * 26;
  const covered = isCatchmentHouseholdCovered(input, household);
  const diagnostic = getCatchmentSlotDiagnostic({
    theme,
    boxNeighbor: !covered
      ? createCatchmentNeighbor("households.gapOutline", "sketch.box")
      : undefined,
    shapeNeighbor: createCatchmentNeighbor("households.glyph", "sketch.shape"),
    motionNeighbor: !covered
      ? createCatchmentNeighbor("households.gapReveal", "motion.travel.easing")
      : undefined,
  });
  const indexBase: SingleLineTextSlot = getStockRawSlot(theme, {
    item: CATCHMENT_UNION_ITEM,
    slotId: `households.${index}.index`,
    fieldPath: ["households", index],
    text: String(index + 1),
    x: 638,
    y: railY + 6,
    width: 16,
    anchor: "middle",
    nativeAttributes: true,
  });
  const indexSlot: SingleLineTextSlot = {
    ...indexBase,
    availableBounds: getCatchmentHouseInteriorBounds(indexBase, railY),
    ...diagnostic,
  };
  const labelBase: WrappedTextSlot = getStockLabelSlot(
    theme,
    CATCHMENT_UNION_ITEM,
    ["households", index, "label"],
    household.label,
    660,
    railY + 4,
    282,
    12,
    1,
  );
  const labelSlot: WrappedTextSlot = {
    ...labelBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(labelBase),
      initial: CANVAS_EDGES,
      obstacles: _getRowGlyphObstacles(railY, covered),
    }),
    ...diagnostic,
  };
  return [indexSlot, labelSlot];
}

/** Declares household index numbers and labels along the right-hand roster. */
export function getCatchmentHouseholdSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  return input.households.flatMap((household, index) => {
    return _buildHouseholdRowSlots(input, theme, household, index);
  });
}
