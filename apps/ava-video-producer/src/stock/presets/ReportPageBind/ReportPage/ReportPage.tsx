import { PagePaper } from "./PagePaper";
import { ReportPageCopy } from "./ReportPageCopy";
import { ReportPageNumber } from "./ReportPageNumber";
import type { Input } from "../ReportPageBind.schema";
import type { ReportLayout } from "../reportScene/getReportLayoutFromInput";
import type { ReportPagePose } from "../reportScene/getReportSceneFromLayout";
import type { ReactNode } from "react";

type Props = {
  section: Input["sections"][number];
  index: number;
  layout: ReportLayout;
  pose: ReportPagePose;
  showPageNumbers: boolean;
  accent: string;
};
/** One section on its own paper, from loose excerpt to bound page. */
export function ReportPage({
  section,
  index,
  layout,
  pose,
  showPageNumbers,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g
      data-page={section.id}
      transform={`translate(${pose.x} ${pose.y})`}
      opacity={pose.opacity}
    >
      <PagePaper
        id={section.id}
        pose={pose}
        height={layout.pageHeight}
        accent={accent}
      />
      <ReportPageCopy section={section} index={index} layout={layout} />
      {showPageNumbers ? (
        <ReportPageNumber
          index={index}
          page={layout.pages[index]}
          pageHeight={layout.pageHeight}
          opacity={pose.numberOpacity}
          accent={accent}
        />
      ) : null}
    </g>
  );
}
