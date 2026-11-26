import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ExperimentCheckedLabel } from "./ExperimentCheckedLabel";
import type { Input } from "./SharedExperimentPredictions.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/**
 * Authored labels occupy fixed slots with complete text at every accepted
 * bound.
 */
export function ExperimentLabels({ frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <ExperimentCheckedLabel slotId="labels.experiment" />
      <ExperimentCheckedLabel slotId="labels.prediction" />
      <ExperimentCheckedLabel slotId="caption" color={tokens.color.inactive} />
      {frame >= 108 ? (
        <>
          <ExperimentCheckedLabel slotId="labels.observation" />
          <ExperimentCheckedLabel slotId="observation.value" />
        </>
      ) : null}
    </g>
  );
}
