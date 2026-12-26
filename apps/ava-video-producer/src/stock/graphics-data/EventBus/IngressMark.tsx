import { Motion } from "../../../motion";
import { MarkerDot } from "../../graphics-common/MarkerDot";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useEventRoute } from "./useEventRoute";
import type { BusIngress } from "./getIngressFromFrame";
import type { ReactNode } from "react";

type Props = { frame: number; ingress: BusIngress; centerX: number };

/** How much larger an event is than the theme's smaller packets. */
const RADIUS_SCALE = 1.5;
/** The largest an event may be on its stem. */
const LARGEST_RADIUS = 12;

/**
 * One event on its producer's stem. It leaves the card, comes to rest against
 * the bus on its last frame and is gone on the next. Its halo closes in as it
 * nears either of them.
 */
export function IngressMark({
  frame,
  ingress,
  centerX,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const packet = GraphicThemeHooks.useGraphicProps({
    name: "Packet",
    props: {},
  });
  const { top, bottom } = useEventRoute(centerX);
  const radius = Math.min(LARGEST_RADIUS, packet.radius * RADIUS_SCALE);
  const progress = getSteadyProgress({
    frame,
    from: ingress.from,
    to: ingress.to,
    easing: getLandingEasingFromCurve(motion.travel.easing),
  });
  const y = Motion.mix({
    t: progress,
    from: top + radius,
    to: bottom - radius,
  });
  return (
    <g data-bus-ingress={ingress.producerIndex}>
      <MarkerDot
        {...{ y, radius }}
        x={centerX}
        room={Math.min(y - top, bottom - y)}
        color={color.accentAlt}
      />
    </g>
  );
}
