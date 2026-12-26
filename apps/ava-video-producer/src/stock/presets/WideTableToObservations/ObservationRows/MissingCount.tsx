import { getRowRoom } from "../getRowRoom";
import {
  CARD_PAD,
  HEIGHTS,
} from "../observationLayout/observationLayout.constants";
import { StageCaption } from "../StageCaption";
import { getMissingCountLine } from "../WideTableToObservations.controls";
import type { MissingTally } from "../measuredCellHelpers";
import type { ObservationLayout } from "../observationLayout/observationLayout.types";
import type { ReactNode } from "react";

type Props = {
  tally: MissingTally;
  layout: ObservationLayout;
  /** How many rows the result has, or 1 when it stays empty. */
  numRows: number;
};

/** What has become of the missing cells, right under the last row. */
export function MissingCount({
  tally,
  layout,
  numRows,
}: Readonly<Props>): ReactNode {
  const { bottom, ...across } = getRowRoom({ layout, rowIndex: numRows - 1 });
  return (
    <g data-missing-count="">
      <StageCaption
        text={getMissingCountLine(tally)}
        room={{
          ...across,
          top: bottom + CARD_PAD,
          bottom: bottom + HEIGHTS.count,
        }}
        step="xl"
        fit={{ slotId: "missing.count", fieldPath: ["missingPolicy"] }}
      />
    </g>
  );
}
