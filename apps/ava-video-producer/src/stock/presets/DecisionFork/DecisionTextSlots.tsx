import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DecisionTextSlotsContext } from "./DecisionTextSlotsContext";
import { getDecisionTextSlots } from "./getDecisionTextSlots";
import type { Input } from "./DecisionFork.schema";
import type { ReactNode } from "react";

type Props = { input: Input; children: ReactNode };

/** Supplies DecisionFork's intrinsic slots without adding painted markup. */
export function DecisionTextSlots({
  input,
  children,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getDecisionTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <DecisionTextSlotsContext.Provider value={slots}>
      {children}
    </DecisionTextSlotsContext.Provider>
  );
}
