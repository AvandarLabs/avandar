import { Motion } from "../../../../motion";
import { QUARANTINE_LAYOUT } from "../InvalidTableQuarantine.constants";
import { QuarantinedRows } from "../QuarantinedRows";
import type { QuarantineState } from "../getQuarantineStateFromFrame";
import type { Input } from "../InvalidTableQuarantine.schema";
import type { ReactNode } from "react";

type Props = Pick<QuarantineState, "staging"> & {
  rows: Input["reload"]["rows"];
};

/** Slides a whole set of rows into place before any of them is committed. */
export function QuarantineIncomingSheet({
  rows,
  staging,
}: Readonly<Props>): ReactNode {
  const { rows: place, sheetTravel } = QUARANTINE_LAYOUT;
  return staging === undefined ? null : (
    <g data-replacement-sheet="true">
      <QuarantinedRows
        rows={rows}
        x={Motion.mix({ t: staging, from: place.x + sheetTravel, to: place.x })}
        isReload
        isWithheld
      />
    </g>
  );
}
