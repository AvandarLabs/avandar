import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AREA_CUES } from "../areaCues.constants";
import { getCircleEdge } from "./getCircleEdge";
import type { SectorProps } from "./SiteSectors";
import type { ReactNode } from "react";

/** The lines between the parts, which go as the parts become one disc. */
export function SectorDividers({
  owner,
  paint,
  frame,
  progress,
  disc: _disc,
  ...circle
}: Readonly<SectorProps>): ReactNode {
  const { exit } = GraphicThemeHooks.useGraphicMotion();
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { discs, values } = AREA_CUES;
  const gone = getSteadyProgress({
    frame,
    from: discs,
    to: Math.min(discs + exit.duration, values),
    easing: exit.easing,
  });
  const numUnits = progress.length;
  // Each line comes with the later one of the two parts beside it.
  return progress.map((share, unit) => {
    const strength = Math.min(share, 1 - gone);
    return strength <= 0 || numUnits === 1 ? null : (
      <g key={unit} data-divider={owner} opacity={strength}>
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${circle.x} ${circle.y} L${getCircleEdge({ circle, share: unit / numUnits })}`,
          }}
          profile={sketch.shape}
          stroke={paint.divider}
          strokeWidth={paint.outlineWidth}
        />
      </g>
    );
  });
}
