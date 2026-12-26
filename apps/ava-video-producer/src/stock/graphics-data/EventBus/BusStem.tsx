import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DirectionMark } from "./DirectionMark";
import { useBusEntrance } from "./useBusEntrance";
import { useBusLines } from "./useBusLines";
import type { BusEndpointPlace } from "./EventBus.types";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  place: BusEndpointPlace;
  /** How strongly the direction mark stands out, from 0 to 1. */
  emphasis: number;
};

/**
 * The connection of one card to the bus with the mark that tells its direction.
 * It appears whole, so it never hangs short of the bus.
 */
export function BusStem({
  frame,
  place,
  emphasis,
}: Readonly<Props>): ReactNode {
  const { color, alpha, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { lineWidth, stems } = useBusLines();
  const { opacity } = useBusEntrance({
    frame,
    endpoint: { ...place, part: "stem" },
  });
  const { top, bottom } = stems[place.side];
  return (
    <g opacity={opacity} data-bus-stem={`${place.side}.${place.index}`}>
      <SteadyShape
        shape={{ kind: "path", d: `M${place.centerX} ${top} V${bottom}` }}
        profile={sketch.shape}
        stroke={color.inactive}
        strokeOpacity={alpha.guide}
        strokeWidth={lineWidth}
      />
      <DirectionMark place={place} emphasis={emphasis} />
    </g>
  );
}
