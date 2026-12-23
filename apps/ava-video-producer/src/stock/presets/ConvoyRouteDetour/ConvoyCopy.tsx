import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConvoyCaptionSlots } from "./ConvoyCaptionSlots/ConvoyCaptionSlots";
import { ConvoyOrdinal } from "./ConvoyOrdinal";
import { ConvoyRouteLabels } from "./ConvoyRouteLabels/ConvoyRouteLabels";
import type { Input } from "./ConvoyRouteDetour.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };

const LOCATIONS = ["depot", "destination", "junction"] as const;

/** Fixed label rails stay outside the complete authored road region. */
export function ConvoyCopy({ input, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <ConvoyCaptionSlots input={input} />
      {LOCATIONS.map((location, index) => {
        return (
          <ConvoyOrdinal
            key={location}
            slotId={`locationOrdinals.${index}`}
            fieldPath={["locations"]}
            x={40 + index * 300}
            y={95}
            ordinal={index + 1}
          />
        );
      })}
      <ConvoyRouteLabels {...{ input, accent, tokens }} />
    </g>
  );
}
