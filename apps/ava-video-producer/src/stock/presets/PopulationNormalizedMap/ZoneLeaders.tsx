import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getZoneRowsFromInput } from "./zoneRowPlaces";
import type { Input } from "./PopulationNormalizedMap.schema";
import type { ReactNode } from "react";

/** The right edge of the map's card, where a leader comes out of it. */
const CARD_EDGE = 570;
const ROW_EDGE = 590;

/** A thin line from the first corner of each zone to under its name. */
export function ZoneLeaders({ input }: Readonly<{ input: Input }>): ReactNode {
  const { alpha, color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const line = { profile: sketch.shape, strokeWidth };
  const cardInk = useCardInk("surface") ?? color.text;
  return (
    <g opacity={alpha.guide}>
      {getZoneRowsFromInput(input).map(({ zone, y }) => {
        const [[column, row]] = zone.polygon;
        const [x, top] = [55 + column * 5, 180 + row * 2.5];
        const lineY = y + 8;
        const edgeY = top + ((lineY - top) * (CARD_EDGE - x)) / (ROW_EDGE - x);
        const inside = `M${x} ${top} L${CARD_EDGE} ${edgeY}`;
        const outside = `M${CARD_EDGE} ${edgeY} L${ROW_EDGE} ${lineY} L627 ${lineY}`;
        return (
          <g key={zone.id} data-denominator-connector={zone.id}>
            <SteadyShape
              {...line}
              shape={{ kind: "path", d: inside }}
              stroke={cardInk}
            />
            <SteadyShape
              {...line}
              shape={{ kind: "path", d: outside }}
              stroke={color.text}
            />
          </g>
        );
      })}
    </g>
  );
}
