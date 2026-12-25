import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LUNCH_PLACES } from "../lunchPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  componentId: string;
  /** How far above the slot's place for food the spoon is. */
  rise: number;
  opacity: number;
};

/** The bowl is under the food and the handle beside it. */
const BOWL = "M-13 5 C-9 13 9 13 13 5";
const HANDLE = "M-13 5 L-17 -14";
const { well } = LUNCH_PLACES;

/** The spoon that brings food and goes back the way it came. */
export function ServingSpoon({
  componentId,
  rise,
  opacity,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("default"), 3);
  return (
    <g
      data-serving-utensil={componentId}
      transform={`translate(${well.x} ${well.y - rise})`}
      opacity={opacity}
    >
      {[BOWL, HANDLE].map((d) => {
        return (
          <SteadyShape
            key={d}
            shape={{ kind: "path", d }}
            profile={sketch.shape}
            stroke={color.text}
            strokeWidth={strokeWidth}
          />
        );
      })}
    </g>
  );
}
