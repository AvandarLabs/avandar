import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SelectionOptionLabel } from "./SelectionOptionLabel";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ResolvedVideoSemantic } from "../../../videoTheme/videoTheme.types";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./RejectAndReplace.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  isReplacement: boolean;
  container: TextFitContainer;
};

type SelectionLabelOptions = Omit<Props, "container"> & {
  motion: VideoMotion;
  color: ResolvedVideoSemantic["color"];
};

function _getLabelsFromSelection(options: Readonly<SelectionLabelOptions>) {
  const { frame, input, isReplacement, motion, color } = options;
  const optionKey = isReplacement ? "replacement" : "rejected";
  const decisionKey = isReplacement ? "selected" : "rejected";
  const option = input[optionKey];
  const rationale = motion.reveal(frame, isReplacement ? 108 : 60);
  return [
    {
      text: input.decisionLabels[decisionKey],
      fieldPath: ["decisionLabels", decisionKey],
      y: 239,
      width: 216,
      fontSize: 14 as const,
      maxLines: 2,
      color: color.textMuted,
      opacity: isReplacement
        ? rationale
        : motion.ramp(frame, 48, motion.scale(30), motion.travel.easing),
    },
    {
      text: option.label,
      fieldPath: [optionKey, "label"],
      y: 325,
      width: 216,
      fontSize: 18 as const,
      maxLines: 3,
      color: color.text,
      opacity: 1,
    },
    {
      text: option.reason,
      fieldPath: [optionKey, "reason"],
      y: 420,
      width: 272,
      fontSize: 16 as const,
      maxLines: 4,
      color: color.textMuted,
      opacity: rationale,
    },
  ];
}
/** Option names, states and rationales retain complete fixed-size text. */
export function SelectionCopy({
  frame,
  input,
  isReplacement,
  container,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const labels = _getLabelsFromSelection({
    frame,
    input,
    isReplacement,
    motion,
    color,
  });
  return (
    <g>
      {labels.map(({ opacity, ...label }) => {
        return (
          <g
            key={label.fieldPath.join(".")}
            opacity={opacity}
            aria-label={label.text}
          >
            <SelectionOptionLabel {...label} container={container} />
          </g>
        );
      })}
    </g>
  );
}
