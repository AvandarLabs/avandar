import { Arrive } from "../../../graphics-common/Arrive/Arrive";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getForwardProgress } from "../DecisionRoute/getForwardProgress";
import { OutcomeCard } from "./OutcomeCard";
import { OutcomeLabel } from "./OutcomeLabel";
import type { Props as BranchProps } from "../DecisionBranch";
import type { ReactNode } from "react";

type Props = Pick<
  BranchProps,
  | "branch"
  | "x"
  | "frame"
  | "accent"
  | "index"
  | "isSelected"
  | "showUnchosenOutcomes"
>;

const CONTACT_FRAME = 112;
const DISCLOSURE_FRAME = 113;
const ACCENT_TO = 119;

function _getAccentProgress({
  frame,
  isSelected,
  easing,
}: Readonly<{
  frame: number;
  isSelected: boolean;
  easing: (progress: number) => number;
}>): number {
  return isSelected
    ? getForwardProgress({ frame, from: CONTACT_FRAME, to: ACCENT_TO, easing })
    : 0;
}

/**
 * Every outcome stands as an equal outline from the setup. Only the
 * chosen card accents on disclosure; in hidden mode it alone mounts then,
 * while unchosen cards mute their shapes and keep readable words.
 */
export function DecisionOutcome({
  branch,
  x,
  frame,
  accent,
  index,
  isSelected,
  showUnchosenOutcomes,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  if (!isSelected && !showUnchosenOutcomes) {
    return null;
  }
  if (isSelected && !showUnchosenOutcomes && frame < DISCLOSURE_FRAME) {
    return null;
  }
  const accentProgress = _getAccentProgress({
    frame,
    isSelected,
    easing: motion.reveal.easing,
  });
  const isMuted = !isSelected && frame >= DISCLOSURE_FRAME;
  const opacity = isSelected && !showUnchosenOutcomes ? accentProgress : 1;
  return (
    <Arrive frame={frame} at={20} index={index}>
      <g opacity={opacity}>
        <OutcomeCard
          x={x}
          fill={color.surface}
          stroke={isMuted ? color.inactive : color.line}
        />
        <OutcomeCard
          x={x}
          fill="none"
          stroke={accent}
          strokeOpacity={accentProgress}
        />
        <OutcomeLabel {...{ branch, x, index }} />
      </g>
    </Arrive>
  );
}
