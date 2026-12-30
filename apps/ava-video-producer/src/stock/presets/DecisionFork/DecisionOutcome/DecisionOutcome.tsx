import { Arrive } from "../../../graphics-common/Arrive/Arrive";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  ARRIVE_CUE,
  CONTACT_FRAME,
  DISCLOSURE_FRAME,
  HOLD_FROM,
  getCueFadeProgress,
} from "../DecisionFork.constants";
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

type GraphicMotion = ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;

function _getAccentProgress({
  frame,
  isSelected,
  motion,
}: Readonly<{
  frame: number;
  isSelected: boolean;
  motion: GraphicMotion;
}>): number {
  return isSelected
    ? getCueFadeProgress({
        frame,
        from: CONTACT_FRAME,
        duration: motion.sheet,
        finishBy: HOLD_FROM,
        easing: motion.reveal.easing,
      })
    : 0;
}

/**
 * Every outcome stands as an equal outline from the setup. Only the
 * chosen card accents on disclosure; in hidden mode it alone mounts then.
 * An unchosen card steps its shape back from the line color at the dimmed
 * alpha, which lowers its contrast in every theme, while its words keep
 * their full-strength paint.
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
  const { color, alpha } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  if (!isSelected && !showUnchosenOutcomes) {
    return null;
  }
  if (isSelected && !showUnchosenOutcomes && frame < DISCLOSURE_FRAME) {
    return null;
  }
  const accentProgress = _getAccentProgress({ frame, isSelected, motion });
  const shapeOpacity =
    !isSelected && frame >= DISCLOSURE_FRAME ? alpha.dimmed : undefined;
  const opacity = isSelected && !showUnchosenOutcomes ? accentProgress : 1;
  return (
    <Arrive frame={frame} at={ARRIVE_CUE} index={index}>
      <g opacity={opacity}>
        <OutcomeCard
          x={x}
          fill={color.surface}
          fillOpacity={shapeOpacity}
          stroke={color.line}
          strokeOpacity={shapeOpacity}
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
