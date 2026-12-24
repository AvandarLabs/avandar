import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConvoyCopy } from "./ConvoyCopy";
import { ConvoyMap } from "./ConvoyMap/ConvoyMap";
import { ConvoyVehicle } from "./ConvoyVehicle";
import { getConvoyJourneyFromInputAndFrame } from "./getConvoyJourneyFromInputAndFrame";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ConvoyRouteDetour.schema";
import type { ReactNode } from "react";

/** Complete authored input and shared frame parameters. */
export type Props = GraphicProps & { input: Input };

/** The setting is complete before the vehicle leaves. */
const OPENING = { before: 11, end: 27 };

/**
 * A vehicle stops before a closure, decides at the junction and arrives by
 * the authored alternative.
 */
export function ConvoyRouteDetour({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const journey = getConvoyJourneyFromInputAndFrame({ motion, frame, input });
  return (
    <g
      opacity={getSteadyProgress({
        frame,
        from: OPENING.before,
        to: Math.min(OPENING.before + motion.hero, OPENING.end),
        easing: motion.reveal.easing,
      })}
    >
      <ConvoyCopy input={input} accent={accent} />
      <ConvoyMap input={input} accent={accent} journey={journey} />
      <ConvoyVehicle
        journey={journey}
        vehicle={input.vehicle}
        accent={accent}
      />
    </g>
  );
}
