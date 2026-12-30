import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { CHART, ROSTER } from "./backfillPlaces.constants";
import { ReportRosterRow } from "./ReportRosterRow";
import type { LateReport } from "./backfillScene/getLateReportsFromReports";
import type { Input } from "./SurveillanceReportingBackfill.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "records"> & {
  late: readonly LateReport[];
  frame: number;
  accent: string;
};

/** What a row leaves free under a name. */
const ROW_GAP = 2;

/**
 * The number and the name of every report, in their authored order. A number
 * is lit from the frame its report is picked up on, like the chip in the air.
 */
export function ReportRoster({
  records,
  late,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { labelWidth, top, pitch } = ROSTER;
  const first = Math.max(top, CHART.floor - records.length * pitch) + pitch / 2;
  const { fontSize } = useRoomyType({
    step: "3xs",
    rooms: records.map(({ label }) => {
      return {
        text: label,
        width: labelWidth,
        maxLines: 1,
        y: pitch / 2,
        bottom: pitch - ROW_GAP,
      };
    }),
  });
  return (
    <g>
      {records.map(({ id, label }, index) => {
        return (
          <ReportRosterRow
            key={id}
            {...{ id, label, index, fontSize, accent }}
            y={first + index * pitch}
            isLit={late.some((report) => {
              return report.id === id && frame >= report.pickUp;
            })}
          />
        );
      })}
    </g>
  );
}
