import { isDefined } from "@avandar/utils";
import { measureText } from "./textMeasureHelpers";
import {
  AXIS_END_GAP,
  NUMBER_WIDTH,
  RULER,
  SIDES,
} from "./uncertaintyLayout.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../UncertaintyUnfold.schema";
import type { MeasuredText, TextBlock } from "./TextBlock.types";

/** The ruler's end numbers, each unset where a value already shows it. */
type MeasuredAxisEnds = {
  min: MeasuredText | undefined;
  max: MeasuredText | undefined;
  /** Whether both fit beside the ruler, or stand under its ends instead. */
  isBesideRuler: boolean;
};

/** Every text of one input but the estimate's values, not yet placed. */
export type MeasuredCopy = {
  context: MeasuredText;
  title: MeasuredText;
  axisEnds: MeasuredAxisEnds;
  unit: MeasuredText;
  interval: MeasuredText;
  interpretation: MeasuredText;
  referenceLabel: MeasuredText | undefined;
  referenceValue: MeasuredText | undefined;
};

type Options = { input: Input; role: ResolvedTypeStyle };
type OptionsWithReference = Options & {
  /** Where the reference stands on the ruler, if there is one. */
  referenceX: number | undefined;
};

const COPY_WIDTH = RULER.right - RULER.left;
/** Most lines the reference's name takes to stay centered on its blade. */
const MAX_NAME_LINES = 2;
/** A number on the ruler takes up to three lines. */
const NUMBER = { fontSize: 12, maxLines: 3 } as const;
/** The margin beside the ruler, which holds all but the longest numbers. */
const MARGIN_WIDTH = RULER.left - AXIS_END_GAP - SIDES.left;
/** Most lines a number takes in the margin before it moves under the ruler. */
const MAX_MARGIN_LINES = 2;

function _measure({
  text,
  path,
  role,
  box,
}: Readonly<{
  text: string;
  path: readonly string[];
  role: ResolvedTypeStyle;
  box: Pick<TextBlock, "fontSize" | "maxLines"> & { width?: number };
}>): MeasuredText {
  return measureText({
    role,
    text: {
      width: COPY_WIDTH,
      ...box,
      text,
      slotId: path.join("."),
      fieldPath: path,
    },
  });
}

/**
 * Breaks the reference's name so that it can stand centered on its blade. A
 * name with a word too long for that keeps the full column.
 */
function _measureReferenceName({
  name,
  role,
  x,
}: Readonly<{
  name: string;
  role: ResolvedTypeStyle;
  x: number;
}>): MeasuredText {
  const measureIn = (width: number) => {
    return _measure({
      text: name,
      path: ["reference", "label"],
      role,
      box: { fontSize: 16, maxLines: 3, width },
    });
  };
  const reach = Math.min(x - SIDES.left, SIDES.right - x);
  const centered = measureIn(Math.min(COPY_WIDTH, 2 * reach));
  return centered.numLines <= MAX_NAME_LINES ? centered : measureIn(COPY_WIDTH);
}

function _measureReference({
  input,
  role,
  referenceX,
}: Readonly<OptionsWithReference>): Pick<
  MeasuredCopy,
  "referenceLabel" | "referenceValue"
> {
  const { axis, estimate, reference, showValues } = input;
  if (reference === null || referenceX === undefined) {
    return { referenceLabel: undefined, referenceValue: undefined };
  }
  const { point, lower, upper } = estimate;
  // A tick shared with the estimate or the ruler's end has its number there.
  const hasOwnTick = ![lower, point, upper, axis.min, axis.max].includes(
    reference.value,
  );
  return {
    referenceLabel: _measureReferenceName({
      name: reference.label,
      role,
      x: referenceX,
    }),
    referenceValue:
      showValues && hasOwnTick
        ? _measure({
            text: String(reference.value),
            path: ["reference", "value"],
            role,
            box: { ...NUMBER, width: NUMBER_WIDTH },
          })
        : undefined,
  };
}

function _measureAxisEnds({
  input: { axis, estimate, showValues },
  role,
}: Readonly<Options>): MeasuredAxisEnds {
  const { lower, point, upper } = estimate;
  const measureEnds = (width: number) => {
    const measureEnd = (end: "min" | "max") => {
      const hasOwnNumber =
        !showValues || ![lower, point, upper].includes(axis[end]);
      return hasOwnNumber
        ? _measure({
            text: String(axis[end]),
            path: ["axis", end],
            role,
            box: { ...NUMBER, width },
          })
        : undefined;
    };
    return { min: measureEnd("min"), max: measureEnd("max") };
  };
  const besideRuler = measureEnds(MARGIN_WIDTH);
  const isBesideRuler = [besideRuler.min, besideRuler.max]
    .filter(isDefined)
    .every(({ numLines }) => {
      return numLines <= MAX_MARGIN_LINES;
    });
  return {
    ...(isBesideRuler ? besideRuler : measureEnds(NUMBER_WIDTH)),
    isBesideRuler,
  };
}

/** Breaks one input's texts into lines, for the layout to make room for. */
export function measureCopy({
  input,
  role,
  referenceX,
}: Readonly<OptionsWithReference>): MeasuredCopy {
  return {
    context: _measure({
      text: input.contextLabel,
      path: ["contextLabel"],
      role,
      box: { fontSize: 14, maxLines: 2 },
    }),
    title: _measure({
      text: input.estimate.label,
      path: ["estimate", "label"],
      role,
      box: { fontSize: 20, maxLines: 2 },
    }),
    interval: _measure({
      text: input.interval.label,
      path: ["interval", "label"],
      role,
      box: { fontSize: 18, maxLines: 3 },
    }),
    interpretation: _measure({
      text: input.interpretation,
      path: ["interpretation"],
      role,
      box: { fontSize: 14, maxLines: 3 },
    }),
    axisEnds: _measureAxisEnds({ input, role }),
    unit: _measure({
      text: input.axis.unit,
      path: ["axis", "unit"],
      role,
      box: { fontSize: 14, maxLines: 1 },
    }),
    ..._measureReference({ input, role, referenceX }),
  };
}
