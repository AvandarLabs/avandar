import { Arrive } from "../../graphics-common/Arrive/Arrive";
import { Check } from "../../graphics-common/Check";
import { Text } from "../../graphics-common/Text";
import { getTerminalStepSlots } from "../../presets/TerminalType/getTerminalTypeTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STEP_DETAIL_SIZE } from "./TerminalType.constants";
import type { Props as TerminalProps } from "./TerminalType.types";
import type { ReactNode } from "react";

type Props = {
  frame: TerminalProps["frame"];
  accent: TerminalProps["accent"];
  step: TerminalProps["input"]["steps"][number] & { at: number };
  stepIndex: number;
};

/** Renders the terminal step layer for TerminalType. */
export function TerminalStep(props: Readonly<Props>): ReactNode {
  const slots = getTerminalStepSlots({
    step: props.step,
    index: props.stepIndex,
    theme: GraphicThemeHooks.useGraphicTheme(),
  });
  return (
    <Arrive frame={props.frame} at={props.step.at} key={props.step.at}>
      <Check
        x={slots.check.x}
        y={slots.check.y}
        color={props.accent}
        size={slots.check.size}
      />
      <Text
        slotContext={slots.text}
        role="code"
        x={slots.text.x}
        y={slots.text.y}
      >
        {props.step.text}
      </Text>
      <Text
        slotContext={slots.detail}
        role="lineNumber"
        x={slots.detail.x}
        y={slots.detail.y}
        size={STEP_DETAIL_SIZE}
        anchor="end"
      >
        {props.step.detail}
      </Text>
    </Arrive>
  );
}
