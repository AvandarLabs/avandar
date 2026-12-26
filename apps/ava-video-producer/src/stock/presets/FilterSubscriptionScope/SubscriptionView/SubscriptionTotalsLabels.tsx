import { getSubscriptionTotals } from "../getSubscriptionTotals";
import { SUBSCRIPTION_CUES } from "../subscriptionCues.constants";
import { SubscriptionLabel } from "../SubscriptionLabel";
import {
  getSubscriptionPlace,
  SUBSCRIPTION_PANEL,
} from "../subscriptionLayoutHelpers";
import { getTotalsRooms } from "./getTotalsRooms";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../FilterSubscriptionScope.schema";
import type { SubscriptionTotals } from "../getSubscriptionTotals";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  viewIndex: number;
  totals: SubscriptionTotals;
  panel: TextFitContainer;
};

/**
 * The sum and the number of the rows above them. All views share one type
 * size, which has room for the totals before and after the filter.
 */
export function SubscriptionTotalsLabels({
  input,
  viewIndex,
  totals,
  panel,
}: Readonly<Props>): ReactNode {
  const { metric, views } = input;
  const place = getSubscriptionPlace({ input, index: viewIndex });
  const rooms = views.flatMap((view) => {
    return [0, SUBSCRIPTION_CUES.filter].flatMap((frame) => {
      const shown = getSubscriptionTotals({ input, view, frame });
      return getTotalsRooms({ metric, place, totals: shown });
    });
  });
  const [sum, count] = getTotalsRooms({ metric, place, totals });
  const shared = {
    ...{ rooms, x: place.left + SUBSCRIPTION_PANEL.inset, isOnView: true },
    size: { step: "xl", usual: 12 } as const,
  };
  const slotId = `views.${viewIndex}`;
  const sumFit = { slotId: `${slotId}.valueTotal`, field: "valueUnit" };
  const countFit = { slotId: `${slotId}.countTotal`, field: "countUnit" };
  return [
    { room: sum, fit: sumFit },
    { room: count, fit: countFit },
  ].map(({ room, fit: { slotId: id, field } }) => {
    return (
      <SubscriptionLabel
        key={id}
        {...{ ...shared, ...room }}
        fit={{ slotId: id, fieldPath: ["metric", field], container: panel }}
      />
    );
  });
}
