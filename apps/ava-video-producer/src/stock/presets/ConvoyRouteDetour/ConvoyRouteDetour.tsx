import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConvoyCopy } from "./ConvoyCopy";
import { ConvoyMap } from "./ConvoyMap/ConvoyMap";
import { ConvoyVehicle } from "./ConvoyVehicle";
import { getConvoyJourneyFromInputAndFrame } from "./getConvoyJourneyFromInputAndFrame";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ConvoyRouteDetour.schema";
import type { ReactNode } from "react";

/** Complete authored input and shared frame parameters. */
export type Props = GraphicProps & { input: Input };

/** The setting is complete before the vehicle leaves. */
const OPENING = { before: 11, end: 27 };

/** How far the whole setting has appeared. */
function _getOpeningOpacity({
  frame,
  motion,
}: Readonly<{
  frame: number;
  motion: Pick<VideoMotion, "hero" | "reveal">;
}>): number {
  // Between two frames nothing of it shows early either.
  return frame < OPENING.before + 1
    ? 0
    : getSteadyProgress({
        frame,
        from: OPENING.before,
        to: Math.min(OPENING.before + motion.hero, OPENING.end),
        easing: motion.reveal.easing,
      });
}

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
    <g opacity={_getOpeningOpacity({ frame, motion })}>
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
