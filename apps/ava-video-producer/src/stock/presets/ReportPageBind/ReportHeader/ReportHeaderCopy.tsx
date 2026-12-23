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
  formatLabel: string;
  layout: ReportLayout;
  accent: string;
};
/** The report's title, byline and format, drawn inside `ReportHeader`. */
export function ReportHeaderCopy({
  reportTitle,
  byline,
  formatLabel,
  layout,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { x, y, width, height, titleBaseline, metaBaseline } = layout.header;
  const shared = {
    lineHeight: layout.lineHeight,
    paper: { left: x, top: y, width, height, radius: 0 },
  };
  return (
    <>
      <ReportText
        {...shared}
        {...REPORT_COPY.title}
        text={reportTitle}
        fieldPath={["reportTitle"]}
        x={x + PAPER_INSET.x}
        y={titleBaseline}
      />
      <ReportText
        {...shared}
        {...REPORT_COPY.byline}
        text={byline}
        fieldPath={["byline"]}
        x={x + PAPER_INSET.x}
        y={metaBaseline}
        color={tokens.color.textMuted}
      />
      <ReportText
        {...shared}
        {...REPORT_COPY.format}
        text={formatLabel}
        fieldPath={["formatLabel"]}
        x={x + PAPER_WIDTH.bound - PAPER_INSET.x}
        y={metaBaseline}
        anchor="end"
        color={accent}
      />
    </>
  );
}
