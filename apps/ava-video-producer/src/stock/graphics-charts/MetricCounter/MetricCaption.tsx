import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { ChartText } from "../ChartText";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  textSlots: readonly SingleLineTextSlot[];
};

/** Renders the bottom reading-hold caption for MetricCounter. */
export function MetricCaption({ textSlots }: Readonly<Props>): ReactNode {
  return (
    <ChartText
      role="secondary"
      slot={getChartSlot(
        textSlots,
        "displayCopy.aMeasuredArrivalFollowedByAReadingHold",
      )}
    />
  );
}
