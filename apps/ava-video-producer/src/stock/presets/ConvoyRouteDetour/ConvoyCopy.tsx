import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConvoyCaptionSlots } from "./ConvoyCaptionSlots/ConvoyCaptionSlots";
import { ConvoyOrdinal } from "./ConvoyOrdinal";
import { ConvoyRouteLabels } from "./ConvoyRouteLabels/ConvoyRouteLabels";
import { CONVOY_ROOMS, useConvoyTypes } from "./useConvoyTypes";
import type { Input } from "./ConvoyRouteDetour.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };

const LOCATIONS = ["depot", "junction", "destination"] as const;

/** Fixed label rails stay outside the complete authored road region. */
export function ConvoyCopy({ input, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const types = useConvoyTypes(input);
  return (
    <g>
      <ConvoyCaptionSlots {...{ input, types }} />
      {LOCATIONS.map((location, index) => {
        return (
          <ConvoyOrdinal
            key={location}
            slotId={`locationOrdinals.${index}`}
            fieldPath={["locations"]}
            x={40 + index * 300}
            // On the line of the name beside it.
            y={CONVOY_ROOMS.rail.y + types.rail.drop}
            ordinal={index + 1}
          />
        );
      })}
      <ConvoyRouteLabels {...{ input, accent, tokens }} type={types.key} />
    </g>
  );
}
