import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AQUIFER_PLACES } from "../aquiferPlaces.constants";
import type { ReactNode } from "react";

const { readouts, tank } = AQUIFER_PLACES;
/** It ends here, so that the pointer to the end level does not cross it. */
const RIGHT = readouts.final.pointerX - 14;

/** The level at the start, which stays in the tank to compare with. */
export function StartLine({ y }: Readonly<{ y: number }>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { alpha, sketch, text } = GraphicThemeHooks.useGraphicTokens();
  return (
    <SteadyShape
      data-start-line
      shape={{ kind: "path", d: `M${tank.left} ${y} H${RIGHT}` }}
      profile={sketch.shape}
      stroke={text.graphic.data.color}
      strokeOpacity={alpha.guide}
      strokeWidth={useCappedStroke("hairline")}
      strokeDasharray={atomic.dash.long.join(" ")}
    />
  );
}
