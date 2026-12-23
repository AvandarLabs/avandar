import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  PAPER_INSET,
  PAPER_WIDTH,
  REPORT_COPY,
} from "../reportScene/reportScene.constants";
import { ReportText } from "../ReportText";
import type { ReportLayout } from "../reportScene/getReportLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  reportTitle: string;
  byline: string;
  layout: ReportLayout;
  /** The strip's left edge at this frame. */
  left: number;
};
/**
 * The report's title and byline, which keep to the strip's left edge. Copy
 * that fits the strip before it widens fits it on every frame.
 */
export function ReportTitle({
  reportTitle,
  byline,
  layout,
  left,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { x, y, height, titleBaseline, metaBaseline } = layout.header;
  const shared = {
    lineHeight: layout.lineHeight,
    x: PAPER_INSET.x,
    offset: { x: x.bound, y: 0 },
    paper: { left: 0, top: y, width: PAPER_WIDTH.loose, height, radius: 0 },
  };
  return (
    <g transform={`translate(${left} 0)`}>
      <ReportText
        {...shared}
        {...REPORT_COPY.title}
        text={reportTitle}
        fieldPath={["reportTitle"]}
        y={titleBaseline}
      />
      <ReportText
        {...shared}
        {...REPORT_COPY.byline}
        text={byline}
        fieldPath={["byline"]}
        y={metaBaseline}
        color={tokens.color.textMuted}
      />
    </g>
  );
}
