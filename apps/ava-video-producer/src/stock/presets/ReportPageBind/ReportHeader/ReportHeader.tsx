import { ReportPaper } from "../ReportPaper";
import { ReportFormatLabel } from "./ReportFormatLabel";
import { ReportTitle } from "./ReportTitle";
import type { Input } from "../ReportPageBind.schema";
import type { ReportLayout } from "../reportScene/getReportLayoutFromInput";
import type { ReportHeaderPose } from "../reportScene/getReportSceneFromLayout";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  layout: ReportLayout;
  pose: ReportHeaderPose;
  accent: string;
};
/**
 * The title strip. It widens with the first page, so its lower edge is that
 * page's upper edge once the page is bound.
 */
export function ReportHeader({
  input,
  layout,
  pose,
  accent,
}: Readonly<Props>): ReactNode {
  const { y, height } = layout.header;
  const { x, paperWidth, opacity } = pose;
  return (
    <g data-report-header="first-page" opacity={opacity}>
      <ReportPaper
        marker={{ "data-header-paper": "first-page" }}
        box={{ x, y, width: paperWidth, height }}
      />
      <ReportTitle
        reportTitle={input.reportTitle}
        byline={input.byline}
        layout={layout}
        left={x}
      />
      <ReportFormatLabel
        formatLabel={input.formatLabel}
        layout={layout}
        right={x + paperWidth}
        accent={accent}
      />
    </g>
  );
}
