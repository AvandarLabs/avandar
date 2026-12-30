import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSubscriptionTotals } from "../getSubscriptionTotals";
import { SUBSCRIPTION_CUES } from "../subscriptionCues.constants";
import { getSubscriptionPlace } from "../subscriptionLayoutHelpers";
import { SubscriptionPanel } from "./SubscriptionPanel";
import { SubscriptionRows } from "./SubscriptionRows";
import { SubscriptionTotalsLabels } from "./SubscriptionTotalsLabels";
import { SubscriptionValueName } from "./SubscriptionValueName";
import { SubscriptionViewName } from "./SubscriptionViewName";
import { useSubscriptionPanel } from "./useSubscriptionPanel";
import type { Input } from "../FilterSubscriptionScope.schema";
import type { ReactNode } from "react";

type Props = { input: Input; index: number; frame: number };

/** The latest a stagger of the theme lets the last view start. */
const LATEST_START = 21;

/** One view of the records, with the totals of the rows that count in it. */
export function SubscriptionView({
  input,
  index,
  frame,
}: Readonly<Props>): ReactNode {
  const { stagger } = GraphicThemeHooks.useGraphicMotion();
  const view = input.views[index];
  const { metric } = input;
  const totals = getSubscriptionTotals({ input, view, frame });
  const place = getSubscriptionPlace({ input, index });
  const panel = useSubscriptionPanel(place);
  const { views: start, viewsEnd } = SUBSCRIPTION_CUES;
  const delay = index * stagger.list || 0;
  return (
    <CueFadeIn
      data-view={view.id}
      data-count={totals.records.length}
      data-sum={totals.sum}
      data-value-unit={metric.valueUnit}
      data-count-unit={metric.countUnit}
      frame={frame}
      cue={Math.min(start + delay, LATEST_START)}
      last={viewsEnd}
      step="reveal"
    >
      <SubscriptionPanel panel={panel} totalsTop={place.totalsTop} />
      <SubscriptionViewName
        {...{ panel, views: input.views }}
        viewIndex={index}
      />
      <SubscriptionValueName
        {...{ panel, text: metric.valueLabel }}
        viewIndex={index}
      />
      <SubscriptionRows
        {...{ input, frame, totals, place, panel }}
        viewIndex={index}
      />
      <SubscriptionTotalsLabels
        {...{ input, totals, panel }}
        viewIndex={index}
      />
    </CueFadeIn>
  );
}
