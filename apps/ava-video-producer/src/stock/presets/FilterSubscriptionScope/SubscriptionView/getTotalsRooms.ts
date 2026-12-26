import {
  SUBSCRIPTION_PANEL,
  type SubscriptionPlace,
} from "../subscriptionLayoutHelpers";
import type { LabelRoom } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "../FilterSubscriptionScope.schema";
import type { SubscriptionTotals } from "../getSubscriptionTotals";

const MOST_LINES = 3;

/** The rooms of a view's sum and of its number of rows, with their words. */
export function getTotalsRooms({
  metric,
  totals: { records, sum: total },
  place: { width, totalsTop },
}: Readonly<{
  metric: Input["metric"];
  totals: SubscriptionTotals;
  place: SubscriptionPlace;
}>): [sum: LabelRoom, count: LabelRoom] {
  const { inset, sum, count } = SUBSCRIPTION_PANEL;
  const room = { width: width - 2 * inset, maxLines: MOST_LINES };
  return [
    {
      ...room,
      text: `${total} ${metric.valueUnit}`,
      y: totalsTop + sum.y,
      bottom: totalsTop + sum.bottom,
    },
    {
      ...room,
      text: `${records.length} ${metric.countUnit}`,
      y: totalsTop + count.y,
      bottom: totalsTop + count.bottom,
    },
  ];
}
