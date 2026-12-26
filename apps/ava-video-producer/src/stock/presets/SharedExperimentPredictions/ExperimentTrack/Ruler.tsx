import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRampFootX } from "../ballPlaceHelpers";
import { EXPERIMENT_PLACES } from "../experimentPlaces.constants";
import type { ReactNode } from "react";

const { ramp, ruler } = EXPERIMENT_PLACES;

/** The ramp, and the ruler with a mark at both ends. */
export function Ruler({ maximum }: Readonly<{ maximum: number }>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent: color.highlight, on: "ground" });
  const strokeWidth = useCappedStroke("default");
  const line = { profile: sketch.shape, stroke: quiet, strokeWidth };
  const right = ruler.x + ruler.width;
  const foot = getRampFootX(strokeWidth);
  return (
    <>
      <SteadyShape
        {...line}
        shape={{
          kind: "path",
          d: `M${ramp.x} ${ramp.y} L${foot} ${ruler.y}`,
        }}
      />
      <g data-ruler={maximum}>
        <SteadyShape
          {...line}
          shape={{ kind: "path", d: `M${foot} ${ruler.y} H${right}` }}
        />
      </g>
      <SteadyShape
        {...line}
        shape={{
          kind: "path",
          d: [ruler.x, right]
            .map((x) => {
              return `M${x} ${ruler.y} V${ruler.y + ruler.tick}`;
            })
            .join(" "),
        }}
      />
    </>
  );
}
