import { Motion } from "../../../../motion";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DECISION_GEOMETRY } from "../decisionGeometry";
import { getDecisionCardFit } from "../decisionTextFitHelpers";
import { ForkLabel } from "../ForkLabel/ForkLabel";
import { OutcomeCard } from "./OutcomeCard";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { Props as BranchProps } from "../DecisionBranch";
import type { ReactNode } from "react";

type Props = Pick<
  BranchProps,
  "branch" | "x" | "frame" | "accent" | "isSelected" | "showUnchosenOutcomes"
> & { index?: number };
type RevealOptions = {
  frame: number;
  at: number;
  dur: number;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};

type OutcomeFitOptions = {
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>;
  index: number | undefined;
  x: number;
  isSelected: boolean;
};

const SELECTION_CUE = 46;
const HOLD_CUE = 114;
function _getReveal({
  frame,
  at,
  dur,
  motion,
}: Readonly<RevealOptions>): number {
  return Motion.ramp({ frame, at, dur, easing: motion.reveal.easing });
}

/** The outcome card's text bounds, when the branch has a known position. */
function _getOutcomeFit({
  theme,
  index,
  x,
  isSelected,
}: Readonly<OutcomeFitOptions>): TextFitHint | undefined {
  return index === undefined
    ? undefined
    : getDecisionCardFit({ theme, index, x, isSelected, kind: "outcome" });
}

/**
 * The chosen outcome opens into the hold while alternatives may stay subdued.
 */
export function DecisionOutcome({
  branch,
  index,
  x,
  frame,
  accent,
  isSelected,
  showUnchosenOutcomes,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const selected = isSelected
    ? _getReveal({ frame, at: SELECTION_CUE, dur: motion.sheet, motion })
    : 0;
  const opacity = isSelected
    ? _getReveal({ frame, at: HOLD_CUE, dur: motion.chip, motion })
    : 1;
  if (!isSelected && !showUnchosenOutcomes) {
    return null;
  }
  return (
    <g opacity={opacity}>
      <OutcomeCard x={x} fill={color.surface} stroke={color.line} />
      <OutcomeCard x={x} fill="none" stroke={accent} strokeOpacity={selected} />
      <ForkLabel
        slotId={index === undefined ? undefined : `branches.${index}.outcome`}
        fit={_getOutcomeFit({ theme, index, x, isSelected })}
        text={branch.outcome}
        x={x}
        y={DECISION_GEOMETRY.outcome.baseline}
        width={DECISION_GEOMETRY.outcome.wrapWidth}
      />
    </g>
  );
}
