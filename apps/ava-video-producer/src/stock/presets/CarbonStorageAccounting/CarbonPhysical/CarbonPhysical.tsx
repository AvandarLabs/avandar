import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARBON_CUES } from "../carbonCues.constants";
import { getCarbonAmountsFromInput } from "../getCarbonAmountsFromInput";
import { CarbonOperator } from "./CarbonOperator";
import { CarbonPhysicalAmounts } from "./CarbonPhysicalAmounts";
import { CarbonPlant } from "./CarbonPlant";
import { CarbonRibbons } from "./CarbonRibbons";
import { CarbonStorageVessel } from "./CarbonStorageVessel";
import { CarbonValve } from "./CarbonValve";
import type { Input } from "../CarbonStorageAccounting.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** The plant: what is captured, what gets out again and what is stored. */
export function CarbonPhysical({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  const { flow, arrived, filled } = CARBON_CUES;
  const [transfer, fill] = [
    { from: flow - 0.25, to: arrived },
    { from: arrived, to: filled },
  ].map((span) => {
    return getSteadyProgress({ frame, easing, ...span });
  });
  const { captured, retained } = getCarbonAmountsFromInput(input);
  return (
    <g data-retained={retained}>
      <CarbonPlant accent={accent} />
      <CarbonStorageVessel
        accent={accent}
        view={input.view}
        level={fill * (retained / captured)}
      />
      <CarbonRibbons {...{ input, accent, transfer }} />
      <CarbonValve frame={frame} />
      <CarbonOperator frame={frame} />
      <CarbonPhysicalAmounts {...{ input, frame }} />
    </g>
  );
}
