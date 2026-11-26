import { propEq, propNotEq } from "@avandar/utils";
import {
  getStockLabelSlot,
  getStockRawSlot,
} from "../../../primitives/stockTextSlots";
import { OBSERVATION_GAPS_ITEM } from "../EnvironmentalObservationGapsTextGeometry";
import { getObservationClearedOuterSlot } from "./getObservationCaptionSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../EnvironmentalObservationGaps.schema";

function _getFieldCheckFooterSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): TextSlot[] {
  return input.fieldChecks.flatMap((check, index) => {
    const numberSlot = getObservationClearedOuterSlot(
      getStockRawSlot(theme, {
        item: OBSERVATION_GAPS_ITEM,
        slotId: `fieldChecks.${index}.number`,
        fieldPath: ["fieldChecks", index, "id"],
        text: String(index + 1),
        x: 32 + index * 310,
        y: 479,
        width: 20,
        roleName: "data",
      }),
      obstacles,
    );
    const labelSlot = getObservationClearedOuterSlot(
      getStockLabelSlot(
        theme,
        OBSERVATION_GAPS_ITEM,
        ["fieldChecks", index, "label"],
        check.label,
        52 + index * 310,
        479,
        270,
        12,
        3,
      ),
      obstacles,
    );
    const valueSlot = getObservationClearedOuterSlot(
      getStockLabelSlot(
        theme,
        OBSERVATION_GAPS_ITEM,
        ["fieldChecks", index, "value"],
        String(check.value),
        52 + index * 310,
        530,
        270,
        12,
        3,
      ),
      obstacles,
    );
    return [numberSlot, labelSlot, valueSlot];
  });
}

function _getCoverageTotalSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  if (!input.showCoverageTotals) {
    return [];
  }
  const observed =
    input.cells.filter(propNotEq("value", null)).length *
    input.metric.cellAreaHa;
  const missing =
    input.cells.filter(propEq("value", null)).length * input.metric.cellAreaHa;
  const groups = [
    {
      copyKey: "observed" as const,
      valueKey: "observedValue",
      unitKey: "observedUnit",
      value: observed,
    },
    {
      copyKey: "missing" as const,
      valueKey: "missingValue",
      unitKey: "missingUnit",
      value: missing,
    },
  ];
  return groups.flatMap(({ copyKey, valueKey, unitKey, value }, index) => {
    return [
      getObservationClearedOuterSlot(
        getStockLabelSlot(
          theme,
          OBSERVATION_GAPS_ITEM,
          ["copy", copyKey],
          input.copy[copyKey],
          32 + index * 466,
          546,
          428,
          12,
          3,
        ),
        obstacles,
      ),
      getObservationClearedOuterSlot(
        getStockLabelSlot(
          theme,
          OBSERVATION_GAPS_ITEM,
          ["coverage", valueKey],
          String(value),
          32 + index * 466,
          594,
          290,
          12,
          1,
        ),
        obstacles,
      ),
      getObservationClearedOuterSlot(
        getStockLabelSlot(
          theme,
          OBSERVATION_GAPS_ITEM,
          ["coverage", unitKey],
          input.copy.areaUnit,
          340 + index * 466,
          594,
          120,
          12,
          1,
        ),
        obstacles,
      ),
    ];
  });
}

/** Declares field-check summary and optional coverage total text slots. */
export function getObservationFooterSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): TextSlot[] {
  return [
    ..._getFieldCheckFooterSlots(input, theme, obstacles),
    ..._getCoverageTotalSlots(input, theme, obstacles),
  ];
}
