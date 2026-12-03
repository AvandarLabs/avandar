import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPickerGroupsFromInput } from "../getPickerGroupsFromInput";
import { PickerCalculationResult } from "./PickerCalculationResult";
import { PickerCountStep } from "./PickerCountStep";
import type { Input } from "../GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
};

/** Retained source values travel into explicit stacks or a numeric fold. */
export function PickerCalculation({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const groups = getPickerGroupsFromInput(input);
  const isMode = input.rule === "most-frequent";
  return (
    <g data-calculation-rule={input.rule}>
      <PickerCalculationResult
        input={input}
        frame={frame}
        accent={accent}
        groups={groups}
        isMode={isMode}
      />
      {input.rule === "count" && frame >= 94 && frame < 105
        ? input.observations
            .filter(({ value }) => {
              return value !== null;
            })
            .map((observation, index) => {
              return (
                <PickerCountStep
                  key={observation.id}
                  index={index}
                  frame={frame}
                  motion={motion}
                />
              );
            })
        : null}
    </g>
  );
}
