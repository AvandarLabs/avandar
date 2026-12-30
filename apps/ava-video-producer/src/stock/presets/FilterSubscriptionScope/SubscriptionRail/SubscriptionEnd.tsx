import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SUBSCRIPTION_CUES } from "../subscriptionCues.constants";
import { SUBSCRIPTION_PANEL } from "../subscriptionLayoutHelpers";
import { useSubscriptionStroke } from "../useSubscriptionStroke";
import { RailLine } from "./RailLine";
import { useOpenEndColor } from "./useOpenEndColor";
import type { ReactNode } from "react";

type Props = {
  viewId: string;
  x: number;
  isSubscribed: boolean;
  frame: number;
  accent: string;
};

const RADIUS = 4;
/** How far an open end stands over its view, well short of the line. */
const OPEN_RISE = 11;

/**
 * Where the line meets a view: a ring on its edge that fills when the filter
 * arrives. A view of its own has an open end that nothing leads to.
 */
export function SubscriptionEnd({
  viewId,
  x,
  isSubscribed,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useSubscriptionStroke("hairline");
  const quiet = useOpenEndColor(accent);
  const edge = SUBSCRIPTION_PANEL.top;
  const y = isSubscribed ? edge : edge - OPEN_RISE;
  const isReached = isSubscribed && frame >= SUBSCRIPTION_CUES.pulseEnd;
  const stroke = isSubscribed ? accent : quiet;
  return (
    <g
      data-subscription={viewId}
      data-end={isReached ? "reached" : isSubscribed ? "waiting" : "open"}
    >
      {isSubscribed ? undefined : (
        <RailLine
          stretches={[{ from: { x, y: y + RADIUS }, to: { x, y: edge } }]}
          color={stroke}
          strokeWidth={strokeWidth}
        />
      )}
      <SteadyShape
        shape={{ kind: "circle", cx: x, cy: y, r: RADIUS }}
        profile={sketch.shape}
        fill={isReached ? accent : color.ground}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
