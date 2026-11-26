import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { getCapacityFromFloorTiles } from "../getCapacityFromFloorTiles";
import { SHELTER_CAPACITY_ITEM } from "../ShelterUsableAreaCapacityTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ShelterUsableAreaCapacity.schema";

type RevealedSlotOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
};

type RevealedSlotSpec = Readonly<{
  path: readonly string[];
  text: string;
  x: number;
  y: number;
  width: number;
  size: FitTextSize;
  maxLines: number;
}>;

/** Slot IDs rendered inside revealed usable-measures and capacity summaries. */
export const SHELTER_REVEALED_SLOT_IDS: ReadonlySet<string> = new Set([
  "copy.usable",
  "values.usable",
  "copy.benchmark",
  "illustrativeAreaPerPlace",
  "copy.areaUnit",
  "copy.capacity",
  "values.equivalents",
  "copy.demand",
  "registeredPeople",
  "copy.shortfall",
  "values.shortfall",
  "copy.spare",
  "values.spare",
]);

function _createBaseSlot(
  theme: ResolvedVideoTheme,
  spec: RevealedSlotSpec,
): WrappedTextSlot {
  return getStockLabelSlot(
    theme,
    SHELTER_CAPACITY_ITEM,
    spec.path,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.size,
    spec.maxLines,
  );
}

function _getMeasureSpecs(
  input: Readonly<Input>,
  usable: number,
): RevealedSlotSpec[] {
  const rows: ReadonlyArray<
    readonly [
      readonly string[],
      string,
      number,
      number,
      number,
      FitTextSize,
      number,
    ]
  > = [
    [["copy", "usable"], input.copy.usable, 60, 350, 330, 12, 3],
    [["values", "usable"], String(usable), 410, 350, 70, 14, 1],
    [["copy", "benchmark"], input.copy.benchmark, 60, 445, 380, 12, 3],
    [
      ["illustrativeAreaPerPlace"],
      String(input.illustrativeAreaPerPlace),
      60,
      498,
      350,
      16,
      1,
    ],
    [["copy", "areaUnit"], input.copy.areaUnit, 60, 535, 380, 12, 3],
  ];
  return rows.map(([path, text, x, y, width, size, maxLines]) => {
    return { path, text, x, y, width, size, maxLines };
  });
}

function _getSummaryPairSpecs(
  labelPath: readonly string[],
  labelText: string,
  valuePath: readonly string[],
  valueText: string,
  x: number,
  topY: number,
  width: number,
): RevealedSlotSpec[] {
  return [
    {
      path: labelPath,
      text: labelText,
      x,
      y: topY,
      width,
      size: 12,
      maxLines: 6,
    },
    {
      path: valuePath,
      text: valueText,
      x,
      y: topY + 108,
      width,
      size: 24,
      maxLines: 1,
    },
  ];
}

function _getSummarySpecs(
  input: Readonly<Input>,
  values: ReturnType<typeof getCapacityFromFloorTiles>,
): RevealedSlotSpec[] {
  return [
    ..._getSummaryPairSpecs(
      ["copy", "capacity"],
      input.copy.capacity,
      ["values", "equivalents"],
      String(values.equivalents),
      485,
      326,
      195,
    ),
    ..._getSummaryPairSpecs(
      ["copy", "demand"],
      input.copy.demand,
      ["registeredPeople"],
      String(input.registeredPeople),
      710,
      326,
      200,
    ),
    ..._getSummaryPairSpecs(
      ["copy", "shortfall"],
      input.copy.shortfall,
      ["values", "shortfall"],
      String(values.shortfall),
      485,
      450,
      195,
    ),
    ..._getSummaryPairSpecs(
      ["copy", "spare"],
      input.copy.spare,
      ["values", "spare"],
      String(values.spare),
      710,
      450,
      200,
    ),
  ];
}

/**
 * Declares base revealed usable-measure and capacity-summary slots for
 * `shelter-usable-area-capacity` prior to neighbor and obstacle clearance.
 */
export function getShelterRevealedSlots({
  input,
  theme,
}: Readonly<RevealedSlotOptions>): WrappedTextSlot[] {
  const values = getCapacityFromFloorTiles(input);
  return [
    ..._getMeasureSpecs(input, values.usable),
    ..._getSummarySpecs(input, values),
  ].map((spec) => {
    return _createBaseSlot(theme, spec);
  });
}
