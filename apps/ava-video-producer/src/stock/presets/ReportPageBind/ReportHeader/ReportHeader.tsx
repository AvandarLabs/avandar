import { ReportHeaderPaper } from "../ReportHeaderPaper";
import { ReportHeaderLabel } from "./ReportHeaderLabel";
import { useReportHeaderPresentation } from "./useReportHeaderPresentation";
import type { Input } from "../ReportPageBind.schema.ts";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/** The title strip belongs to the first page throughout binding. */
export function ReportHeader(props: Readonly<Props>): ReactNode {
  const presentation = useReportHeaderPresentation(props);

  return (
    <g
      data-report-header="first-page"
      opacity={presentation.motion.ramp(
        props.frame,
        38,
        presentation.motion.scale(30),
      )}
    >
      <ReportHeaderPaper
        x={presentation.x}
        y={presentation.y}
        margins={presentation.margins}
      />
      {presentation.labels.map((label) => {
        return (
          <ReportHeaderLabel
            key={label.slotId}
            slotId={label.slotId}
            x={label.x}
            fontSize={label.fontSize}
            color={label.color}
          />
        );
      })}
    </g>
  );
}
