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
export function TerminalStep({
  step,
  stepIndex,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const slots = getTerminalStepSlots({
    step: step,
    index: stepIndex,
    theme: GraphicThemeHooks.useGraphicTheme(),
  });
  return (
    <Arrive frame={frame} at={step.at} key={step.at}>
      <Check
        x={slots.check.x}
        y={slots.check.y}
        color={accent}
        size={slots.check.size}
      />
      <Text
        slotContext={slots.text}
        role="code"
        x={slots.text.x}
        y={slots.text.y}
      >
        {step.text}
      </Text>
      <Text
        slotContext={slots.detail}
        role="lineNumber"
        x={slots.detail.x}
        y={slots.detail.y}
        size={STEP_DETAIL_SIZE}
        anchor="end"
      >
        {step.detail}
      </Text>
    </Arrive>
  );
}
