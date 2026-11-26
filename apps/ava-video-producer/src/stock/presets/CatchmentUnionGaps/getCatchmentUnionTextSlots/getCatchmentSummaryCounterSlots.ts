import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  CATCHMENT_CANVAS_EDGES,
  CATCHMENT_UNION_ITEM,
  isCatchmentHouseholdCovered,
} from "../CatchmentUnionGapsTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../CatchmentUnionGaps.schema";

function _createLabel(
  theme: ResolvedVideoTheme,
  path: ReadonlyArray<string | number>,
  text: string,
  geometry: readonly [number, number, number, 12 | 24, number],
): WrappedTextSlot {
  const [x, y, width, fontSize, maxLines] = geometry;
  return getStockLabelSlot(
    theme,
    CATCHMENT_UNION_ITEM,
    path,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
  );
}

/** Declares covered, uncovered, and denominator summary counter slots. */
export function getCatchmentSummaryCounterSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  mapPanelObstacle: Readonly<StockObstacleBox>,
): WrappedTextSlot[] {
  const weight = (home: Input["households"][number]) => {
    return input.measure === "members" ? home.members : 1;
  };
  const denominator = input.households.reduce((sum, home) => {
    return sum + weight(home);
  }, 0);
  const covered = input.households.reduce((sum, home) => {
    return sum + (isCatchmentHouseholdCovered(input, home) ? weight(home) : 0);
  }, 0);
  return (
    [
      ["coveredCount", covered, 40],
      ["uncoveredCount", denominator - covered, 350],
      ["denominatorCount", denominator, 660],
    ] as const
  ).map(([key, value, x]) => {
    const baseSlot: WrappedTextSlot = {
      ..._createLabel(theme, ["summary", key], String(value), [
        x,
        544,
        100,
        24,
        1,
      ]),
      fieldPath: ["households"],
    };
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: CATCHMENT_CANVAS_EDGES,
        obstacles: [mapPanelObstacle],
      }),
    };
  });
}
