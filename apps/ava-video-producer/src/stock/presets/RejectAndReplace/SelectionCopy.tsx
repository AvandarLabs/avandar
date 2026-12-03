import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RejectCheckedLabel } from "./RejectCheckedLabel";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ResolvedVideoSemantic } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./RejectAndReplace.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; isReplacement: boolean };

type SelectionLabelEntry = {
  slotId: string;
  text: string;
  color: string;
  opacity: number;
};

function _getLabelsFromSelection({
  frame,
  input,
  isReplacement,
  motion,
  color,
}: Readonly<
  Props & { motion: VideoMotion; color: ResolvedVideoSemantic["color"] }
>): SelectionLabelEntry[] {
  const option = isReplacement ? input.replacement : input.rejected;
  const optionKey = isReplacement ? "replacement" : "rejected";
  const decisionKey = isReplacement ? "selected" : "rejected";
  const rationale = motion.reveal(frame, isReplacement ? 108 : 60);
  return [
    {
      slotId: `decisionLabels.${decisionKey}`,
      text: input.decisionLabels[decisionKey],
      color: color.textMuted,
      opacity: isReplacement
        ? rationale
        : motion.ramp(frame, 48, motion.scale(30), motion.travel.easing),
    },
    {
      slotId: `${optionKey}.label`,
      text: option.label,
      color: color.text,
      opacity: 1,
    },
    {
      slotId: `${optionKey}.reason`,
      text: option.reason,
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
      {labels.map((label) => {
        return (
          <g key={label.slotId} opacity={label.opacity} aria-label={label.text}>
            <RejectCheckedLabel
              slotId={label.slotId}
              localX={0}
              color={label.color}
            />
          </g>
        );
      })}
    </g>
  );
}
