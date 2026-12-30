import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ForkLabel } from "../ForkLabel/ForkLabel";
import { OUTCOME_CARD } from "./OutcomeCard";
import type { Props as BranchProps } from "../DecisionBranch";
import type { ReactNode } from "react";

/** Measures the outcome within its own painted card. */
export function OutcomeLabel({
  branch,
  x,
  index,
}: Readonly<Pick<BranchProps, "branch" | "x" | "index">>): ReactNode {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const style = GraphicThemeHooks.useGraphicProps({
    name: "DecisionFork",
    props: {},
  });
  const inset = scales.stroke(style.outcomeStrokeWidth) / 2;
  const left = x - OUTCOME_CARD.width / 2;
  return (
    <ForkLabel
      text={branch.outcome}
      x={x}
      y={449}
      width={184}
      fit={{
        slotId: `branches.${index}.outcome`,
        fieldPath: ["branches", index, "outcome"],
        bounds: {
          x: left + inset,
          y: OUTCOME_CARD.y + inset,
          width: OUTCOME_CARD.width - 2 * inset,
          height: OUTCOME_CARD.height - 2 * inset,
        },
        container: {
          left,
          top: OUTCOME_CARD.y,
          width: OUTCOME_CARD.width,
          height: OUTCOME_CARD.height,
          radius: scales.corner(style.outcomeRadius),
          stroke: inset,
        },
      }}
    />
  );
}
