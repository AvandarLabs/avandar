import {
  PAPER_INSET,
  PAPER_WIDTH,
  REPORT_COPY,
} from "../reportScene/reportScene.constants";
import { ReportText } from "../ReportText";
import type { ReportLayout } from "../reportScene/getReportLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  formatLabel: string;
  layout: ReportLayout;
  /** The strip's right edge at this frame. */
  right: number;
  accent: string;
};
/** The report's format, which keeps to the header strip's right edge. */
export function ReportFormatLabel({
  formatLabel,
  layout,
  right,
  accent,
}: Readonly<Props>): ReactNode {
  const { x, y, height, metaBaseline } = layout.header;
  return (
    <g transform={`translate(${right} 0)`}>
      <ReportText
        {...REPORT_COPY.format}
        text={formatLabel}
        fieldPath={["formatLabel"]}
        lineHeight={layout.lineHeight}
        x={-PAPER_INSET.x}
        y={metaBaseline}
        offset={{ x: x.bound + PAPER_WIDTH.bound, y: 0 }}
        paper={{
          left: -PAPER_WIDTH.loose,
          top: y,
          width: PAPER_WIDTH.loose,
          height,
          radius: 0,
        }}
        anchor="end"
        color={accent}
      />
    </g>
  );
}
