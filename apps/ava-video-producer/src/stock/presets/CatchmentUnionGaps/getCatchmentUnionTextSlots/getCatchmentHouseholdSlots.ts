import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  getStockRawSlot,
} from "../../../primitives/stockTextSlots";
import {
  CATCHMENT_CANVAS_EDGES,
  CATCHMENT_UNION_ITEM,
  createCatchmentNeighbor,
  getCatchmentHouseInteriorBounds,
  getCatchmentSlotDiagnostic,
  isCatchmentHouseholdCovered,
  type CatchmentSlotDiagnostic,
} from "../CatchmentUnionGapsTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../CatchmentUnionGaps.schema";

/** Separated house-glyph shape and uncovered gap-outline box obstacles. */
export type CatchmentRosterObstacles = Readonly<{
  glyphBoxes: readonly StockObstacleBox[];
  gapBoxes: readonly StockObstacleBox[];
}>;

/** Collects house glyph and uncovered gap outline boxes for all roster rows. */
export function getCatchmentRosterObstacles(
  input: Readonly<Input>,
): CatchmentRosterObstacles {
  const glyphBoxes = input.households.map((_household, index) => {
    const railY = 154 + index * 26;
    return {
      xMin: 629.5,
      xMax: 646.5,
      yMin: railY - 8.5,
      yMax: railY + 9.5,
    };
  });
  const gapBoxes = input.households.flatMap((household, index) => {
    if (isCatchmentHouseholdCovered(input, household)) {
      return [];
    }
    const railY = 154 + index * 26;
    return [
      {
        xMin: 625.5,
        xMax: 650.5,
        yMin: railY - 11.5,
        yMax: railY + 13.5,
      },
    ];
  });
  return { glyphBoxes, gapBoxes };
}

function _getRowDiagnostic(
  theme: ResolvedVideoTheme,
  covered: boolean,
): CatchmentSlotDiagnostic | undefined {
  return getCatchmentSlotDiagnostic({
    theme,
    boxNeighbor: !covered
      ? createCatchmentNeighbor("households.gapOutline", "sketch.box")
      : undefined,
    shapeNeighbor: createCatchmentNeighbor("households.glyph", "sketch.shape"),
    motionNeighbor: !covered
      ? createCatchmentNeighbor("households.gapReveal", "motion.travel.easing")
      : undefined,
  });
}

function _createHouseholdIndexSlot(
  theme: ResolvedVideoTheme,
  index: number,
  railY: number,
  covered: boolean,
): SingleLineTextSlot {
  const indexBase = getStockRawSlot(theme, {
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
  return {
    ...indexBase,
    availableBounds: getCatchmentHouseInteriorBounds(indexBase, railY),
    ..._getRowDiagnostic(theme, covered),
  };
}

function _createHouseholdLabelSlot(
  theme: ResolvedVideoTheme,
  household: Readonly<Input["households"][number]>,
  index: number,
  railY: number,
  covered: boolean,
  rosterObstacles: Readonly<CatchmentRosterObstacles>,
): WrappedTextSlot {
  const labelBase = getStockLabelSlot(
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
  return {
    ...labelBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(labelBase),
      initial: CATCHMENT_CANVAS_EDGES,
      obstacles: [...rosterObstacles.glyphBoxes, ...rosterObstacles.gapBoxes],
    }),
    ..._getRowDiagnostic(theme, covered),
  };
}

function _createHouseholdRowSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  household: Readonly<Input["households"][number]>,
  index: number,
  rosterObstacles: Readonly<CatchmentRosterObstacles>,
): TextSlot[] {
  const railY = 154 + index * 26;
  const covered = isCatchmentHouseholdCovered(input, household);
  return [
    _createHouseholdIndexSlot(theme, index, railY, covered),
    _createHouseholdLabelSlot(
      theme,
      household,
      index,
      railY,
      covered,
      rosterObstacles,
    ),
  ];
}

/** Declares household index numbers and labels along the right-hand roster. */
export function getCatchmentHouseholdSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  rosterObstacles: Readonly<CatchmentRosterObstacles>,
): TextSlot[] {
  return input.households.flatMap((household, index) => {
    return _createHouseholdRowSlots(
      input,
      theme,
      household,
      index,
      rosterObstacles,
    );
  });
}
