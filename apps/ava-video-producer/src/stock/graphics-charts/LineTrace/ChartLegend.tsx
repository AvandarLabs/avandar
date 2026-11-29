import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { ChartText } from "../ChartText";
import type { Drawing } from "./LineTrace.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the chart legend layer for LineTrace. */
export function ChartLegend(props: Readonly<Props>): ReactNode {
  return (
    <>
      <ChartText
        role="footnote"
        slot={getChartSlot(props.textSlots, "period.first")}
      >
        01
      </ChartText>
      <ChartText
        role="footnote"
        slot={getChartSlot(props.textSlots, "period.last")}
      >
        {String(props.input.points.length).padStart(2, "0")}
      </ChartText>
      <circle cx={121} cy={543} r={4} fill={props.accent} />
      <ChartText
        role="note"
        slot={getChartSlot(props.textSlots, "seriesLabel")}
      >
        {props.input.seriesLabel}
      </ChartText>
      {props.input.showReference ? (
        <>
          <circle
            cx={260}
            cy={543}
            r={4}
            fill={props.color.accentAlt}
            fillOpacity={props.atomic.opacity["50"]}
          />
          <ChartText
            role="note"
            slot={getChartSlot(props.textSlots, "referenceLabel")}
          >
            {props.input.referenceLabel}
          </ChartText>
        </>
      ) : null}
    </>
  );
}
