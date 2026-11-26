import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getComponentMaterialReturnTextSlots } from "./getComponentMaterialReturnTextSlots/getComponentMaterialReturnTextSlots";
import { getMaterialBalanceFromInput } from "./getMaterialBalanceFromInput";
import { MaterialBoundary } from "./MaterialBoundary/MaterialBoundary";
import { MaterialLegend } from "./MaterialLegend";
import { MaterialOperator } from "./MaterialOperator";
import { MaterialParts } from "./MaterialParts/MaterialParts";
import { MaterialQuantities } from "./MaterialQuantities";
import { SceneLabel } from "./SceneLabel";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { ReactNode } from "react";
/** Explicit content joins the shared stock frame contract. */
export type Props = GraphicProps & { input: Input };
/**
 * Identifiable parts follow declared routes and replacements join the output.
 */
export function ComponentMaterialReturn({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getComponentMaterialReturnTextSlots({ input, theme });
  const { assembled } = getMaterialBalanceFromInput(input);
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <SceneLabel slotId="decision.actorLabel" />
        <SceneLabel slotId="decision.actionLabel" />
        <MaterialBoundary input={input} frame={frame} assembled={assembled} />
        <MaterialParts input={input} frame={frame} />
        <MaterialOperator input={input} frame={frame} accent={accent} />
        <MaterialLegend input={input} />
        <MaterialQuantities frame={frame} />
        <g data-assembled="quantity" data-quantity={assembled}>
          {input.showMassEquation ? (
            <SceneLabel slotId="massEquation" />
          ) : undefined}
        </g>
        <SceneLabel slotId="copy.disclaimer" />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
