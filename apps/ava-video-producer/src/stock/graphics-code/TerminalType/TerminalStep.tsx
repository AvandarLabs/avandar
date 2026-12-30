import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { Arrive } from "../../graphics-common/Arrive/Arrive";
import { Check } from "../../graphics-common/Check";
import { Text } from "../../graphics-common/Text";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useCodeWindowBodyBounds } from "../CodeFocus/useCodeWindowBodyBounds";
import { STEP_DETAIL_SIZE } from "./TerminalType.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Props as TerminalProps } from "./TerminalType.types";
import type { ReactNode } from "react";

type Props = {
  frame: TerminalProps["frame"];
  accent: TerminalProps["accent"];
  step: TerminalProps["input"]["steps"][number] & { at: number };
  stepIndex: number;
};

function useStepFits(stepIndex: number) {
  const bounds = useCodeWindowBodyBounds();
  const { code, lineNumber } =
    GraphicThemeHooks.useGraphicTokens().text.graphic;
  const stepBounds =
    VIDEO_FONT_REGISTRY[code.fontId].source === "curated" ? bounds : undefined;
  const detailBounds =
    VIDEO_FONT_REGISTRY[lineNumber.fontId].source === "curated"
      ? bounds
      : undefined;
  return {
    text: {
      slotId: `steps.${stepIndex}.text`,
      fieldPath: ["steps", stepIndex, "text"],
      width: 621,
      bounds: stepBounds,
      classicReference: { fontId: "courier", fontSize: 21 },
    },
    detail: {
      slotId: `steps.${stepIndex}.detail`,
      fieldPath: ["steps", stepIndex, "detail"],
      width: 45,
      bounds: detailBounds,
      classicReference: { fontId: "courier", fontSize: 16 },
    },
  } satisfies Record<"text" | "detail", TextFitHint>;
}

/** Renders the terminal step layer for TerminalType. */
export function TerminalStep(props: Readonly<Props>): ReactNode {
  const { stepIndex } = props;
  const fit = useStepFits(stepIndex);
  return (
    <Arrive frame={props.frame} at={props.step.at} key={props.step.at}>
      <Check
        x={111}
        y={267 + props.stepIndex * 54}
        color={props.accent}
        size={14}
      />
      <Text role="code" x={139} y={274 + stepIndex * 54} fit={fit.text}>
        {props.step.text}
      </Text>
      <Text
        role="lineNumber"
        x={851}
        y={274 + props.stepIndex * 54}
        size={STEP_DETAIL_SIZE}
        anchor="end"
        fit={fit.detail}
      >
        {props.step.detail}
      </Text>
    </Arrive>
  );
}
