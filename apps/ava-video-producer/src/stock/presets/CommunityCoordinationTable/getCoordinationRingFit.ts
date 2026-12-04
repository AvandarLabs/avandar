import type { TextFitHint } from "../../textFit/textFit.types";

type Options = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  cx: number;
  cy: number;
  r: number;
};

/** Gives a painted ring's inside bounds to its letter. */
export function getCoordinationRingFit({
  slotId,
  fieldPath,
  cx,
  cy,
  r,
}: Readonly<Options>): TextFitHint {
  return {
    slotId,
    fieldPath,
    container: {
      left: cx - r,
      top: cy - r,
      width: r * 2,
      height: r * 2,
      radius: r,
      stroke: 0.5,
    },
  };
}
