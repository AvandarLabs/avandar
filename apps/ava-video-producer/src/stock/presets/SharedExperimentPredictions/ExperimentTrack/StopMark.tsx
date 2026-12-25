import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EXPERIMENT_PLACES } from "../experimentPlaces.constants";
import type { ReactNode } from "react";

type Props = { distance: number; x: number };

const { ruler } = EXPERIMENT_PLACES;
/** Under the marks of the predictions on the ruler. */
const DIAMOND = { y: ruler.y + 18, half: 6 };
const LEADER = { top: DIAMOND.y + DIAMOND.half, bottom: ruler.y + 80 };

/** The diamond where the ball stopped, and the line down to its distance. */
export function StopMark({ distance, x }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { y, half } = DIAMOND;
  const line = {
    profile: sketch.shape,
    stroke: color.highlight,
    strokeWidth: useCappedStroke("hairline"),
  };
  return (
    <>
      <g data-observation-distance={distance}>
        <SteadyShape
          {...line}
          shape={{
            kind: "path",
            d: `M${x} ${y - half} l${half} ${half} l${-half} ${half} l${-half} ${-half} Z`,
          }}
          fill={color.highlight}
        />
      </g>
      <g data-observation-leader={distance}>
        <SteadyShape
          {...line}
          shape={{ kind: "path", d: `M${x} ${LEADER.top} V${LEADER.bottom}` }}
        />
      </g>
    </>
  );
}
