import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  GATE_FROM,
  GATE_TO,
  getCueFadeProgress,
} from "../DecisionFork.constants";
import { DecisionConditionArrive } from "./DecisionConditionArrive";
import type { Props as BranchProps } from "../DecisionBranch";
import type { ReactNode } from "react";

type Props = Pick<
  BranchProps,
  "branch" | "x" | "frame" | "index" | "accent" | "isSelected"
>;

/**
 * Branch conditions remain readable while the selected condition gains
 * focus as its gate opens.
 */
export function DecisionCondition({
  branch,
  x,
  frame,
  index,
  accent,
  isSelected,
}: Readonly<Props>): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "DecisionFork",
    props: {},
  });
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const selected = isSelected
    ? getCueFadeProgress({
        frame,
        from: GATE_FROM,
        duration: motion.sheet,
        finishBy: GATE_TO,
        easing: motion.reveal.easing,
      })
    : 0;
  return (
    <DecisionConditionArrive
      branch={branch}
      x={x}
      frame={frame}
      index={index}
      accent={accent}
      style={style}
      color={color}
      scales={scales}
      selected={selected}
    />
  );
}
