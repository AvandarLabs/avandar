import { Motion } from "../../../../motion";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConvoyLandmarks } from "../ConvoyLandmarks/ConvoyLandmarks";
import { getConvoyRouteFromRole } from "../getConvoyRouteFromRole";
import { useConvoyStrokes } from "../useConvoyStrokes";
import { ConvoyRoute } from "./ConvoyRoute";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ConvoyJourney } from "../getConvoyJourneyFromInputAndFrame";
import type { ReactNode } from "react";

/** The most of its strength the alternate has before it is taken. */
const QUIET_SHARE = 1 / 3;

type Props = {
  input: Input;
  accent: string;
  journey: Pick<ConvoyJourney, "alternate" | "gate">;
};

/**
 * Both authored roads with their places. The alternate one is quiet until the
 * vehicle decides for it, and the closure stays whatever happens after.
 */
export function ConvoyMap({
  input,
  accent,
  journey: { alternate, gate },
}: Readonly<Props>): ReactNode {
  const { color, alpha } = GraphicThemeHooks.useGraphicTokens();
  const strokes = useConvoyStrokes();
  return (
    <g>
      <ConvoyRoute
        route={getConvoyRouteFromRole({ input, role: "blocked" })}
        stroke={color.inactive}
        strokeWidth={strokes.original}
      />
      <ConvoyRoute
        route={getConvoyRouteFromRole({ input, role: "detour" })}
        stroke={accent}
        strokeWidth={Motion.mix({
          t: alternate,
          from: strokes.quietAlternate,
          to: strokes.alternate,
        })}
        strokeOpacity={Motion.mix({
          t: alternate,
          from: Math.min(alpha.ghost, QUIET_SHARE),
          to: 1,
        })}
      />
      <ConvoyLandmarks {...{ input, gate, accent }} />
    </g>
  );
}
