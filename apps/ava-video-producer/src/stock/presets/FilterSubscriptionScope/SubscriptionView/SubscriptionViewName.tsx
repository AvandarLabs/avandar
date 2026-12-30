import { SubscriptionLabel } from "../SubscriptionLabel";
import { SUBSCRIPTION_PANEL } from "../subscriptionLayoutHelpers";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../FilterSubscriptionScope.schema";
import type { ReactNode } from "react";

type Props = {
  views: Input["views"];
  viewIndex: number;
  panel: TextFitContainer;
};

/** The name of a view, in one size with those of the others. */
export function SubscriptionViewName({
  views,
  viewIndex,
  panel,
}: Readonly<Props>): ReactNode {
  const { top, inset, name } = SUBSCRIPTION_PANEL;
  const rooms = views.map(({ label }) => {
    return {
      text: label,
      width: panel.width - 2 * inset,
      maxLines: 3,
      y: top + name.y,
      bottom: top + name.bottom,
    };
  });
  return (
    <SubscriptionLabel
      {...{ ...rooms[viewIndex], rooms }}
      x={panel.left + inset}
      size={{ step: "xl", usual: 14 }}
      fit={{
        slotId: `views.${viewIndex}.label`,
        fieldPath: ["views", viewIndex, "label"],
        container: panel,
      }}
      isOnView
    />
  );
}
