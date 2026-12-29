import { CargoParcelLabels } from "./CargoParcelLabels/CargoParcelLabels";
import { useParcelLegend } from "./CargoParcelLabels/useParcelLegend";
import { HandoffLabels } from "./CargoText/HandoffLabels";
import { ReceivingLabel } from "./CargoText/ReceivingLabel";
import { ScenarioCaption } from "./CargoText/ScenarioCaption";
import type { Input } from "./AidCargoModeHandoff.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  /** The middle of each carrier's deck. */
  carriers: readonly number[];
  accent: string;
};

/**
 * Every word of a cargo handoff. A carrier takes its label along, and the
 * other ones stay where they are.
 */
export function CargoLabels({
  input,
  carriers,
  accent,
}: Readonly<Props>): ReactNode {
  const legend = useParcelLegend(input);
  return (
    <g>
      <ScenarioCaption text={input.scenarioCaption} />
      <ReceivingLabel text={input.receivingLabel} />
      <HandoffLabels
        carriers={input.carriers}
        xs={carriers}
        bottom={legend.top}
      />
      <CargoParcelLabels legend={legend} accent={accent} />
    </g>
  );
}
