import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LunchCheckedLabel } from "./LunchCheckedLabel";
import { LunchLegend } from "./LunchLegend";
import { LunchTally } from "./LunchTally";
import type { Input } from "./SchoolLunchTrayComposition.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string; frame: number };
/** The named plan legend remains visible when direct compartment names hide. */
export function LunchLabels({
  input,
  accent,
  frame,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const complete = input.trays.filter((tray) => {
    return tray.componentIds.length === input.plannedComponents.length;
  }).length;
  return (
    <g>
      <LunchCheckedLabel slotId="labels.plan" />
      <LunchLegend input={input} accent={accent} />
      <LunchTally input={input} frame={frame} complete={complete} />
      <LunchCheckedLabel slotId="caption" color={tokens.color.textMuted} />
    </g>
  );
}
