import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PickerFormula } from "../PickerFormula";
import { PickerCopies } from "./PickerCopies";
import { PickerCount } from "./PickerCount";
import { PickerCountSteps } from "./PickerCountSteps";
import type { Input } from "../GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
};

/** Retained source values travel into explicit stacks or a numeric fold. */
export function PickerCalculation(props: Readonly<Props>): ReactNode {
  const { input, frame } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  if (input.rule === "most-frequent") {
    return <PickerCount {...props} />;
  }
  return (
    <g data-calculation-rule={input.rule}>
      <PickerFormula input={input} frame={frame} />
      <PickerCopies {...props} groups={[]} />
      <PickerCountSteps {...{ input, frame, motion }} />
    </g>
  );
}
