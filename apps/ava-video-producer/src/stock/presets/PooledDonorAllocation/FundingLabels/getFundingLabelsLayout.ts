import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../PooledDonorAllocation.schema.ts";

/** Values needed to derive this visual's layout and appearance. */
type Options = { input: Input };

/** Authored canvas geometry and field identity for one funding caption slot. */
export type FundingLabelSlotSpec = Readonly<{
  slotId: string;
  fieldPath: readonly string[];
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
}>;

type SlotTuple = readonly [
  fieldPath: readonly string[],
  text: string,
  x: number,
  y: number,
  width: number,
  fontSize: FitTextSize,
  maxLines: number,
];

/** Layout and appearance values returned for the current frame. */
type Presentation = {
  input: Options["input"];
  slots: readonly FundingLabelSlotSpec[];
};

/**
 * Returns the funding caption text slots and their canvas geometry for
 * `FundingLabels` and `getPooledDonorAllocationTextSlots`.
 */
export function getFundingLabelsLayout({
  input,
}: Readonly<Options>): Presentation {
  const rows: SlotTuple[] = [
    [["scenarioCaption"], input.scenarioCaption, 40, 32, 880, 16, 2],
    [["labels", "pool"], input.labels.pool, 40, 220, 190, 12, 3],
    [["labels", "remaining"], input.labels.remaining, 40, 277, 160, 12, 4],
    [["labels", "unit"], input.labels.unit, 40, 548, 430, 12, 1],
    [["labels", "allocated"], input.labels.allocated, 500, 548, 420, 12, 1],
    [["labels", "coordinator"], input.labels.coordinator, 40, 565, 280, 12, 3],
    [["labels", "earmarked"], input.labels.earmarked, 340, 565, 280, 12, 3],
    [["labels", "flexible"], input.labels.flexible, 640, 565, 280, 12, 3],
  ];
  const slots = rows.map(
    ([fieldPath, text, x, y, width, fontSize, maxLines]) => {
      return {
        slotId: fieldPath.join("."),
        fieldPath,
        text,
        x,
        y,
        width,
        fontSize,
        maxLines,
      };
    },
  );
  return { input, slots };
}
