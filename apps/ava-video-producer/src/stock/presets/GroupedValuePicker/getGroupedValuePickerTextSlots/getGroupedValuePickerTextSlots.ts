import {
  getStockTextPaint,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { getPickerGroupsFromInput } from "../getPickerGroupsFromInput";
import {
  getPickerIdentityLines,
  getPickerResultDisplay,
} from "../GroupedValuePickerTextGeometry";
import { getPickerCalculationSlots } from "./getPickerCalculationSlots";
import { getPickerCopyWaypoints } from "./getPickerCopyMotion";
import {
  getPickerDerivedResultSlots,
  getPickerHeaderSlots,
} from "./getPickerHeaderAndResultSlots";
import { getPickerObservationSlots } from "./getPickerObservationSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../GroupedValuePicker.schema";

type GroupedValuePickerSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

function _getHeaderAndResultClearances(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const { value } = getPickerResultDisplay(input);
  const resultClearances: StockTextNeighbors[] =
    value === null
      ? [
          { slotId: "derivedResult.label", below: ["derivedResult.value"] },
          { slotId: "derivedResult.value", above: ["derivedResult.label"] },
        ]
      : [
          {
            slotId: "derivedResult.label",
            below: ["derivedResult.value", "derivedResult.unit"],
          },
          {
            slotId: "derivedResult.value",
            above: ["derivedResult.label"],
            below: ["derivedResult.unit"],
          },
          {
            slotId: "derivedResult.unit",
            above: ["derivedResult.value", "derivedResult.label"],
          },
        ];
  return [
    { slotId: "labels.entity", below: ["labels.field", "rule", "nullPolicy"] },
    {
      slotId: "labels.field",
      above: ["labels.entity"],
      below: ["rule", "nullPolicy"],
    },
    {
      slotId: "rule",
      above: ["labels.field", "labels.entity"],
      right: ["nullPolicy"],
    },
    {
      slotId: "nullPolicy",
      above: ["labels.field", "labels.entity"],
      left: ["rule"],
    },
    ...resultClearances,
  ];
}

function _overlapsMissingMarkX(
  slots: readonly TextSlot[],
  id1: string | undefined,
  missing: string | undefined,
): boolean {
  if (!id1 || !missing) {
    return false;
  }
  const id1Slot = slots.find((slot) => {
    return slot.slotId === id1;
  });
  const missingSlot = slots.find((slot) => {
    return slot.slotId === missing;
  });
  const id1Paint = id1Slot ? getStockTextPaint(id1Slot) : undefined;
  const missingPaint = missingSlot ? getStockTextPaint(missingSlot) : undefined;
  return Boolean(id1Paint && missingPaint && id1Paint.xMax > missingPaint.xMin);
}

function _getTileClearances(
  observation: Input["observations"][number],
  index: number,
  slots: readonly TextSlot[],
): StockTextNeighbors[] {
  const lineCount = getPickerIdentityLines(observation.id).length;
  const id0 = `observations.${index}.id.0`;
  const id1 = lineCount > 1 ? `observations.${index}.id.1` : undefined;
  const missing =
    observation.value === null
      ? `observations.${index}.missingMark`
      : undefined;
  const valueSlot = `observations.${index}.value`;
  const overlapsMissing = _overlapsMissingMarkX(slots, id1, missing);
  return [
    {
      slotId: id0,
      right: missing ? [missing] : undefined,
      below: [...(id1 ? [id1] : []), valueSlot],
    },
    ...(id1
      ? [
          {
            slotId: id1,
            above: [id0, ...(missing && overlapsMissing ? [missing] : [])],
            below: [valueSlot],
          },
        ]
      : []),
    ...(missing
      ? [
          {
            slotId: missing,
            left: [id0],
            below: [...(id1 && overlapsMissing ? [id1] : []), valueSlot],
          },
        ]
      : []),
    {
      slotId: valueSlot,
      above: [id0, ...(id1 ? [id1] : []), ...(missing ? [missing] : [])],
    },
  ];
}

function _getCountStepClearances(input: Readonly<Input>): StockTextNeighbors[] {
  if (!input.showCalculation || input.rule !== "count") {
    return [];
  }
  const stepIds = input.observations
    .filter(({ value }) => {
      return value !== null;
    })
    .map((_observation, index) => {
      return `calculation.countSteps.${index}`;
    });
  return [
    ...stepIds.map((slotId, index) => {
      return {
        slotId,
        left: index > 0 ? [stepIds[index - 1]] : undefined,
        right: index + 1 < stepIds.length ? [stepIds[index + 1]] : undefined,
        below: ["calculation.formula"],
      };
    }),
    { slotId: "calculation.formula", above: stepIds },
  ];
}

/**
 * Declares every painted text slot of `GroupedValuePicker` in pure Node without
 * mounting React, shared by `groupedValuePickerContract` and the renderer.
 */
export function getGroupedValuePickerTextSlots({
  input,
  theme,
}: Readonly<GroupedValuePickerSlotContext>): TextSlot[] {
  const groups = getPickerGroupsFromInput(input);
  const waypoints = getPickerCopyWaypoints(input, groups);
  const rawSlots: TextSlot[] = [
    ...getPickerHeaderSlots({ input, theme }),
    ...getPickerObservationSlots({ input, theme, waypoints }),
    ...getPickerDerivedResultSlots({ input, theme }),
    ...getPickerCalculationSlots({ input, theme, groups, waypoints }),
  ];
  const clearances: StockTextNeighbors[] = [
    ..._getHeaderAndResultClearances(input),
    ...input.observations.flatMap((observation, index) => {
      return _getTileClearances(observation, index, rawSlots);
    }),
    ..._getCountStepClearances(input),
  ];
  return [...withStockTextClearance(rawSlots, clearances)];
}
