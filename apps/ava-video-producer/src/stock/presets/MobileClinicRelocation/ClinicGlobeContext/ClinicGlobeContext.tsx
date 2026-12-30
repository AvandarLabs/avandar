import { GlobeProjection } from "../../../geography/GlobeProjection/GlobeProjection";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useClinicLine } from "../useClinicLine";
import type { ReactNode } from "react";

type Props = { opacity: number };

const RADIUS = 44;

/** A globe under the map, for context until the clinic sets out. */
export function ClinicGlobeContext({ opacity }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-globe="context" transform="translate(265 450)" opacity={opacity}>
      <SteadyShape
        shape={{ kind: "circle", cx: 0, cy: 0, r: RADIUS }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeWidth={useClinicLine("globe")}
      />
      <path
        d={GlobeProjection.getLandPathFromView({
          centerLongitude: 20,
          centerLatitude: 0,
          radius: RADIUS,
        })}
        fill={tokens.color.inactive}
      />
    </g>
  );
}
