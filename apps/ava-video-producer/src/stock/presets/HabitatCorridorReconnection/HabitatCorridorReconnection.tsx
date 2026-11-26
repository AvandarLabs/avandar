import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CorridorDecision } from "./CorridorDecision/CorridorDecision";
import { getHabitatCorridorReconnectionTextSlots } from "./getHabitatCorridorReconnectionTextSlots/getHabitatCorridorReconnectionTextSlots";
import { HabitatCaptions } from "./HabitatCaptions";
import { HabitatLandBalance } from "./HabitatLandBalance";
import { HabitatPlan } from "./HabitatPlan";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./HabitatCorridorReconnection.schema";
import type { ReactNode } from "react";

/** Inputs for HabitatCorridorReconnection. */
type Props = GraphicProps & { input: Input };

/**
 * A supplied footprint reconnects two patches without adding land or claiming
 * species use.
 */
export function HabitatCorridorReconnection({
  frame,
  accent,
  background,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getHabitatCorridorReconnectionTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <HabitatCaptions input={input} />
        <CorridorDecision frame={frame} input={input} />
        <HabitatPlan
          frame={frame}
          accent={accent}
          background={background}
          input={input}
        />
        <HabitatLandBalance frame={frame} accent={accent} input={input} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
