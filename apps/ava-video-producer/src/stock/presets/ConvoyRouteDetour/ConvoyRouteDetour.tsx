import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConvoyCopy } from "./ConvoyCopy";
import { ConvoyMap } from "./ConvoyMap/ConvoyMap";
import { ConvoyVehicle } from "./ConvoyVehicle";
import { getConvoyJourneyFromInputAndFrame } from "./getConvoyJourneyFromInputAndFrame";
import { getConvoyRouteDetourTextSlots } from "./getConvoyRouteDetourTextSlots/getConvoyRouteDetourTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ConvoyRouteDetour.schema";
import type { ReactNode } from "react";

/** Complete authored input and shared frame parameters. */
export type Props = GraphicProps & { input: Input };

/** A braking vehicle reverses safely, then follows the authored alternative. */
export function ConvoyRouteDetour({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getConvoyRouteDetourTextSlots({ input, theme });
  const journey = getConvoyJourneyFromInputAndFrame({ motion, frame, input });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <ConvoyCopy input={input} accent={accent} />
        <ConvoyMap input={input} frame={frame} accent={accent} />
        <ConvoyVehicle {...journey} vehicle={input.vehicle} accent={accent} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
