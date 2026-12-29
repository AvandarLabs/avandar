import { isNonNullish, prop } from "@avandar/utils";
import type { Input } from "./GroupedValuePicker.schema";

/** A value and how many records hold it, the most frequent value first. */
type PickerCount = { value: number | null; count: number };

/** A value group owns a disjoint stack bay and all of its repeated values. */
export type PickerValueGroup = PickerCount & {
  x: number;
  y: number;
  height: number;
  /** The top of the highest copy. */
  slotTop: number;
  /** From the top of one copy to the top of the next. */
  pitch: number;
  /** The height of one copy. */
  cardHeight: number;
};

/** How tall copies and the words under them are. */
export type PickerBayLayout = {
  /** From the top of one numeric copy to the next. */
  pitch: number;
  /** The room for the words under the copies of a group. */
  getFootHeight: (
    group: Readonly<PickerCount & { isWinner: boolean }>,
  ) => number;
};

/** The place and size of the bays. */
export const PICKER_BAY = {
  /** The left edge of the first bay. */
  left: 50,
  /** The top edge of the first bay of each column. */
  top: 330,
  /** From the left to the right edge of a bay. */
  width: 174,
  /** From the left edge of one bay to the left edge of the next. */
  columnPitch: 185,
  /** Between one bay and the next one under it. */
  gap: 10,
  /** Between the edge of a bay and a copy in it. */
  inset: 5,
  /** Above the first copy. */
  head: 8,
  /** From the top of one missing-value copy to the next. */
  missingPitch: 20,
};
const NUM_COLUMNS = 3;
/** Free space between one numeric copy and the next. */
const CARD_GAP = 2;

const USUAL_LAYOUT: PickerBayLayout = {
  pitch: 36,
  getFootHeight: () => {
    return 40;
  },
};

/**
 * Counts candidates and preserves the numeric-then-null frequency tie break.
 */
function _countPickerCandidatesFromValues({
  candidates,
  values,
}: Readonly<{
  candidates: ReadonlyArray<number | null>;
  values: ReadonlyArray<number | null>;
}>): PickerCount[] {
  return candidates
    .map((value) => {
      return {
        value,
        count: values.filter((candidate) => {
          return candidate === value;
        }).length,
      };
    })
    .sort((first, second) => {
      return (
        second.count - first.count ||
        (first.value === null
          ? 1
          : second.value === null
            ? -1
            : first.value - second.value)
      );
    });
}

/**
 * Arranges the frequency groups in bays, the winning group first. Each bay
 * holds its copies on top and its words under them.
 */
export function getPickerGroupsFromInput(
  input: Readonly<Input>,
  { pitch: numericPitch, getFootHeight }: PickerBayLayout = USUAL_LAYOUT,
): PickerValueGroup[] {
  const values = input.observations.map(prop("value"));
  const candidates = [
    ...new Set(
      input.nullPolicy === "include-in-mode"
        ? values
        : values.filter(isNonNullish),
    ),
  ];
  const counted = _countPickerCandidatesFromValues({ candidates, values });
  return counted.reduce<{ bottoms: number[]; groups: PickerValueGroup[] }>(
    ({ bottoms, groups }, { value, count }, index) => {
      const top = Math.min(...bottoms);
      const column = bottoms.indexOf(top);
      const pitch = value === null ? PICKER_BAY.missingPitch : numericPitch;
      const foot = getFootHeight({ value, count, isWinner: index === 0 });
      const height = PICKER_BAY.head + pitch * count + foot;
      const group = {
        value,
        count,
        x: PICKER_BAY.left + column * PICKER_BAY.columnPitch,
        y: top,
        height,
        slotTop: top + PICKER_BAY.head,
        pitch,
        cardHeight: pitch - CARD_GAP,
      };
      return {
        bottoms: bottoms.map((bottom, candidate) => {
          return candidate === column ? top + height + PICKER_BAY.gap : bottom;
        }),
        groups: [...groups, group],
      };
    },
    {
      bottoms: Array.from({ length: NUM_COLUMNS }, () => {
        return PICKER_BAY.top;
      }),
      groups: [],
    },
  ).groups;
}
