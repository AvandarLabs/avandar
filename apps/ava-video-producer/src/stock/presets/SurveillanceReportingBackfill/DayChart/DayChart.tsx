import { propLte } from "@avandar/utils";
import { CHART } from "../backfillPlaces.constants";
import { getDayColumns, getDayCount } from "../backfillScene/dayColumnHelpers";
import { RaisedLabel } from "../RaisedLabel";
import { ChartAxis } from "./ChartAxis";
import { DayColumn } from "./DayColumn";
import { DayNames } from "./DayNames";
import type { BackfillScene } from "../backfillScene/useBackfillScene";
import type { Input } from "../SurveillanceReportingBackfill.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  scene: BackfillScene;
  frame: number;
  accent: string;
};

/** How many reports each day has. A day only grows as a report lands. */
export function DayChart({
  input: { eventBins, copy, showPriorOutline },
  scene: { reports, late, unit, countSize },
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const numLanded = late.filter(propLte("landing", frame)).length;
  const columns = getDayColumns(eventBins.length);
  return (
    <g>
      {eventBins.map(({ id }, index) => {
        const [prior, now, revised] = [0, numLanded, late.length].map(
          (landed) => {
            return getDayCount({ reports, column: index, numLanded: landed });
          },
        );
        return (
          <DayColumn
            key={id}
            {...{ ...now, id, index, countSize, accent }}
            column={columns[index]}
            prior={prior.numReports}
            revised={revised.numReports}
            hasPriorOutline={showPriorOutline}
          />
        );
      })}
      <ChartAxis top={unit.box.bottom} />
      <DayNames eventBins={eventBins} title={copy.axis} />
      <RaisedLabel
        x={CHART.x}
        room={unit.room}
        label={unit.label}
        fit={{ slotId: "copy.unit", fieldPath: ["copy", "unit"] }}
      />
    </g>
  );
}
