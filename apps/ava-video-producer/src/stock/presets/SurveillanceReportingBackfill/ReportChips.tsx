import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getDayColumns, getRankPlace } from "./backfillScene/dayColumnHelpers";
import { getReportPlaceFromFrame } from "./backfillScene/getReportPlaceFromFrame";
import { ReportChip } from "./ReportChip";
import type { BackfillScene } from "./backfillScene/useBackfillScene";
import type { Input } from "./SurveillanceReportingBackfill.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "eventBins"> & {
  scene: BackfillScene;
  frame: number;
  accent: string;
};

/**
 * The one chip of every report: in its column, in the tray or on its way.
 * Later ones are drawn over earlier ones, so a report in the air is on top.
 */
export function ReportChips({
  eventBins,
  scene: { reports, late },
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  const columns = getDayColumns(eventBins.length);
  return (
    <g>
      {reports.map(({ id, index, column, rank, arrival }) => {
        const report = arrival === undefined ? undefined : late[arrival];
        const place = report
          ? getReportPlaceFromFrame({ report, frame, easing })
          : getRankPlace({ column: columns[column], rank });
        return (
          <ReportChip
            key={id}
            {...{ ...place, accent }}
            number={index + 1}
            isLit={report !== undefined && frame >= report.pickUp}
            mark={{
              "data-record-token": id,
              "data-event-bin": eventBins[column].id,
            }}
            fit={{
              slotId: `tokens.${index}.key`,
              fieldPath: ["records", index, "id"],
            }}
          />
        );
      })}
    </g>
  );
}
