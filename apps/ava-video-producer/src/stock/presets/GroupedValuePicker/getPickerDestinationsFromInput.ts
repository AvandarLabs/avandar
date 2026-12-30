import { propEq } from "@avandar/utils";
import { PICKER_BAY, type PickerValueGroup } from "./getPickerGroupsFromInput";
import type { Input } from "./GroupedValuePicker.schema";

/** Where the copy of one record ends up. */
export type PickerDestination = {
  /** The record's place in the recorded order. */
  index: number;
  /** The left edge of its copy. */
  x: number;
  /** The top edge of its copy. */
  y: number;
  height: number;
};

/** The operands of a calculation: the first copy and the way to the next. */
const OPERANDS = { x: 53, y: 351, pitch: 144, height: 34 };

/**
 * Locate each participating value in its final stack or numeric operand line.
 * This is the one list of contributors: their copies, contacts and marks all
 * come from it. A stack fills from its foot up in the recorded order.
 */
export function getPickerDestinationsFromInput({
  input,
  groups,
}: Readonly<{
  input: Input;
  groups: readonly PickerValueGroup[];
}>): PickerDestination[] {
  const isMode = input.rule === "most-frequent";
  const observations = input.observations
    .map((observation, index) => {
      return { ...observation, index };
    })
    .filter(({ value }) => {
      return (
        input.rule !== "first" &&
        (value !== null || (isMode && input.nullPolicy === "include-in-mode"))
      );
    });
  return observations.map(({ value, index }, position) => {
    const group = isMode ? groups.find(propEq("value", value)) : undefined;
    if (!group) {
      const { x, y, pitch, height } = OPERANDS;
      return { index, x: x + position * pitch, y, height };
    }
    const rank = observations
      .slice(0, position)
      .filter(propEq("value", value)).length;
    return {
      index,
      x: group.x + PICKER_BAY.inset,
      y: group.slotTop + (group.count - 1 - rank) * group.pitch,
      height: group.cardHeight,
    };
  });
}
