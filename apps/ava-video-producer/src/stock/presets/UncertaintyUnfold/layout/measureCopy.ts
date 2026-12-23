import { measureText } from "./measureText";
import { AXIS_END_GAP, RULER } from "./uncertaintyLayout.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../UncertaintyUnfold.schema";
import type { MeasuredText, TextBlock } from "./TextBlock.types";

/** Every text of one input but the estimate's values, not yet placed. */
export type MeasuredCopy = {
  context: MeasuredText;
  title: MeasuredText;
  axisMin: MeasuredText;
  axisMax: MeasuredText;
  unit: MeasuredText;
  interval: MeasuredText;
  interpretation: MeasuredText;
  referenceLabel: MeasuredText | undefined;
  referenceValue: MeasuredText | undefined;
};

type Options = { input: Input; role: ResolvedTypeStyle };

const COPY_WIDTH = RULER.right - RULER.left;
/** A number on the ruler takes up to three lines. */
const NUMBER = { fontSize: 12, maxLines: 3 } as const;
/** Keeps an end number on the canvas, in the margin beside the ruler. */
const AXIS_END = { ...NUMBER, width: RULER.left - AXIS_END_GAP - 4 };
/** Holds the longest number, 24 characters, on two lines. */
const REFERENCE_VALUE = { ...NUMBER, width: 108 };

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

function _measureReference({
  input,
  role,
}: Readonly<Options>): Pick<MeasuredCopy, "referenceLabel" | "referenceValue"> {
  const { estimate, reference, showValues } = input;
  if (reference === null) {
    return { referenceLabel: undefined, referenceValue: undefined };
  }
  const { point, lower, upper } = estimate;
  // A tick shared with the estimate shows its value under the ruler.
  const hasOwnTick = ![lower, point, upper].includes(reference.value);
  return {
    referenceLabel: _measure({
      text: reference.label,
      path: ["reference", "label"],
      role,
      box: { fontSize: 16, maxLines: 2 },
    }),
    referenceValue:
      showValues && hasOwnTick
        ? _measure({
            text: String(reference.value),
            path: ["reference", "value"],
            role,
            box: REFERENCE_VALUE,
          })
        : undefined,
  };
}

function _measureRuler({
  input: { axis },
  role,
}: Readonly<Options>): Pick<MeasuredCopy, "axisMin" | "axisMax" | "unit"> {
  return {
    axisMin: _measure({
      text: String(axis.min),
      path: ["axis", "min"],
      role,
      box: AXIS_END,
    }),
    axisMax: _measure({
      text: String(axis.max),
      path: ["axis", "max"],
      role,
      box: AXIS_END,
    }),
    unit: _measure({
      text: axis.unit,
      path: ["axis", "unit"],
      role,
      box: { fontSize: 14, maxLines: 1 },
    }),
  };
}

/** Breaks one input's texts into lines, for the layout to make room for. */
export function measureCopy({ input, role }: Readonly<Options>): MeasuredCopy {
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
    ..._measureRuler({ input, role }),
    ..._measureReference({ input, role }),
  };
}
