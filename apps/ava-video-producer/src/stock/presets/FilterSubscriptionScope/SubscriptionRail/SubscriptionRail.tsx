import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getSubscriptionEndX,
  getSubscriptionPlace,
  SUBSCRIPTION_PANEL,
  SUBSCRIPTION_PILL,
  SUBSCRIPTION_RAIL_Y,
} from "../subscriptionLayoutHelpers";
import { useSubscriptionStroke } from "../useSubscriptionStroke";
import { getPulseFromFrame } from "./getPulseFromFrame";
import { getRoutePart } from "./getRoutePart";
import { RailLine } from "./RailLine";
import type { Input } from "../FilterSubscriptionScope.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** The way from the filter down, along the line and down to one view. */
function _getRoute(x: number): Array<{ x: number; y: number }> {
  const { left, top, width, height } = SUBSCRIPTION_PILL;
  const middle = left + width / 2;
  return [
    { x: middle, y: top + height },
    { x: middle, y: SUBSCRIPTION_RAIL_Y },
    { x, y: SUBSCRIPTION_RAIL_Y },
    { x, y: SUBSCRIPTION_PANEL.top },
  ];
}

/**
 * One line from the filter to every view that listens, and the short pulse
 * that reaches all of them on the same frame.
 */
export function SubscriptionRail({
  input,
  frame,
  accent: color,
}: Readonly<Props>): ReactNode {
  const { travel, press } = GraphicThemeHooks.useGraphicMotion();
  const thin = useSubscriptionStroke("hairline");
  const strong = useSubscriptionStroke("emphasis");
  const pulse = getPulseFromFrame({
    frame,
    easing: travel.easing,
    fadeFrames: press.duration,
  });
  const routes = input.views.flatMap((view, index) => {
    const x = getSubscriptionEndX(getSubscriptionPlace({ input, index }));
    return view.subscribed ? [{ id: view.id, route: _getRoute(x) }] : [];
  });
  return (
    <>
      {routes.map(({ id, route }) => {
        const stretches = getRoutePart({ route, from: 0, to: 1 });
        return (
          <g key={id} data-rail={id}>
            <RailLine {...{ stretches, color }} strokeWidth={thin} />
          </g>
        );
      })}
      {(pulse ? routes : []).map(({ id, route }) => {
        const { from = 0, to = 0, opacity } = pulse ?? {};
        const stretches = getRoutePart({ route, from, to });
        return (
          <g key={id} data-pulse={id} opacity={opacity}>
            <RailLine {...{ stretches, color }} strokeWidth={strong} />
          </g>
        );
      })}
    </>
  );
}
