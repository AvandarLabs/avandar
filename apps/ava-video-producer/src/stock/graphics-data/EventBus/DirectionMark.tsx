import { Motion } from "../../../motion";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useBusLines } from "./useBusLines";
import type { BusEndpointPlace } from "./EventBus.types";
import type { ReactNode } from "react";

type Props = Readonly<{ place: BusEndpointPlace; emphasis: number }>;

/** Half the width and half the height of one chevron. */
const HALF_WIDTH = 9;
const HALF_HEIGHT = 5;
/** Distance of each chevron from the middle of its stem. */
const CHEVRONS = { producers: [0], subscribers: [-7, 7] } as const;
/** How much wider an emphasized mark is drawn. */
const EMPHASIZED_WIDTH = 1.5;

/**
 * The chevrons on a stem. One points into the bus and two point out of it, so
 * the direction reads without color, motion or a key.
 */
export function DirectionMark({ place, emphasis }: Props): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { lineWidth, stems } = useBusLines();
  const { top, bottom } = stems[place.side];
  const { centerX, side } = place;
  return (
    <g
      opacity={Motion.mix({
        t: emphasis,
        // Strong enough to read at rest, with or without packets.
        from: atomic.opacity["60"],
        to: 1,
      })}
      data-bus-direction={side === "producers" ? "in" : "out"}
    >
      {CHEVRONS[side].map((offset) => {
        const tip = (top + bottom) / 2 + offset + HALF_HEIGHT;
        const tail = tip - 2 * HALF_HEIGHT;
        return (
          <SteadyShape
            key={offset}
            shape={{
              kind: "path",
              d:
                `M${centerX - HALF_WIDTH} ${tail} L${centerX} ${tip} ` +
                `L${centerX + HALF_WIDTH} ${tail}`,
            }}
            profile={sketch.shape}
            stroke={side === "producers" ? color.accentAlt : color.highlight}
            strokeWidth={Motion.mix({
              t: emphasis,
              from: lineWidth,
              to: lineWidth * EMPHASIZED_WIDTH,
            })}
          />
        );
      })}
    </g>
  );
}
