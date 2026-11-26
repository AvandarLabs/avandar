import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getTravelTimeNetworkFrontierTextSlots } from "./getTravelTimeNetworkFrontierTextSlots/getTravelTimeNetworkFrontierTextSlots";
import { NetworkCosts } from "./NetworkCosts";
import { NetworkDestinations } from "./NetworkDestinations/NetworkDestinations";
import { NetworkRoads } from "./NetworkRoads";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./TravelTimeNetworkFrontier.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

const HEADER_SLOT_IDS = ["modeLabel", "budgetMinutes"] as const;

/** Weighted schematic network reachability, independent of visual distance. */
export function TravelTimeNetworkFrontier({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getTravelTimeNetworkFrontierTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <NetworkRoads input={input} frame={frame} accent={accent} />
        <NetworkDestinations input={input} frame={frame} accent={accent} />
        <NetworkCosts input={input} frame={frame} />
        <CheckedLabels slots={slots} ids={HEADER_SLOT_IDS} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
