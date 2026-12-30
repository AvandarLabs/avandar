import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SUBSCRIPTION_PANEL } from "../subscriptionLayoutHelpers";
import { useSubscriptionStroke } from "../useSubscriptionStroke";
import type { ReactNode } from "react";

type Props = { recordId: string; x: number; y: number; color: string };

/** How far along the ring its bar ends, as a share of the radius. */
const DIAGONAL = Math.SQRT1_2;

/** A ring with a bar across it: this row is not counted. */
export function ExcludedMark({
  recordId,
  x,
  y,
  color,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useSubscriptionStroke("hairline"), 1.5);
  const r = (SUBSCRIPTION_PANEL.mark.size - strokeWidth) / 2;
  const reach = r * DIAGONAL;
  const line = { profile: sketch.shape, stroke: color, strokeWidth };
  return (
    <g data-excluded-mark={recordId}>
      <SteadyShape
        {...line}
        fill="none"
        shape={{ kind: "circle", cx: x, cy: y, r }}
      />
      <SteadyShape
        {...line}
        shape={{
          kind: "line",
          x1: x - reach,
          y1: y + reach,
          x2: x + reach,
          y2: y - reach,
        }}
      />
    </g>
  );
}
