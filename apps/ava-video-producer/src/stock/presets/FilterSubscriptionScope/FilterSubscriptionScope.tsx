import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SUBSCRIPTION_CUES } from "./subscriptionCues.constants";
import { SubscriptionHeadings } from "./SubscriptionHeadings";
import {
  getSubscriptionEndX,
  getSubscriptionPlace,
} from "./subscriptionLayoutHelpers";
import { SubscriptionPill } from "./SubscriptionPill";
import { SubscriptionEnd } from "./SubscriptionRail/SubscriptionEnd";
import { SubscriptionRail } from "./SubscriptionRail/SubscriptionRail";
import { SubscriptionView } from "./SubscriptionView/SubscriptionView";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./FilterSubscriptionScope.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * One fixed filter over several views of the same records. A line leads from
 * it to the views that listen, and only their rows and totals change.
 */
export function FilterSubscriptionScope({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const { openEnd, views, viewsEnd } = SUBSCRIPTION_CUES;
  const opacity = getSteadyProgress({
    frame,
    from: 0,
    to: Math.min(reveal.duration, openEnd),
    easing: reveal.easing,
  });
  const lines = { frame, cue: views, last: viewsEnd, step: "reveal" } as const;
  return (
    <g opacity={opacity}>
      <SubscriptionHeadings copy={input.copy} />
      <CueFadeIn {...lines}>
        <SubscriptionRail {...{ input, frame, accent }} />
      </CueFadeIn>
      <SubscriptionPill category={input.selectedCategory} accent={accent} />
      {input.views.map((view, index) => {
        return <SubscriptionView key={view.id} {...{ input, index, frame }} />;
      })}
      <CueFadeIn {...lines}>
        {input.views.map((view, index) => {
          return (
            <SubscriptionEnd
              key={view.id}
              {...{ frame, accent }}
              viewId={view.id}
              isSubscribed={view.subscribed}
              x={getSubscriptionEndX(getSubscriptionPlace({ input, index }))}
            />
          );
        })}
      </CueFadeIn>
    </g>
  );
}
