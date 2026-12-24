import { Motion } from "../../../motion";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EventDot } from "./EventDot";
import { useBusLines } from "./useBusLines";
import type { BusIngress } from "./busSchedule";
import type { ReactNode } from "react";

type Props = Readonly<{ frame: number; ingress: BusIngress; centerX: number }>;

/** How much larger an event is than the theme's smaller packets. */
const RADIUS_SCALE = 1.5;
/** The largest an event may be on its stem. */
const LARGEST_RADIUS = 12;

/**
 * One event on its producer's stem. It leaves the card, comes to rest against
 * the bus on its last frame and is gone on the next. Its halo closes in as it
 * nears either of them.
 */
export function IngressMark({ frame, ingress, centerX }: Props): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const packet = GraphicThemeHooks.useGraphicProps({
    name: "Packet",
    props: {},
  });
  const { eventClearance, stems } = useBusLines();
  const top = stems.producers.top + eventClearance;
  const bottom = stems.producers.bottom - eventClearance;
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
      <EventDot
        {...{ y, radius }}
        x={centerX}
        room={Math.min(y - top, bottom - y)}
        color={color.accentAlt}
      />
    </g>
  );
}
