import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SUBSCRIPTION_PANEL } from "../subscriptionLayoutHelpers";
import { useSubscriptionStroke } from "../useSubscriptionStroke";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = { panel: TextFitContainer; totalsTop: number };

/** The card of a view, and the line between its rows and their totals. */
export function SubscriptionPanel({
  panel: { left, top, width, height, radius },
  totalsTop,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useSubscriptionStroke("hairline");
  const { inset } = SUBSCRIPTION_PANEL;
  return (
    <>
      <SteadyRect
        {...{ width, height, strokeWidth }}
        x={left}
        y={top}
        rx={radius}
        fill={color.surface}
        stroke={color.line}
      />
      <SteadyShape
        shape={{
          kind: "line",
          x1: left + inset,
          y1: totalsTop,
          x2: left + width - inset,
          y2: totalsTop,
        }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={strokeWidth}
      />
    </>
  );
}
