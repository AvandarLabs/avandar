import { Arrive } from "../../graphics-common/Arrive/Arrive";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DECISION_GEOMETRY } from "./decisionGeometry";
import { DecisionSecondary } from "./DecisionSecondary";
import { getDecisionPromptFit } from "./decisionTextFitHelpers";
import { ForkLabel } from "./ForkLabel/ForkLabel";
import type { DecisionForkInput } from "./DecisionFork.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: DecisionForkInput };
/** The authored question and scenario establish the single decision. */
export function DecisionHeading({ frame, input }: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  return (
    <Arrive frame={frame}>
      <ForkLabel
        slotId="prompt"
        fit={getDecisionPromptFit(theme)}
        role="question"
        text={input.prompt}
        x={DECISION_GEOMETRY.prompt.x}
        y={DECISION_GEOMETRY.prompt.y}
        width={DECISION_GEOMETRY.prompt.width}
      />
      <DecisionSecondary field="scenarioLabel" text={input.scenarioLabel} />
    </Arrive>
  );
}
