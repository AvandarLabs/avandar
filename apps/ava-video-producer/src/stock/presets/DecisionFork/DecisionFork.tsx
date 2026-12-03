import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DecisionBranches } from "./DecisionBranches";
import { DECISION_GEOMETRY, getDecisionBranchX } from "./decisionGeometry";
import { DecisionSecondary } from "./DecisionSecondary";
import { DecisionTextSlots } from "./DecisionTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { DecisionForkInput } from "./DecisionFork.schema";
import type { ReactNode } from "react";

/** Frame-controlled authored choice preserves the established input type. */
export type Props = GraphicProps & {
  input: DecisionForkInput;
};

/**
 * A bounded authored decision shows conditions, closed gates and one outcome.
 */
export function DecisionFork({ frame, accent, input }: Props): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const branchSpacing = DECISION_GEOMETRY.branchWidth / input.branches.length;
  const selectedIndex = input.branches.findIndex(
    propEq("id", input.selectedBranchId),
  );
  const selectedX = getDecisionBranchX(selectedIndex, input.branches.length);
  return (
    <DecisionTextSlots input={input}>
      <g>
        <DecisionBranches
          frame={frame}
          accent={accent}
          input={input}
          branchSpacing={branchSpacing}
          selectedX={selectedX}
        />
        <g
          opacity={Motion.ramp({
            frame,
            at: 120,
            dur: motion.chip,
            easing: motion.reveal.easing,
          })}
        >
          <DecisionSecondary
            field="selectionLabel"
            text={input.selectionLabel}
          />
        </g>
      </g>
    </DecisionTextSlots>
  );
}
