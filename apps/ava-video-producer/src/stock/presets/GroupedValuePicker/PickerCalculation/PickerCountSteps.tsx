import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};

/** Draws one counting mark per nonmissing observation. */
export function PickerCountSteps({
  input,
  frame,
  motion,
}: Readonly<Props>): ReactNode {
  return input.rule === "count" && frame >= 97 && frame < 105
    ? input.observations
        .filter(({ value }) => {
          return value !== null;
        })
        .map((observation, index) => {
          return (
            <g
              key={observation.id}
              opacity={getCueProgress({
                frame,
                cue: 97,
                frames: motion.press.duration,
                last: 100,
                easing: motion.reveal.easing,
              })}
            >
              <LabelSlots
                fits={[
                  {
                    slotId: `count.${index}`,
                    fieldPath: [
                      "observations",
                      input.observations.indexOf(observation),
                      "value",
                    ],
                  },
                ]}
                labels={[["↦ 1", 56 + index * 144, 402, 128, 12, 1]]}
              />
            </g>
          );
        })
    : null;
}
