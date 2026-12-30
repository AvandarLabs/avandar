import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SUBSCRIPTION_CUES } from "../subscriptionCues.constants";
import { SubscriptionRow } from "./SubscriptionRow";
import { useSubscriptionRowType } from "./useSubscriptionRowType";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../FilterSubscriptionScope.schema";
import type { SubscriptionTotals } from "../getSubscriptionTotals";
import type { SubscriptionPlace } from "../subscriptionLayoutHelpers";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  viewIndex: number;
  totals: SubscriptionTotals;
  place: SubscriptionPlace;
  panel: TextFitContainer;
};

/**
 * The records of a view. Those that are out stay as marked rows, or they
 * leave at once and the others close up.
 */
export function SubscriptionRows({
  input,
  frame,
  viewIndex,
  totals: { isFiltered, records },
  place,
  panel,
}: Readonly<Props>): ReactNode {
  const { press, travel } = GraphicThemeHooks.useGraphicMotion();
  const rowType = useSubscriptionRowType({ input, place });
  const { filter, filterEnd } = SUBSCRIPTION_CUES;
  const closed = getCueProgress({
    frame,
    cue: filter,
    frames: press.duration,
    last: filterEnd,
    easing: travel.easing,
  });
  return input.records.map((record, rowIndex) => {
    const position = records.indexOf(record);
    const isExcluded = position < 0;
    if (isExcluded && !input.showExcludedRecords) {
      return undefined;
    }
    const isMoving = isFiltered && !input.showExcludedRecords;
    const order = isMoving
      ? rowIndex + (position - rowIndex) * closed
      : rowIndex;
    return (
      <SubscriptionRow
        key={record.id}
        {...{ record, rowIndex, viewIndex, isExcluded, rowType, panel }}
        y={place.rowsTop + order * place.pitch}
      />
    );
  });
}
