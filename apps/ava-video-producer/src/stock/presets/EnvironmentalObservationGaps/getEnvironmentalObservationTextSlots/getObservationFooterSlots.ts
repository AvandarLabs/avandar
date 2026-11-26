import { propEq, propNotEq } from "@avandar/utils";
import {
  getStockLabelSlot,
  getStockRawSlot,
} from "../../../primitives/stockTextSlots";
import { OBSERVATION_GAPS_ITEM } from "../EnvironmentalObservationGapsTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../EnvironmentalObservationGaps.schema";

type CoverageGroup = Readonly<{
  copyKey: "observed" | "missing";
  valueKey: string;
  unitKey: string;
  value: number;
}>;

function _createCheckFooterGroup(
  check: Input["fieldChecks"][number],
  index: number,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const numberSlot = getStockRawSlot(theme, {
    item: OBSERVATION_GAPS_ITEM,
    slotId: `fieldChecks.${index}.number`,
    fieldPath: ["fieldChecks", index, "id"],
    text: String(index + 1),
    x: 32 + index * 310,
    y: 479,
    width: 20,
    roleName: "data",
  });
  const labelSlot = getStockLabelSlot(
    theme,
    OBSERVATION_GAPS_ITEM,
    ["fieldChecks", index, "label"],
    check.label,
    52 + index * 310,
    479,
    270,
    12,
    3,
  );
  const valueSlot = getStockLabelSlot(
    theme,
    OBSERVATION_GAPS_ITEM,
    ["fieldChecks", index, "value"],
    String(check.value),
    52 + index * 310,
    530,
    270,
    12,
    3,
  );
  return [numberSlot, labelSlot, valueSlot];
}

function _createCoverageGroupSlots(
  group: CoverageGroup,
  index: number,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const xBase = 32 + index * 466;
  return [
    getStockLabelSlot(
      theme,
      OBSERVATION_GAPS_ITEM,
      ["copy", group.copyKey],
      input.copy[group.copyKey],
      xBase,
      546,
      428,
      12,
      3,
    ),
    getStockLabelSlot(
      theme,
      OBSERVATION_GAPS_ITEM,
      ["coverage", group.valueKey],
      String(group.value),
      xBase,
      594,
      290,
      12,
      1,
    ),
    getStockLabelSlot(
      theme,
      OBSERVATION_GAPS_ITEM,
      ["coverage", group.unitKey],
      input.copy.areaUnit,
      340 + index * 466,
      594,
      120,
      12,
      1,
    ),
  ];
}

function _getCoverageTotalSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  if (!input.showCoverageTotals) {
    return [];
  }
  const observed =
    input.cells.filter(propNotEq("value", null)).length *
    input.metric.cellAreaHa;
  const missing =
    input.cells.filter(propEq("value", null)).length * input.metric.cellAreaHa;
  const groups: readonly CoverageGroup[] = [
    {
      copyKey: "observed",
      valueKey: "observedValue",
      unitKey: "observedUnit",
      value: observed,
    },
    {
      copyKey: "missing",
      valueKey: "missingValue",
      unitKey: "missingUnit",
      value: missing,
    },
  ];
  return groups.flatMap((group, index) => {
    return _createCoverageGroupSlots(group, index, input, theme);
  });
}

/** Declares field-check summary and optional coverage total text slots. */
export function getObservationFooterSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const checkSlots = input.fieldChecks.flatMap((check, index) => {
    return _createCheckFooterGroup(check, index, theme);
  });
  return [...checkSlots, ..._getCoverageTotalSlots(input, theme)];
}
