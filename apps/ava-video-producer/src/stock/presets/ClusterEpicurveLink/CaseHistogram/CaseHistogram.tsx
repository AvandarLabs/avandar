import { HistogramSegments } from "../HistogramSegments/HistogramSegments";
import { DayAxis } from "./DayAxis";
import { DayNames } from "./DayNames";
import { UnknownBox } from "./UnknownBox";
import type { Input } from "../ClusterEpicurveLink.schema";
import type { ClusterChart } from "../clusterScene/getChartFromInput";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  chart: ClusterChart;
  frame: number;
  accent: string;
};

/** All cases by day, with a box of its own for those without a known day. */
export function CaseHistogram({
  input,
  chart,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <DayAxis columns={chart.columns} />
      <UnknownBox chart={chart} />
      <DayNames columns={chart.columns} />
      <HistogramSegments {...{ input, frame, accent }} />
    </g>
  );
}
