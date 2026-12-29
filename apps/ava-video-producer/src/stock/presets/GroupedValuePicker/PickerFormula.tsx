import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
};
/** When the formula fades in, over how many frames, and by when it stands. */
const FORMULA = { cue: 100, frames: 5, last: 107 };
/** The completed fold states the count or exact numeric calculation. */
export function PickerFormula({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const numeric = input.observations.flatMap(({ value }) => {
    return value === null ? [] : [value];
  });
  const formula =
    input.rule === "mean"
      ? `(${numeric.join(" + ")}) ÷ ${numeric.length}`
      : input.rule === "count"
        ? numeric
            .map(() => {
              return "1";
            })
            .join(" + ")
        : input.rule === "sum"
          ? numeric.join(" + ")
          : input.rule === "first"
            ? "①"
            : `${input.rule}(${numeric.join(", ")})`;
  return (
    <g
      opacity={getCueProgress({
        frame,
        cue: FORMULA.cue,
        frames: motion.scale(FORMULA.frames),
        last: FORMULA.last,
        easing: motion.reveal.easing,
      })}
    >
      <LabelSlots
        labels={[[formula, 60, 440, 535, 12, 6]]}
        fits={[{ slotId: "formula", fieldPath: ["observations"] }]}
      />
    </g>
  );
}
