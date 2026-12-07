import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ForkLabel } from "../ForkLabel/ForkLabel";
import { OUTCOME_CARD } from "./OutcomeCard";
import type { Props as BranchProps } from "../DecisionBranch";
import type { ReactNode } from "react";

type Props = Pick<BranchProps, "branch" | "x" | "index">;

/** The chosen branch's outcome text, fitted inside its outcome card. */
export function OutcomeLabel({ branch, x, index }: Readonly<Props>): ReactNode {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const style = GraphicThemeHooks.useGraphicProps({
    name: "DecisionFork",
    props: {},
  });
  const inset = scales.stroke(style.outcomeStrokeWidth) / 2;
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
          x: x - OUTCOME_CARD.width / 2 + inset,
          y: OUTCOME_CARD.y + inset,
          width: OUTCOME_CARD.width - 2 * inset,
          height: OUTCOME_CARD.height - 2 * inset,
        },
      }}
    />
  );
}
